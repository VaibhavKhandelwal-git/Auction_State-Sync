import { axiosInstance } from "../lib/axios";
import type {
  Auction,
  Bid,
  PaginatedAuctions,
  AuctionStatus,
  AuctionCategory,
  AuctionImage,
  MyParticipatedAuction,
  AuctionSnapshot,
  MyAuction,
} from "../types/api";
import { readAuctionCache, saveAuctionCache } from "../lib/db";

export interface GetAuctionsParams {
  status?: AuctionStatus | "";
  category?: AuctionCategory | "";
  search?: string;
  sortBy?: "latest" | "asc" | "desc" | "priceLowToHigh" | "priceHighToLow" | "";
  page?: number;
  minPrice?: number | "";
  maxPrice?: number | "";
}

export const fetchAuctions = async (params: GetAuctionsParams) => {
  const clean: Record<string, unknown> = {};
  if (params.status) clean.status = params.status;
  if (params.category) clean.category = params.category;
  if (params.search) clean.search = params.search;
  if (params.sortBy) clean.sortBy = params.sortBy;
  if (params.page) clean.page = params.page;
  if (params.minPrice !== "" && params.minPrice !== undefined) clean.minPrice = params.minPrice;
  if (params.maxPrice !== "" && params.maxPrice !== undefined) clean.maxPrice = params.maxPrice;
  const cacheQuery = Object.entries(clean)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join("&");
  const cacheKey = `auction-list:${cacheQuery || "default"}`;
  try {
    const res = await axiosInstance.get<{ data: PaginatedAuctions }>("/auctions", { params: clean });
    await saveAuctionCache({ key: cacheKey, kind: "list", data: res.data.data, cachedAt: Date.now() });
    return res.data.data;
  } catch (error) {
    if (!navigator.onLine) {
      const cached = await readAuctionCache(cacheKey);
      if (cached?.kind === "list") return cached.data;
    }
    throw error;
  }
};

export const fetchAuctionById = async (id: string) => {
  const cacheKey = `auction:${id}`;
  try {
    const res = await axiosInstance.get<{ data: Auction }>(`/auctions/${id}`);
    await saveAuctionCache({ key: cacheKey, kind: "auction", data: res.data.data, cachedAt: Date.now() });
    return res.data.data;
  } catch (error) {
    if (!navigator.onLine) {
      const cached = await readAuctionCache(cacheKey);
      if (cached?.kind === "auction") return cached.data;
    }
    throw error;
  }
};

export const fetchAuctionBids = async (id: string, limit = 6) => {
  const cacheKey = `auction-bids:${id}:${limit}`;
  try {
    const res = await axiosInstance.get<{ data: Bid[] }>(`/auctions/${id}/bids`, {
      params: { limit },
    });
    await saveAuctionCache({ key: cacheKey, kind: "bids", data: res.data.data, cachedAt: Date.now() });
    return res.data.data;
  } catch (error) {
    if (!navigator.onLine) {
      const cached = await readAuctionCache(cacheKey);
      if (cached?.kind === "bids") return cached.data;
    }
    throw error;
  }
};

export const fetchSellerAuctions = async (
  sellerId: string,
  page = 1,
  status?: AuctionStatus
) => {
  const params: Record<string, unknown> = { page };
  if (status) params.status = status;
  const res = await axiosInstance.get<{ data: PaginatedAuctions }>(`/auctions/seller/${sellerId}`, {
    params,
  });
  return res.data.data;
};

export const fetchMyAuctions = async (params: {
  status?: AuctionStatus;
  sortBy?: string;
  page?: number;
}) => {
  const res = await axiosInstance.get<{ data: PaginatedAuctions<MyAuction> }>("/auctions/my", { params });
  return res.data.data;
};

export const fetchMyWonAuctions = async (page = 1) => {
  const res = await axiosInstance.get<{ data: PaginatedAuctions }>("/auctions/my/won", {
    params: { page },
  });
  return res.data.data;
};

export const fetchMyParticipatedAuctions = async (page = 1) => {
  const res = await axiosInstance.get<{ data: PaginatedAuctions<MyParticipatedAuction> }>("/auctions/my/participated", {
    params: { page },
  });
  return res.data.data;
};

export const uploadAuctionImage = async (file: File): Promise<AuctionImage> => {
  const form = new FormData();
  form.append("image", file);
  const res = await axiosInstance.post<{ data: AuctionImage }>("/auctions/upload-images", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data.data;
};

export interface CreateAuctionPayload {
  title: string;
  description: string;
  category: AuctionCategory;
  startingPrice: number;
  startTime: string;
  endTime: string;
  images: AuctionImage[];
}

export const createAuction = async (payload: CreateAuctionPayload) => {
  const res = await axiosInstance.post<{ data: Auction }>("/auctions", payload);
  return res.data.data;
};

export interface PlaceBidResult {
  bid: Bid;
  auction: AuctionSnapshot;
}

export const placeBid = async (auctionId: string, amount: number) => {
  const res = await axiosInstance.post<{ data: PlaceBidResult }>(`/auctions/${auctionId}/bid`, { amount });
  return res.data.data;
};

export const cancelAuction = async (id: string) => {
  const res = await axiosInstance.patch<{ data: Auction }>(`/auctions/${id}/cancel`);
  return res.data.data;
};

export const deleteAuction = async (id: string) => {
  await axiosInstance.delete(`/auctions/${id}`);
};
