import { randomUUID } from "node:crypto";
import prisma from "../db/db.js";
import type { JsonValue, InputJsonValue } from "../../generated/prisma/internal/prismaNamespace.js";
import type {
    WorkspaceStateData,
    IncomingOperation,
    OperationResult,
    WorkspaceResponseData,
    SyncResponseData,
    OperationsResponseData,
} from "./workspace.types.js";

// prisma's InputJsonValue cannot be proven from a plain object without a cast
const toJson = (value: Record<string, unknown>): InputJsonValue => {
    return value as unknown as InputJsonValue;
};

// recursive merge, patch wins on scalars/arrays, null clears the field
const deepMerge = (
    base: Record<string, unknown>,
    patch: Record<string, unknown>
): Record<string, unknown> => {
    const result: Record<string, unknown> = { ...base };

    for (const key of Object.keys(patch)) {
        const patchVal = patch[key];
        const baseVal = result[key];

        if (patchVal === null) {
            result[key] = null;
        } else if (isPlainObject(patchVal) && isPlainObject(baseVal)) {
            result[key] = deepMerge(
                baseVal as Record<string, unknown>,
                patchVal as Record<string, unknown>
            );
        } else {
            result[key] = patchVal;
        }
    }

    return result;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
    return (
        typeof value === "object" &&
        value !== null &&
        !Array.isArray(value) &&
        Object.getPrototypeOf(value) === Object.prototype
    );
};

// json column always holds a plain object, guard defensively anyway
const castState = (raw: JsonValue): WorkspaceStateData => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
        return {};
    }
    return raw as unknown as WorkspaceStateData;
};

const isPrismaUniqueViolation = (err: unknown): boolean => {
    return (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: string }).code === "P2002"
    );
};

// atomic insert so two simultaneous first-ever syncs cannot race,
// then lock the row for the rest of the transaction
const ensureWorkspaceLocked = async (
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    userId: string
): Promise<{ id: string; version: number; state: JsonValue }> => {
    await tx.$executeRaw`
        INSERT INTO "Workspace" ("id", "userId", "state", "version", "createdAt", "updatedAt")
        VALUES (${randomUUID()}, ${userId}, '{}'::jsonb, 0, NOW(), NOW())
        ON CONFLICT ("userId") DO NOTHING
    `;

    const locked = await tx.$queryRaw<
        { id: string; version: number; state: JsonValue }[]
    >`
        SELECT "id", "version", "state"
        FROM "Workspace"
        WHERE "userId" = ${userId}
        FOR UPDATE
    `;

    return locked[0];
};

// bootstrap — create the workspace if missing, never reset existing state
const getOrCreateWorkspace = async (userId: string): Promise<WorkspaceResponseData> => {
    await prisma.$executeRaw`
        INSERT INTO "Workspace" ("id", "userId", "state", "version", "createdAt", "updatedAt")
        VALUES (${randomUUID()}, ${userId}, '{}'::jsonb, 0, NOW(), NOW())
        ON CONFLICT ("userId") DO NOTHING
    `;

    const workspace = await prisma.workspace.findUnique({
        where: { userId },
        select: { id: true, version: true, state: true, updatedAt: true },
    });

    if (!workspace) {
        throw new Error("Workspace could not be created");
    }

    return {
        id: workspace.id,
        version: workspace.version,
        state: castState(workspace.state),
        updatedAt: workspace.updatedAt,
    };
};

const getWorkspace = async (userId: string): Promise<WorkspaceResponseData | null> => {
    const workspace = await prisma.workspace.findUnique({
        where: { userId },
        select: { id: true, version: true, state: true, updatedAt: true },
    });

    if (!workspace) return null;

    return {
        id: workspace.id,
        version: workspace.version,
        state: castState(workspace.state),
        updatedAt: workspace.updatedAt,
    };
};

