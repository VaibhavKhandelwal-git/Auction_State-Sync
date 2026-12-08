import { axiosInstance } from "../lib/axios";
import type { AuthUser, DashboardStats, SellerProfile } from "../types/api";

export const fetchMe = async () => {
  const res = await axiosInstance.get<{ data: AuthUser }>("/auth/checkauth");
  return res.data.data;
};

export const fetchSellerProfile = async (username: string) => {
  const res = await axiosInstance.get<{ data: SellerProfile }>(`/users/seller/${username}`);
  return res.data.data;
};

export const fetchDashboardStats = async () => {
  const res = await axiosInstance.get<{ data: DashboardStats }>("/users/dashboard/stats");
  return res.data.data;
};

export interface UpdateProfilePayload {
  fullName?: string;
  username?: string;
}

export const updateProfile = async (payload: UpdateProfilePayload) => {
  const res = await axiosInstance.patch<{ data: AuthUser }>("/users/profile", payload);
  return res.data.data;
};

export const updateProfilePicture = async (file: File) => {
  const form = new FormData();
  form.append("profilePicture", file);
  const res = await axiosInstance.put<{ data: AuthUser }>("/users/profile/picture", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data.data;
};
