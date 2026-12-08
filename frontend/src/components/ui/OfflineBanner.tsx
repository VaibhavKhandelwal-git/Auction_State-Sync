import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw, WifiOff } from "lucide-react";
import { useWorkspaceStore } from "../../store/useWorkspaceStore";

const OfflineBanner = () => {
  const {
    activeUserId,
    isOnline,
    isSyncing,
    pendingCount,
    syncStatus,
    syncError,
    lastSyncedAt,
    retry,
  } = useWorkspaceStore();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!lastSyncedAt) return;
    const timeout = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, lastSyncedAt + 5000 - Date.now())
    );
    return () => window.clearTimeout(timeout);
  }, [lastSyncedAt]);

  if (!activeUserId) return null;

  const status = isOnline ? syncStatus : "offline";
  const showSynced = lastSyncedAt !== null && now - lastSyncedAt < 5000;
  if (status === "synced" && !showSynced) return null;

  const failed = status === "failed";
  const offline = status === "offline";
  const syncing = status === "syncing" || isSyncing;
  const icon = offline
    ? <WifiOff className="size-4 shrink-0" />
    : failed
      ? <AlertCircle className="size-4 shrink-0" />
      : status === "synced"
        ? <CheckCircle2 className="size-4 shrink-0" />
        : <RefreshCw className={`size-4 shrink-0 ${syncing ? "animate-spin" : ""}`} />;
  const message = offline
    ? `You're offline. ${pendingCount ? `${pendingCount} change${pendingCount === 1 ? "" : "s"} saved on this device and waiting to sync.` : "Previously saved workspace data may be available; remote data needs a connection."}`
    : failed
      ? `Sync failed${pendingCount ? ` · ${pendingCount} pending change${pendingCount === 1 ? "" : "s"} retained` : ""}: ${syncError || "The workspace could not be refreshed."}`
      : syncing
        ? pendingCount
          ? `Syncing ${pendingCount} pending change${pendingCount === 1 ? "" : "s"}…`
          : "Syncing workspace…"
        : status === "pending"
          ? `${pendingCount} change${pendingCount === 1 ? "" : "s"} waiting to sync.`
          : "All changes synced.";

  return (
    <div
      role={failed ? "alert" : "status"}
      className={`flex items-center justify-between gap-3 border-b px-4 py-2 text-sm ${
        offline || failed
          ? "border-negative/20 bg-negative/10 text-negative"
          : status === "synced"
            ? "border-positive/20 bg-positive/10 text-positive"
            : "border-accent/20 bg-accent/10 text-ink"
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        {icon}
        <span className="truncate">{message}</span>
      </div>
      {isOnline && !syncing && (pendingCount > 0 || failed) && (
        <button
          type="button"
          onClick={() => void retry()}
          disabled={isSyncing}
          className="flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium transition-colors hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-60"
          aria-label="Retry sync"
        >
          <RefreshCw className="size-3.5" />
          Retry
        </button>
      )}
    </div>
  );
};

export default OfflineBanner;
