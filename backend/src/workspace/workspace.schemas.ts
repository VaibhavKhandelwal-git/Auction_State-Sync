/**
 * workspace.schemas.ts
 *
 * Zod validation schemas for all workspace API request bodies.
 *
 * Usage:  const result = SyncRequestSchema.safeParse(req.body);
 *         if (!result.success) throw new apiError(400, result.error.issues[0].message);
 *
 * Conventions followed from the existing project:
 *   - Errors are thrown as apiError with a human-readable first message.
 *   - Schemas are exported as named constants, not default exports.
 */

import { z } from "zod";
import { OPERATION_TYPES } from "./workspace.types.js";

// ─── Shared sub-schemas ───────────────────────────────────────────────────────

/**
 * UUID v4 string — used for operationId and deviceId.
 * We accept any non-empty string without strict UUID format enforcement
 * because some clients may use alternative ID generators; we only require
 * it to be a non-empty string with reasonable length.
 */
const IdString = z
    .string()
    .min(1, "ID must not be empty")
    .max(128, "ID must not exceed 128 characters");

/**
 * Workspace state payload (partial) — the fragment the client is merging.
 *
 * We use z.record / z.unknown for the inner shapes because the merge engine
 * handles field-level application; Zod's job here is to reject clearly invalid
 * structures (non-objects, nested arrays where objects are expected, etc.)
 * rather than to enforce every leaf type at the boundary.
 *
 * Security constraint: the payload must NOT contain these protected keys.
 * They are stripped during validation even if present, since they have no
 * effect on the merge engine — but we also explicitly forbid them to surface
 * a clear error rather than silently ignoring malicious input.
 */
const FORBIDDEN_PAYLOAD_KEYS = [
    "accessToken",
    "refreshToken",
    "password",
    "isAdmin",
    "walletBalance",
] as const;

const WorkspaceStatePayloadSchema = z
    .object({
        auctionForm: z
            .object({
                title: z.string().max(200).optional(),
                description: z.string().max(5000).optional(),
                category: z.string().max(50).optional(),
                startingPrice: z.number().optional(),
                startTime: z.string().max(50).optional(),
                endTime: z.string().max(50).optional(),
                images: z
                    .array(
                        z.object({
                            // Only accept Cloudinary delivery URLs.
                            // This prevents injection of arbitrary external image
                            // references into the workspace state.
                            url: z
                                .string()
                                .url("Image URL must be a valid URL")
                                .refine(
                                    (u) => {
                                        try {
                                            const { hostname } = new URL(u);
                                            return (
                                                hostname === "res.cloudinary.com" ||
                                                hostname.endsWith(".cloudinary.com")
                                            );
                                        } catch {
                                            return false;
                                        }
                                    },
                                    { message: "Image URL must be a Cloudinary URL" }
                                ),
                            publicId: z.string().min(1).max(200),
                        })
                    )
                    .max(6, "Cannot have more than 6 images")
                    .optional(),
                step: z.number().int().min(1).max(10).optional(),
            })
            .nullable()
            .optional(),

        auctionEditForms: z
            .record(
                z.string().min(1).max(128), // key = auctionId (cuid)
                z.object({
                    title: z.string().max(200).optional(),
                    description: z.string().max(5000).optional(),
                    category: z.string().max(50).optional(),
                })
            )
            .optional(),

        navigation: z
            .object({
                path: z.string().min(1).max(500),
                tab: z.string().max(50).optional(),
                selectedAuctionId: z.string().max(128).optional(),
            })
            .nullable()
            .optional(),

        auctionListFilters: z
            .object({
                status: z.string().max(20).optional(),
                category: z.string().max(50).optional(),
                search: z.string().max(200).optional(),
                sortBy: z.string().max(30).optional(),
                page: z.number().int().min(1).optional(),
                minPrice: z.number().min(0).optional(),
                maxPrice: z.number().min(0).optional(),
            })
            .optional(),

        bidDrafts: z
            .record(
                z.string().min(1).max(128), // key = auctionId
                z.number().int().positive("Bid draft must be a positive integer")
            )
            .optional(),

        scrollPositions: z
            .record(
                z.string().min(1).max(500), // key = route path
                z.number().min(0)
            )
            .optional(),
    })
    .strict()   // Rejects any keys not in the schema (security: no arbitrary data injection)
    .refine(
        (data) => {
            // Additional guard: reject if any forbidden key sneaks in somehow
            return !FORBIDDEN_PAYLOAD_KEYS.some((key) => key in data);
        },
        { message: "Payload contains forbidden keys" }
    );

// ─── Single operation schema ──────────────────────────────────────────────────

export const OperationSchema = z.object({
    operationId: IdString,
    deviceId: IdString,
    type: z.enum([...OPERATION_TYPES] as [string, ...string[]]).refine(
        (v): v is (typeof OPERATION_TYPES)[number] => (OPERATION_TYPES as readonly string[]).includes(v),
        { message: `Operation type must be one of: ${OPERATION_TYPES.join(", ")}` }
    ),
    payload: WorkspaceStatePayloadSchema,
    baseVersion: z
        .number()
        .int("baseVersion must be an integer")
        .min(0, "baseVersion must be non-negative"),
});

// ─── Sync request schema ──────────────────────────────────────────────────────

export const SyncRequestSchema = z.object({
    operations: z
        .array(OperationSchema)
        .min(1, "At least one operation is required")
        .max(50, "Cannot submit more than 50 operations at once"),
});

// ─── Operations-since-version query schema ────────────────────────────────────

export const OperationsSinceSchema = z.object({
    since: z
        .string()
        .refine((v) => {
            const n = Number(v);
            return Number.isInteger(n) && n >= 0;
        }, "since must be a non-negative integer")
        .transform((v) => Number(v)),
});

// ─── Inferred types from schemas ─────────────────────────────────────────────

export type SyncRequestBody = z.infer<typeof SyncRequestSchema>;
export type OperationInput = z.infer<typeof OperationSchema>;
export type WorkspaceStatePayload = z.infer<typeof WorkspaceStatePayloadSchema>;
