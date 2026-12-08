import axios from "axios";
import { create } from "zustand";
import { axiosInstance } from "../lib/axios";
import { db, getUserDeviceId, type UserPendingOperation } from "../lib/db";
import { getOperationScopes, isOperationBlocked } from "../lib/workspaceSyncPolicy.js";
import type {
  WorkspaceStateData,
  WorkspaceResponse,
  IncomingOperation,
  OperationType,
  WorkspaceUpdatedPayload,
  SyncResponse,
} from "../types/api";

type SyncStatus = "offline" | "pending" | "syncing" | "synced" | "failed";

interface WorkspaceStore {
  activeUserId: string | null;
  sessionGeneration: number;
  state: WorkspaceStateData;
  version: number;
  deviceId: string | null;
  pendingCount: number;
  isOnline: boolean;
  isSyncing: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: number | null;

  activateUser: (userId: string) => Promise<void>;
  reset: () => Promise<void>;
  stopSync: () => Promise<void>;
  init: (userId: string) => Promise<void>;
  applyOp: (type: OperationType, payload: Partial<WorkspaceStateData>) => Promise<void>;
  flush: () => Promise<void>;
  retry: () => Promise<void>;
  handleRemoteUpdate: (payload: WorkspaceUpdatedPayload, userId: string) => void;
  setOnline: (online: boolean) => void;
  getPendingCount: () => Promise<number>;
}

interface RunningFlush {
  userId: string;
  generation: number;
  controller: AbortController;
  promise: Promise<void>;
}

let runningFlush: RunningFlush | null = null;
let activationRequest = 0;

const deepMerge = (
  base: Record<string, unknown>,
  patch: Record<string, unknown>
): Record<string, unknown> => {
  const result: Record<string, unknown> = { ...base };
  for (const key of Object.keys(patch)) {
    const patchValue = patch[key];
    const baseValue = result[key];
    if (patchValue === null) {
      result[key] = null;
    } else if (
      typeof patchValue === "object" && patchValue !== null && !Array.isArray(patchValue) &&
      typeof baseValue === "object" && baseValue !== null && !Array.isArray(baseValue)
    ) {
      result[key] = deepMerge(baseValue as Record<string, unknown>, patchValue as Record<string, unknown>);
    } else {
      result[key] = patchValue;
    }
  }
  return result;
};

const applyOperation = (
  state: Record<string, unknown>,
  operation: Pick<UserPendingOperation, "type" | "payload">
): Record<string, unknown> =>
  operation.type === "CLEAR_WORKSPACE"
    ? {}
    : deepMerge(state, operation.payload);

const getErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string" && message.trim()) return message;
    return error.message || "The synchronization request failed.";
  }
  if (error instanceof Error && error.message) return error.message;
  return "The synchronization request failed.";
};

const isValidationFailure = (error: unknown): boolean =>
  axios.isAxiosError(error) &&
  (error.response?.status === 400 || error.response?.status === 413 || error.response?.status === 422);