// incremental pull — ops applied after the given version
const getOperationsSince = async (
    userId: string,
    sinceVersion: number
): Promise<OperationsResponseData | null> => {
    const workspace = await prisma.workspace.findUnique({
        where: { userId },
        select: { id: true, version: true },
    });

    if (!workspace) return null;

    const operations = await prisma.workspaceOperation.findMany({
        where: {
            workspaceId: workspace.id,
            appliedVersion: { gt: sinceVersion },
        },
        orderBy: { appliedVersion: "asc" },
        take: 200,
        select: {
            operationId: true,
            deviceId: true,
            type: true,
            payload: true,
            baseVersion: true,
            appliedVersion: true,
            createdAt: true,
        },
    });

    return {
        operations: operations.map((op) => ({
            operationId: op.operationId,
            deviceId: op.deviceId,
            type: op.type,
            payload: castState(op.payload) as Partial<WorkspaceStateData>,
            baseVersion: op.baseVersion,
            appliedVersion: op.appliedVersion,
            createdAt: op.createdAt,
        })),
        currentVersion: workspace.version,
    };
};

// if a concurrent transaction committed the same operationId, our transaction
// rolled back cleanly — retry and the duplicate pre-check reports it as duplicate
const syncOperations = async (
    userId: string,
    operations: IncomingOperation[]
): Promise<SyncResponseData> => {
    const MAX_ATTEMPTS = 3;

    for (let attempt = 1; ; attempt++) {
        try {
            return await syncOperationsTx(userId, operations);
        } catch (err: unknown) {
            if (isPrismaUniqueViolation(err) && attempt < MAX_ATTEMPTS) {
                continue;
            }
            throw err;
        }
    }
};

const syncOperationsTx = async (
    userId: string,
    operations: IncomingOperation[]
): Promise<SyncResponseData> => {
    const results: OperationResult[] = [];

    const finalWorkspace = await prisma.$transaction(async (tx) => {
        // ensure the row exists then lock it, serialises concurrent syncs
        const workspace = await ensureWorkspaceLocked(tx, userId);

        let currentState = castState(workspace.state) as Record<string, unknown>;
        let currentVersion = workspace.version;

        for (const op of operations) {
            // duplicate check — inside the transaction under the row lock
            const existing = await tx.workspaceOperation.findUnique({
                where: { operationId: op.operationId },
                select: { operationId: true },
            });

            if (existing) {
                results.push({ status: "duplicate", operationId: op.operationId });
                continue;
            }

            const nextVersion = currentVersion + 1;

            if (op.type === "CLEAR_WORKSPACE") {
                currentState = {};
            } else {
                currentState = deepMerge(
                    currentState,
                    op.payload as Record<string, unknown>
                );
            }

            currentVersion = nextVersion;

            await tx.workspaceOperation.create({
                data: {
                    workspaceId: workspace.id,
                    operationId: op.operationId,
                    deviceId: op.deviceId,
                    type: op.type,
                    payload: toJson(op.payload as Record<string, unknown>),
                    baseVersion: op.baseVersion,
                    appliedVersion: nextVersion,
                },
            });

            results.push({
                status: "accepted",
                operationId: op.operationId,
                appliedVersion: nextVersion,
            });
        }

        const updated = await tx.workspace.update({
            where: { id: workspace.id },
            data: {
                state: toJson(currentState),
                version: currentVersion,
            },
            select: { id: true, version: true, state: true, updatedAt: true },
        });

        return updated;
    });

    return {
        version: finalWorkspace.version,
        state: castState(finalWorkspace.state),
        results,
    };
};

// reset state to {} and record the clear in the operation history
const clearWorkspace = async (
    userId: string,
    deviceId: string
): Promise<WorkspaceResponseData> => {
    const updated = await prisma.$transaction(async (tx) => {
        const workspace = await ensureWorkspaceLocked(tx, userId);

        const nextVersion = workspace.version + 1;

        await tx.workspaceOperation.create({
            data: {
                workspaceId: workspace.id,
                operationId: `clear-${userId}-${nextVersion}`,
                deviceId,
                type: "CLEAR_WORKSPACE",
                payload: {},
                baseVersion: workspace.version,
                appliedVersion: nextVersion,
            },
        });

        return tx.workspace.update({
            where: { id: workspace.id },
            data: { state: toJson({}), version: nextVersion },
            select: { id: true, version: true, state: true, updatedAt: true },
        });
    });

    return {
        id: updated.id,
        version: updated.version,
        state: castState(updated.state),
        updatedAt: updated.updatedAt,
    };
};

export {
    getOrCreateWorkspace,
    getWorkspace,
    getOperationsSince,
    syncOperations,
    clearWorkspace,
    deepMerge,
    castState,
};
