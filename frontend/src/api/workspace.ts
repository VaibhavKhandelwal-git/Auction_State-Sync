import { axiosInstance } from "../lib/axios";
import type { WorkspaceResponse, IncomingOperation, SyncResponse } from "../types/api";

export const fetchWorkspace = async () => {
  const res = await axiosInstance.get<{ data: WorkspaceResponse }>("/workspace");
  return res.data.data;
};

export const syncWorkspace = async (operations: IncomingOperation[]) => {
  const res = await axiosInstance.post<{ data: SyncResponse }>("/workspace/sync", { operations });
  return res.data.data;
};
