import Dexie from "dexie";
import type { Auction, Bid, PaginatedAuctions } from "../types/api";

type AuctionCacheEntry =
  | { key: string; kind: "list"; data: PaginatedAuctions; cachedAt: number }
  | { key: string; kind: "auction"; data: Auction; cachedAt: number }
  | { key: string; kind: "bids"; data: Bid[]; cachedAt: number };

export interface WorkspaceSnapshot {
  userId: string;
  version: number;
  state: Record<string, unknown>;
}

export interface UserPendingOperation {
  userId: string;
  operationId: string;
  deviceId: string;
  type: string;
  payload: Record<string, unknown>;
  baseVersion: number;
  createdAt: number;
  lastError?: string;
}

// IndexedDB schema for StateSync offline support
class GrabitDB extends Dexie {
  // These unscoped tables are retained for data created before account isolation.
  workspaceSnapshot!: Dexie.Table<{ id: string; version: number; state: Record<string, unknown> }, string>;
  pendingOperations!: Dexie.Table<{
    operationId: string;
    deviceId: string;
    type: string;
    payload: Record<string, unknown>;
    baseVersion: number;
    createdAt: number;
  }, string>;
  meta!: Dexie.Table<{ key: string; value: unknown }, string>;
  auctionCache!: Dexie.Table<AuctionCacheEntry, string>;
  userWorkspaceSnapshots!: Dexie.Table<WorkspaceSnapshot, string>;
  userPendingOperations!: Dexie.Table<UserPendingOperation, [string, string]>;

  constructor() {
    super("grabitDB");
    this.version(1).stores({
      workspaceSnapshot: "id",
      pendingOperations: "operationId, createdAt",
      meta: "key",
    });
    this.version(2).stores({
      workspaceSnapshot: "id",
      pendingOperations: "operationId, createdAt",
      meta: "key",
      auctionCache: "key, cachedAt",
    });
    this.version(3).stores({
      workspaceSnapshot: "id",
      pendingOperations: "operationId, createdAt",
      meta: "key",
      auctionCache: "key, cachedAt",
      userWorkspaceSnapshots: "userId",
      userPendingOperations: "[userId+operationId], userId, createdAt",
    });
  }
}

export const db = new GrabitDB();

export const saveAuctionCache = async (entry: AuctionCacheEntry): Promise<void> => {
  try {
    await db.auctionCache.put(entry);
  } catch (error) {
    console.error("Unable to save auction data for offline browsing:", error);
  }
};

export const readAuctionCache = async (key: string): Promise<AuctionCacheEntry | undefined> => {
  try {
    return await db.auctionCache.get(key);
  } catch (error) {
    console.error("Unable to read cached auction data:", error);
    return undefined;
  }
};

export const getDeviceId = async (): Promise<string> => {
  return getUserDeviceId("legacy");
};

export const getUserDeviceId = async (userId: string): Promise<string> => {
  const key = `deviceId:${userId}`;
  const row = await db.meta.get(key);
  if (row) return row.value as string;
  const id = crypto.randomUUID();
  await db.meta.put({ key, value: id });
  return id;
};
