import { create } from "zustand";
import { io, type Socket } from "socket.io-client";
import toast from "react-hot-toast";
import { axiosInstance } from "../lib/axios";
import { toSignupPayload } from "../lib/signupPayload.js";
import { useWorkspaceStore } from "./useWorkspaceStore";
import type { AuthUser } from "../types/api";

interface AuthStore {
  authUser: AuthUser | null;
  isCheckingAuth: boolean;
  isSigningUp: boolean;
  isLoggingIn: boolean;
  socket: Socket | null;

  checkAuth: () => Promise<void>;
  signup: (data: { fullName: string; username: string; email: string; password: string }) => Promise<void>;
  login: (data: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  updateAuthUser: (data: Partial<AuthUser>) => void;
  connectSocket: () => void;
  disconnectSocket: () => void;
}

export const useAuthStore = create<AuthStore>((set, get) => {
  const setAuthenticatedUser = async (user: AuthUser): Promise<void> => {
    if (get().authUser?.id !== user.id) {
      get().disconnectSocket();
      await useWorkspaceStore.getState().activateUser(user.id);
    }
    set({ authUser: user });
    void useWorkspaceStore.getState().init(user.id);
    get().connectSocket();
  };

  return ({
  authUser: null,
  isCheckingAuth: true,
  isSigningUp: false,
  isLoggingIn: false,
  socket: null,

  checkAuth: async () => {
    try {
      const res = await axiosInstance.get<{ data: AuthUser }>("/auth/checkauth");
      await setAuthenticatedUser(res.data.data);
    } catch {
      get().disconnectSocket();
      await useWorkspaceStore.getState().reset();
      set({ authUser: null });
    } finally {
      set({ isCheckingAuth: false });
    }
  },

  signup: async (data) => {
    set({ isSigningUp: true });
    try {
      const res = await axiosInstance.post<{ data: AuthUser; message: string }>("/auth/signup", toSignupPayload(data));
      await setAuthenticatedUser(res.data.data);
      toast.success(res.data.message);
    } catch (error: unknown) {
      toast.error(
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          "Something went wrong"
      );
    } finally {
      set({ isSigningUp: false });
    }
  },

  login: async (data) => {
    set({ isLoggingIn: true });
    try {
      const res = await axiosInstance.post<{ data: AuthUser; message: string }>("/auth/login", data);
      await setAuthenticatedUser(res.data.data);
      toast.success(res.data.message);
    } catch (error: unknown) {
      toast.error(
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          "Something went wrong"
      );
    } finally {
      set({ isLoggingIn: false });
    }
  },

  logout: async () => {
    try {
      await useWorkspaceStore.getState().stopSync();
      await axiosInstance.post("/auth/logout");
      get().disconnectSocket();
      await useWorkspaceStore.getState().reset();
      set({ authUser: null });
      toast.success("Logged out successfully");
    } catch (error: unknown) {
      if (get().authUser) void useWorkspaceStore.getState().flush();
      toast.error(
        (error as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          "Logout failed"
      );
    }
  },

  updateAuthUser: (data) => {
    const current = get().authUser;
    if (current) set({ authUser: { ...current, ...data } });
  },

  connectSocket: () => {
    const { authUser, socket } = get();
    if (!authUser || socket?.active) return;
    const userId = authUser.id;

    const newSocket: Socket = io("/", { withCredentials: true });

    newSocket.on("connect", () => {
      if (get().authUser?.id !== userId) {
        newSocket.disconnect();
        return;
      }
      newSocket.emit("joinListing");
      newSocket.emit("joinWorkspace");
    });

    // workspace real-time updates
    newSocket.on("workspaceUpdated", (payload) => {
      useWorkspaceStore.getState().handleRemoteUpdate(payload, userId);
    });

    set({ socket: newSocket });
  },

  disconnectSocket: () => {
    const { socket } = get();
    if (socket) {
      if (socket.connected) socket.emit("leaveWorkspace");
      socket.removeAllListeners();
      socket.disconnect();
    }
    set({ socket: null });
  },
  });
});
