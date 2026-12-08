import { axiosInstance } from "./axios";
import type { AuthUser, ApiResponse } from "../types/api";

// backend field is "fullname" (mapped to fullName server-side)
export interface SignupPayload {
  username: string;
  fullname: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

const checkAuth = async () => {
  return axiosInstance.get<ApiResponse<AuthUser>>("/auth/checkauth");
};

const login = async (payload: LoginPayload) => {
  return axiosInstance.post<ApiResponse<AuthUser>>("/auth/login", payload);
};

const signup = async (payload: SignupPayload) => {
  return axiosInstance.post<ApiResponse<AuthUser>>("/auth/signup", payload);
};

const logout = async () => {
  return axiosInstance.post<ApiResponse<Record<string, never>>>("/auth/logout");
};

export { checkAuth, login, signup, logout };
