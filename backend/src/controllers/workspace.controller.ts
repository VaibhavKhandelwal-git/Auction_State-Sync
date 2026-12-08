import asyncHandler from "../utils/asyncHandler.js";
import apiError from "../utils/apiError.js";
import apiResponse from "../utils/apiResponse.js";
import { io } from "../socket/socket.js";
import {
    getOrCreateWorkspace,
    getWorkspace,
    getOperationsSince,
    syncOperations,
    clearWorkspace,
} from "../workspace/workspace.service.js";
import {
    SyncRequestSchema,
    OperationsSinceSchema,
} from "../workspace/workspace.schemas.js";
import type { IncomingOperation, WorkspaceUpdatedPayload } from "../workspace/workspace.types.js";

const getWorkspaceHandler = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;

    const workspace = await getOrCreateWorkspace(userId);

    return res
        .status(200)
        .json(new apiResponse(200, workspace, "Workspace fetched successfully"));
});

const getOperationsHandler = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;
    const { since } = req.query;

    const parsed = OperationsSinceSchema.safeParse({ since });

    if (!parsed.success) {
        throw new apiError(400, "since must be a non-negative integer");
    }

    const data = await getOperationsSince(userId, parsed.data.since);

    if (!data) {
        // workspace does not exist yet, bootstrap it
        const workspace = await getOrCreateWorkspace(userId);
        return res.status(200).json(
            new apiResponse(200, { operations: [], currentVersion: workspace.version }, "No operations found")
        );
    }

    return res
        .status(200)
        .json(new apiResponse(200, data, "Operations fetched successfully"));
});

const syncWorkspaceHandler = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;
    const { operations } = req.body;

    const parsed = SyncRequestSchema.safeParse(req.body);

    if (!parsed.success) {
        throw new apiError(400, parsed.error.issues[0]?.message ?? "Invalid request body");
    }

    if (Buffer.byteLength(JSON.stringify(operations)) > 128 * 1024) {
        throw new apiError(413, "Sync payload exceeds the 128 KB limit");
    }

    const result = await syncOperations(userId, operations as IncomingOperation[]);

    const hasAccepted = result.results.some((r) => r.status === "accepted");

    if (hasAccepted) {
        const sourceDeviceId =
            operations.find((op: any) => result.results.some(
                (r) => r.operationId === op.operationId && r.status === "accepted"
            ))?.deviceId ?? operations[0].deviceId;

        // notify the user's other connected devices
        const payload: WorkspaceUpdatedPayload = {
            version: result.version,
            state: result.state,
            sourceDeviceId,
            results: result.results,
        };

        io.to(`workspace-${userId}`).emit("workspaceUpdated", payload);
    }

    return res
        .status(200)
        .json(new apiResponse(200, result, "Workspace synced successfully"));
});

const clearWorkspaceHandler = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;
    const { deviceId } = req.body;

    if (typeof deviceId !== "string" || !deviceId?.trim() || deviceId.length > 128) {
        throw new apiError(400, "deviceId must be a non-empty string");
    }

    const workspace = await clearWorkspace(userId, deviceId.trim());

    const payload: WorkspaceUpdatedPayload = {
        version: workspace.version,
        state: workspace.state,
        sourceDeviceId: deviceId.trim(),
        results: [{ status: "accepted", operationId: `clear-${userId}-${workspace.version}`, appliedVersion: workspace.version }],
    };

    io.to(`workspace-${userId}`).emit("workspaceUpdated", payload);

    return res
        .status(200)
        .json(new apiResponse(200, workspace, "Workspace cleared successfully"));
});

const getWorkspaceStatusHandler = asyncHandler(async (req, res) => {
    const userId = (req as any).user.id;

    const workspace = await getWorkspace(userId);

    if (!workspace) {
        return res
            .status(200)
            .json(new apiResponse(200, { version: 0, updatedAt: null }, "No workspace found"));
    }

    return res
        .status(200)
        .json(
            new apiResponse(
                200,
                { version: workspace.version, updatedAt: workspace.updatedAt },
                "Workspace status fetched successfully"
            )
        );
});

export {
    getWorkspaceHandler,
    getOperationsHandler,
    syncWorkspaceHandler,
    clearWorkspaceHandler,
    getWorkspaceStatusHandler,
};