const toIncomingOperation = (operation: UserPendingOperation): IncomingOperation => ({
  operationId: operation.operationId,
  deviceId: operation.deviceId,
  type: operation.type as OperationType,
  payload: operation.payload as Partial<WorkspaceStateData>,
  baseVersion: operation.baseVersion,
});

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => {
  const isCurrentSession = (userId: string, generation: number): boolean =>
    get().activeUserId === userId && get().sessionGeneration === generation;

  const readPending = (userId: string): Promise<UserPendingOperation[]> =>
    db.userPendingOperations.where("userId").equals(userId).sortBy("createdAt");

  const saveSnapshot = async (
    userId: string,
    version: number,
    state: Record<string, unknown>
  ): Promise<void> => {
    await db.userWorkspaceSnapshots.put({ userId, version, state });
  };

  const setOperationError = async (
    operation: UserPendingOperation,
    message: string
  ): Promise<void> => {
    await db.userPendingOperations.update(
      [operation.userId, operation.operationId],
      { lastError: message }
    );
  };

  const syncOne = async (
    operation: UserPendingOperation,
    signal: AbortSignal
  ): Promise<SyncResponse> => {
    const response = await axiosInstance.post<{ data: SyncResponse }>(
      "/workspace/sync",
      { operations: [toIncomingOperation(operation)] },
      { signal }
    );
    return response.data.data;
  };

  const syncBatch = async (
    operations: UserPendingOperation[],
    signal: AbortSignal
  ): Promise<SyncResponse> => {
    const response = await axiosInstance.post<{ data: SyncResponse }>(
      "/workspace/sync",
      { operations: operations.map(toIncomingOperation) },
      { signal }
    );
    return response.data.data;
  };

  const commitSyncResponse = async (
    userId: string,
    response: SyncResponse,
    operations: UserPendingOperation[],
    blockedScopes: Set<string>
  ): Promise<{ state: WorkspaceStateData; version: number; failedMessages: string[] }> => {
    const acceptedIds = new Set<string>();
    const failedMessages: string[] = [];

    for (const result of response.results) {
      const operation = operations.find((item) => item.operationId === result.operationId);
      if (!operation) continue;

      if (result.status === "accepted" || result.status === "duplicate") {
        acceptedIds.add(result.operationId);
      } else {
        const message = result.reason || "The server rejected this operation.";
        await setOperationError(operation, message);
        failedMessages.push(message);
        getOperationScopes(operation.type, operation.payload).forEach((scope) => blockedScopes.add(scope));
      }
    }

    for (const operation of operations) {
      if (response.results.some((result) => result.operationId === operation.operationId)) continue;
      const message = "The server did not confirm this operation.";
      await setOperationError(operation, message);
      failedMessages.push(message);
      getOperationScopes(operation.type, operation.payload).forEach((scope) => blockedScopes.add(scope));
    }

    const accepted = operations.filter((operation) => acceptedIds.has(operation.operationId));
    if (accepted.length) {
      await db.userPendingOperations.bulkDelete(
        accepted.map((operation) => [userId, operation.operationId])
      );
    }

    return {
      state: response.state,
      version: response.version,
      failedMessages,
    };
  };

  const runFlush = async (
    userId: string,
    generation: number,
    controller: AbortController
  ): Promise<void> => {
    let serverState = get().state;
    let serverVersion = get().version;
    const attempted = new Set<string>();
    const blockedScopes = new Set<string>();
    let syncError: string | null = null;
    let validationIsolationNeeded = false;

    try {
      while (isCurrentSession(userId, generation) && navigator.onLine) {
        const pending = await readPending(userId);
        if (!isCurrentSession(userId, generation)) return;
        set({ pendingCount: pending.length });
        if (!pending.length) break;

        const unattempted = pending.filter((operation) => !attempted.has(operation.operationId));
        if (!unattempted.length) break;

        if (!validationIsolationNeeded && attempted.size === 0 && !blockedScopes.size) {
          const batch = unattempted.slice(0, 50);
          try {
            const response = await syncBatch(batch, controller.signal);
            if (!isCurrentSession(userId, generation)) return;
            const committed = await commitSyncResponse(userId, response, batch, blockedScopes);
            serverState = committed.state;
            serverVersion = committed.version;
            batch.forEach((operation) => attempted.add(operation.operationId));
            if (committed.failedMessages.length) {
              syncError = committed.failedMessages[0];
              validationIsolationNeeded = true;
            }
            continue;
          } catch (error: unknown) {
            if (controller.signal.aborted) return;
            if (!isValidationFailure(error)) {
              syncError = getErrorMessage(error);
              break;
            }
            validationIsolationNeeded = true;
          }
        }

        let networkFailed = false;
        for (const operation of unattempted) {
          if (!isCurrentSession(userId, generation) || controller.signal.aborted) return;

          if (isOperationBlocked(operation.type, operation.payload, blockedScopes)) {
            attempted.add(operation.operationId);
            await setOperationError(operation, "Waiting for an earlier related operation to be resolved.");
            continue;
          }

          try {
            const response = await syncOne(operation, controller.signal);
            if (!isCurrentSession(userId, generation)) return;
            const committed = await commitSyncResponse(userId, response, [operation], blockedScopes);
            serverState = committed.state;
            serverVersion = committed.version;
            attempted.add(operation.operationId);
            if (committed.failedMessages.length) {
              syncError = committed.failedMessages[0];
              validationIsolationNeeded = true;
            }
          } catch (error: unknown) {
            if (controller.signal.aborted) return;
            if (isValidationFailure(error)) {
              const message = getErrorMessage(error);
              await setOperationError(operation, message);
              getOperationScopes(operation.type, operation.payload).forEach((scope) => blockedScopes.add(scope));
              attempted.add(operation.operationId);
              syncError = syncError ?? message;
              validationIsolationNeeded = true;
              continue;
            }

            const message = getErrorMessage(error);
            await setOperationError(operation, message);
            attempted.add(operation.operationId);
            syncError = message;
            networkFailed = true;
            break;
          }
        }

        if (networkFailed) break;
      }

      if (!isCurrentSession(userId, generation)) return;
      const remaining = await readPending(userId);
      let mergedState = serverState as Record<string, unknown>;
      for (const operation of remaining) {
        mergedState = applyOperation(mergedState, operation);
      }

      await saveSnapshot(userId, serverVersion, mergedState);
      const online = navigator.onLine;
      set({
        state: mergedState as WorkspaceStateData,
        version: serverVersion,
        pendingCount: remaining.length,
        isOnline: online,
        isSyncing: false,
        syncStatus: !online
          ? "offline"
          : syncError
            ? "failed"
            : remaining.length
              ? "pending"
              : "synced",
        syncError,
        lastSyncedAt: !syncError && remaining.length === 0 && attempted.size > 0
          ? Date.now()
          : get().lastSyncedAt,
      });
    } catch (error: unknown) {
      if (!isCurrentSession(userId, generation) || controller.signal.aborted) return;
      let pendingCount = get().pendingCount;
      let syncError = getErrorMessage(error);
      try {
        pendingCount = (await readPending(userId)).length;
      } catch (countError: unknown) {
        syncError = `${syncError} Pending changes could not be counted: ${getErrorMessage(countError)}`;
      }
      set({
        pendingCount,
        isSyncing: false,
        syncStatus: navigator.onLine ? "failed" : "offline",
        syncError,
      });
    }
  };

  return {
    activeUserId: null,
    sessionGeneration: 0,
    state: {},
    version: 0,
    deviceId: null,
    pendingCount: 0,
    isOnline: navigator.onLine,
    isSyncing: false,
    syncStatus: navigator.onLine ? "synced" : "offline",
    syncError: null,
    lastSyncedAt: null,

    activateUser: async (userId) => {
      if (get().activeUserId === userId) return;
      const request = ++activationRequest;
      await get().stopSync();
      if (request !== activationRequest) return;

      set((current) => ({
        activeUserId: userId,
        sessionGeneration: current.sessionGeneration + 1,
        state: {},
        version: 0,
        deviceId: null,
        pendingCount: 0,
        isSyncing: false,
        syncStatus: navigator.onLine ? "pending" : "offline",
        syncError: null,
        lastSyncedAt: null,
      }));
    },

    reset: async () => {
      ++activationRequest;
      await get().stopSync();
      set((current) => ({
        activeUserId: null,
        sessionGeneration: current.sessionGeneration + 1,
        state: {},
        version: 0,
        deviceId: null,
        pendingCount: 0,
        isSyncing: false,
        syncStatus: navigator.onLine ? "synced" : "offline",
        syncError: null,
        lastSyncedAt: null,
      }));
    },

    stopSync: async () => {
      const current = runningFlush;
      if (!current) return;
      current.controller.abort();
      await current.promise;
    },

    init: async (userId) => {
      await get().activateUser(userId);
      if (get().activeUserId !== userId) return;
      const generation = get().sessionGeneration;

      try {
        const deviceId = await getUserDeviceId(userId);
        if (!isCurrentSession(userId, generation)) return;

        const [snapshot, pending] = await Promise.all([
          db.userWorkspaceSnapshots.get(userId),
          readPending(userId),
        ]);
        if (!isCurrentSession(userId, generation)) return;

        let hydratedState = snapshot?.state ?? {};
        for (const operation of pending) {
          hydratedState = applyOperation(hydratedState, operation);
        }
        set({
          deviceId,
          state: hydratedState as WorkspaceStateData,
          version: snapshot?.version ?? 0,
          pendingCount: pending.length,
          syncStatus: navigator.onLine
            ? pending.length
              ? "pending"
              : "synced"
            : "offline",
          syncError: null,
        });

        if (!navigator.onLine) return;
        set({ isSyncing: true, syncStatus: "syncing", syncError: null });
        const response = await axiosInstance.get<{ data: WorkspaceResponse }>("/workspace");
        if (!isCurrentSession(userId, generation)) return;

        const serverVersion = response.data.data.version;
        const serverState = response.data.data.state as Record<string, unknown>;
        const baseState = serverVersion >= (snapshot?.version ?? 0)
          ? serverState
          : (snapshot?.state ?? {}) as Record<string, unknown>;
        const currentPending = await readPending(userId);
        let mergedState = baseState;
        for (const operation of currentPending) {
          mergedState = applyOperation(mergedState, operation);
        }

        const version = Math.max(serverVersion, snapshot?.version ?? 0);
        await saveSnapshot(userId, version, mergedState);
        if (!isCurrentSession(userId, generation)) return;
        set({
          state: mergedState as WorkspaceStateData,
          version,
          pendingCount: currentPending.length,
          isSyncing: false,
          syncStatus: currentPending.length ? "pending" : "synced",
        });
        if (currentPending.length) await get().flush();
      } catch (error: unknown) {
        if (!isCurrentSession(userId, generation)) return;
        const pendingCount = (await readPending(userId)).length;
        set({
          pendingCount,
          isSyncing: false,
          syncStatus: navigator.onLine ? "failed" : "offline",
          syncError: getErrorMessage(error),
        });
      }
    },

    applyOp: async (type, payload) => {
      const { activeUserId, sessionGeneration, state, version, deviceId } = get();
      if (!activeUserId) throw new Error("Workspace is unavailable until authentication is ready.");

      const currentDeviceId = deviceId ?? await getUserDeviceId(activeUserId);
      if (!isCurrentSession(activeUserId, sessionGeneration)) return;

      const operation: UserPendingOperation = {
        userId: activeUserId,
        operationId: crypto.randomUUID(),
        deviceId: currentDeviceId,
        type,
        payload: payload as Record<string, unknown>,
        baseVersion: version,
        createdAt: Date.now(),
      };
      const newState = applyOperation(state as Record<string, unknown>, operation);

      await db.transaction(
        "rw",
        db.userPendingOperations,
        db.userWorkspaceSnapshots,
        async () => {
          await db.userPendingOperations.add(operation);
          await db.userWorkspaceSnapshots.put({
            userId: activeUserId,
            version,
            state: newState,
          });
        }
      );
      if (!isCurrentSession(activeUserId, sessionGeneration)) return;

      const pendingCount = await db.userPendingOperations.where("userId").equals(activeUserId).count();
      set({
        deviceId: currentDeviceId,
        state: newState as WorkspaceStateData,
        pendingCount,
        syncStatus: navigator.onLine ? "pending" : "offline",
        syncError: null,
      });
      if (navigator.onLine) await get().flush();
    },

    flush: async () => {
      const { activeUserId, sessionGeneration } = get();
      if (!activeUserId || !navigator.onLine) {
        if (!navigator.onLine) set({ isOnline: false, isSyncing: false, syncStatus: "offline" });
        return;
      }

      while (runningFlush) {
        if (runningFlush.userId === activeUserId && runningFlush.generation === sessionGeneration) {
          return runningFlush.promise;
        }
        await get().stopSync();
        if (!isCurrentSession(activeUserId, sessionGeneration)) return;
      }

      if (!isCurrentSession(activeUserId, sessionGeneration)) return;
      const controller = new AbortController();
      set({
        isOnline: true,
        isSyncing: true,
        syncStatus: "syncing",
        syncError: null,
      });
      const promise = runFlush(activeUserId, sessionGeneration, controller);
      const current: RunningFlush = { userId: activeUserId, generation: sessionGeneration, controller, promise };
      runningFlush = current;
      try {
        await promise;
      } finally {
        if (runningFlush === current) runningFlush = null;
      }
    },

    retry: async () => {
      const { activeUserId, pendingCount } = get();
      if (!activeUserId || !navigator.onLine) return;
      if (pendingCount > 0) {
        await get().flush();
      } else {
        await get().init(activeUserId);
      }
    },

    handleRemoteUpdate: (payload, userId) => {
      const { activeUserId, sessionGeneration, deviceId } = get();
      if (activeUserId !== userId || payload.sourceDeviceId === deviceId) return;

      void (async () => {
        const pending = await readPending(userId);
        if (!isCurrentSession(userId, sessionGeneration)) return;
        let mergedState = payload.state as Record<string, unknown>;
        for (const operation of pending) {
          mergedState = applyOperation(mergedState, operation);
        }
        await saveSnapshot(userId, payload.version, mergedState);
        if (!isCurrentSession(userId, sessionGeneration)) return;
        set({
          state: mergedState as WorkspaceStateData,
          version: payload.version,
          pendingCount: pending.length,
          syncStatus: navigator.onLine
            ? pending.length
              ? "pending"
              : "synced"
            : "offline",
        });
      })().catch((error: unknown) => {
        if (!isCurrentSession(userId, sessionGeneration)) return;
        set({ syncStatus: navigator.onLine ? "failed" : "offline", syncError: getErrorMessage(error) });
      });
    },

    setOnline: (online) => {
      const pending = get().pendingCount;
      set({
        isOnline: online,
        isSyncing: online ? get().isSyncing : false,
        syncStatus: online
          ? pending
            ? "pending"
            : "synced"
          : "offline",
        syncError: online ? get().syncError : null,
      });
      if (!online) {
        void get().stopSync();
      } else if (get().activeUserId) {
        void get().flush();
      }
    },

    getPendingCount: async () => {
      const userId = get().activeUserId;
      if (!userId) return 0;
      return db.userPendingOperations.where("userId").equals(userId).count();
    },
  };
});
