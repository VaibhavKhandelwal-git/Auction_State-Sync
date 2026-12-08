import { axiosInstance } from "../lib/axios";
import type { WalletData, WalletSummary } from "../types/api";

export const fetchWalletBalance = async () => {
  const res = await axiosInstance.get<{ data: WalletSummary }>("/users/wallet/balance");
  return res.data.data;
};

export const fetchWallet = async (page = 1) => {
  const res = await axiosInstance.get<{ data: WalletData }>("/users/wallet", {
    params: { page },
  });
  return res.data.data;
};
