/**
 * workspace.types.ts
 *
 * TypeScript types for the StateSync workspace state and all API shapes.
 * These types describe what may live inside Workspace.state (a JSON column).
 *
 * Rules:
 *   - No authentication tokens or server-side permissions may be stored here.
 *   - Bid drafts are UI state only — they are never treated as accepted bids.
 *   - Auction form drafts are local until explicitly submitted via the auction API.
 */

// ─── Allowed operation type strings ──────────────────────────────────────────

export const OPERATION_TYPES = [
    "UPDATE_AUCTION_FORM",
    "UPDATE_AUCTION_EDIT_FORM",
    "CLEAR_AUCTION_FORM",
    "CLEAR_AUCTION_EDIT_FORM",
    "UPDATE_BID_DRAFT",
    "CLEAR_BID_DRAFT",
    "UPDATE_FILTERS",
    "UPDATE_NAVIGATION",
    "UPDATE_SCROLL_POSITION",
    "CLEAR_WORKSPACE",
] as const;

export type OperationType = (typeof OPERATION_TYPES)[number];

// ─── Workspace state shape ────────────────────────────────────────────────────

/**
 * Draft for the auction creation multi-step form.
 * Stored only while the user is composing — submitted via POST /api/auctions.
 */
export interface AuctionFormDraft {
    title?: string;
    description?: string;
    category?: string;
    startingPrice?: number;
    startTime?: string;    // ISO 8601 string
    endTime?: string;      // ISO 8601 string
    // Array of already-uploaded image objects (url + publicId).
    // Images are uploaded to Cloudinary eagerly via the existing upload endpoint.
    // The draft only holds references, never raw file data.
    images?: Array<{ url: string; publicId: string }>;
    // Which step of the multi-step form the user was on (1-based).
    step?: number;
}

/**
 * Per-auction edit drafts, keyed by auctionId.
 * Only title, description, category are editable after creation.
 */
export interface AuctionEditDraft {
    title?: string;
    description?: string;
    category?: string;
}

/**
 * Active navigation / routing state.
 */
export interface NavigationState {
    // e.g. "/auctions", "/auctions/cm_abc123", "/dashboard"
    path: string;
    // e.g. "bids", "details" — active tab within a page
    tab?: string;
    // The auction ID currently being viewed, if applicable
    selectedAuctionId?: string;
}

/**
 * Auction listing page filter / sort / pagination state.
 */
export interface AuctionListFilters {
    status?: string;
    category?: string;
    search?: string;
    sortBy?: string;
    page?: number;
    minPrice?: number;
    maxPrice?: number;
}

/**
 * Complete workspace state stored in Workspace.state (JSON column).
 *
 * Every field is optional — a fresh workspace starts as `{}`.
 * The deepMerge engine only touches keys present in an operation's payload,
 * so absent keys in a payload are always preserved in the current state.
 *
 * NEVER add: tokens, session data, isAdmin flags, wallet balances, or any
 * value that influences server-side authorization decisions.
 */
export interface WorkspaceStateData {
    // Auction creation form draft
    auctionForm?: AuctionFormDraft | null;

    // Per-auction edit form drafts; key = auctionId
    auctionEditForms?: Record<string, AuctionEditDraft>;

    // Last visited navigation state
    navigation?: NavigationState | null;

    // Auction listing page filter state
    auctionListFilters?: AuctionListFilters;

    // Draft bid amounts, keyed by auctionId.
    // These are UI state only — the actual bid goes through POST /api/auctions/:id/bid.
    bidDrafts?: Record<string, number>;

    // Scroll positions keyed by route path
    scrollPositions?: Record<string, number>;
}

// ─── A single incoming operation from the client ─────────────────────────────

export interface IncomingOperation {
    operationId: string;   // Client-generated UUID (crypto.randomUUID())
    deviceId: string;      // Persistent device fingerprint from localStorage
    type: OperationType;
    payload: Partial<WorkspaceStateData>;
    baseVersion: number;   // Workspace version the client held when generating this op
}

// ─── Result of processing one operation ──────────────────────────────────────

export type OperationResult =
    | { status: "accepted"; operationId: string; appliedVersion: number }
    | { status: "duplicate"; operationId: string }
    | { status: "rejected"; operationId: string; reason: string };

// ─── API response data shapes ─────────────────────────────────────────────────

export interface WorkspaceResponseData {
    id: string;
    version: number;
    state: WorkspaceStateData;
    updatedAt: Date;
}

export interface SyncResponseData {
    version: number;
    state: WorkspaceStateData;
    results: OperationResult[];
}

export interface OperationsResponseData {
    operations: Array<{
        operationId: string;
        deviceId: string;
        type: string;
        payload: Partial<WorkspaceStateData>;
        baseVersion: number;
        appliedVersion: number;
        createdAt: Date;
    }>;
    currentVersion: number;
}

// ─── Socket event payloads ────────────────────────────────────────────────────

export interface WorkspaceUpdatedPayload {
    version: number;
    state: WorkspaceStateData;
    // The deviceId that caused the update — receivers skip if it matches their own.
    sourceDeviceId: string;
    // Operation results so each device knows what changed and whether its
    // own operations were accepted, skipped (duplicate), or superseded.
    results: OperationResult[];
}
