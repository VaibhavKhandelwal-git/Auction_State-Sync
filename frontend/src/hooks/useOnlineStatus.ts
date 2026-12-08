import { useEffect } from "react";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

/**
 * Syncs navigator.onLine into the workspace store and flushes
 * pending operations on reconnect.
 */
export const useOnlineStatus = () => {
  const setOnline = useWorkspaceStore((s) => s.setOnline);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [setOnline]);
};
