import { create } from "zustand";
import toast from "react-hot-toast";
import { fetchAuctions, fetchAuctionById, fetchAuctionBids, placeBid as apiBid, type PlaceBidResult } from "../api/auctions";
import type { Auction, AuctionSnapshot, Bid, PaginationMeta, AuctionStatus, AuctionCategory } from "../types/api";
import { extractError } from "../lib/utils";

export interface AuctionFilters {
  status: AuctionStatus | "";
  category: AuctionCategory | "";
  search: string;
  sortBy: "latest" | "asc" | "desc" | "priceLowToHigh" | "priceHighToLow" | "";
  page: number;
  minPrice: number | "";
  maxPrice: number | "";
}

interface AuctionStore {
  auctions: Auction[];
  pagination: PaginationMeta | null;
  filters: AuctionFilters;
  isLoading: boolean;

  selectedAuction: Auction | null;
  bids: Bid[];
  isLoadingAuction: boolean;
  isPlacingBid: boolean;

  fetchAuctions: (overrides?: Partial<AuctionFilters>) => Promise<void>;
  setFilters: (f: Partial<AuctionFilters>) => void;
  resetFilters: () => void;
  fetchAuction: (id: string) => Promise<void>;
  placeBid: (auctionId: string, amount: number) => Promise<boolean>;
  handleNewBid: (data: { bid: Bid; auction: AuctionSnapshot }) => void;
  handleStatusChange: (auctionId: string, status: AuctionStatus) => void;
  refreshBids: (auctionId: string) => Promise<void>;
  clearSelectedAuction: () => void;
}

const DEFAULT_FILTERS: AuctionFilters = {
  status: "ACTIVE",
  category: "",
  search: "",
  sortBy: "",
  page: 1,
  minPrice: "",
  maxPrice: "",
};

export const useAuctionStore = create<AuctionStore>((set, get) => ({
  auctions: [],
  pagination: null,
  filters: { ...DEFAULT_FILTERS },
  isLoading: false,
  selectedAuction: null,
  bids: [],
  isLoadingAuction: false,
  isPlacingBid: false,

  setFilters: (f) => {
    // reset page to 1 when anything other than page changes
    const pageReset = Object.keys(f).some((k) => k !== "page") ? { page: 1 } : {};
    set((s) => ({ filters: { ...s.filters, ...f, ...pageReset } }));
  },

  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),

  fetchAuctions: async (overrides) => {
    set({ isLoading: true });
    const filters = { ...get().filters, ...overrides };
    try {
      const data = await fetchAuctions(filters);
      set({ auctions: data.auctions, pagination: data.pagination });
    } catch (error) {
      toast.error(extractError(error));
    } finally {
      set({ isLoading: false });
    }
  },

  fetchAuction: async (id) => {
    set({ isLoadingAuction: true, selectedAuction: null, bids: [] });
    try {
      const [auction, bids] = await Promise.all([
        fetchAuctionById(id),
        fetchAuctionBids(id, 3),
      ]);
      set({ selectedAuction: auction, bids });
    } catch (error) {
      toast.error(extractError(error));
    } finally {
      set({ isLoadingAuction: false });
    }
  },

  placeBid: async (auctionId, amount) => {
    set({ isPlacingBid: true });
    try {
      const result: PlaceBidResult = await apiBid(auctionId, amount);
      set((state) => ({
        bids: [result.bid, ...state.bids.filter((bid) => bid.id !== result.bid.id)].slice(0, 6),
        selectedAuction: state.selectedAuction?.id === auctionId
          ? { ...state.selectedAuction, currentPrice: result.auction.currentPrice }
          : state.selectedAuction,
        auctions: state.auctions.map((auction) => auction.id === auctionId
          ? { ...auction, currentPrice: result.auction.currentPrice }
          : auction),
      }));
      toast.success("Bid placed successfully!");
      return true;
    } catch (error) {
      toast.error(extractError(error));
      return false;
    } finally {
      set({ isPlacingBid: false });
    }
  },

  handleNewBid: (data) => {
    set((s) => ({
      bids: [data.bid, ...s.bids.filter((bid) => bid.id !== data.bid.id)].slice(0, 6),
      auctions: s.auctions.map((a) =>
        a.id === data.auction.id ? { ...a, currentPrice: data.auction.currentPrice } : a
      ),
      selectedAuction:
        s.selectedAuction?.id === data.auction.id
          ? { ...s.selectedAuction, currentPrice: data.auction.currentPrice }
          : s.selectedAuction,
    }));
  },

  handleStatusChange: (auctionId, status) => {
    set((s) => ({
      auctions: s.auctions.map((a) => (a.id === auctionId ? { ...a, status } : a)),
      selectedAuction:
        s.selectedAuction?.id === auctionId
          ? { ...s.selectedAuction, status }
          : s.selectedAuction,
    }));
  },

  refreshBids: async (auctionId) => {
    try {
      const bids = await fetchAuctionBids(auctionId, 3);
      set({ bids });
    } catch {
      // silent
    }
  },

  clearSelectedAuction: () => set({ selectedAuction: null, bids: [] }),
}));
