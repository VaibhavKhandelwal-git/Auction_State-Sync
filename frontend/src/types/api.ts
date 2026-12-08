// mirrors the exact shapes returned by the backend — do not invent fields

export interface ApiResponse<T> {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
}

export interface WalletSummary {
  balance: string; // Prisma Decimal → string
}

export interface AuthUser {
  id: string;
  fullName: string;
  username: string;
  email: string;
  profilePicture: string | null;
  cloudinaryPublicId: string | null;
  isEmailVerified: boolean;
  isAdmin: boolean;
  createdAt: string;
  updatedAt: string;
  wallet: WalletSummary | null; // only present on login/signup response
}

export type AuctionStatus = "UPCOMING" | "ACTIVE" | "ENDED" | "CANCELLED";
export type AuctionCategory =
  | "ELECTRONICS"
  | "GAMING"
  | "FASHION"
  | "COLLECTIBLES"
  | "SNEAKERS"
  | "FURNITURE"
  | "BOOKS_MANGA"
  | "OTHER";

export interface AuctionImage {
  url: string;
  publicId: string;
}

export interface SellerSummary {
  id: string;
  fullName: string;
  username: string;
  profilePicture: string | null;
}

export interface Auction {
  id: string;
  title: string;
  description: string;
  startingPrice: string;
  currentPrice: string;
  startTime: string;
  endTime: string;
  status: AuctionStatus;
  category: AuctionCategory;
  images: AuctionImage[];
  sellerId: string;
  seller: SellerSummary;
  winnerId: string | null;
  winner?: SellerSummary | null;
  createdAt: string;
  updatedAt: string;
}

export type AuctionSnapshot = Omit<Auction, "seller"> & {
  seller?: SellerSummary;
};

export type MyAuction = Omit<Auction, "seller"> & {
  seller?: SellerSummary;
};

export interface Bid {
  id: string;
  amount: string;
  auctionId: string;
  userId: string;
  createdAt: string;
  user?: {
    id: string;
    fullName: string;
    username: string;
    profilePicture: string | null;
  };
}

export interface MyParticipatedAuction extends Auction {
  bids: Array<{
    amount: string;
    createdAt: string;
  }>;
}

export interface PaginationMeta {
  currentPage: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedAuctions<
  TAuction extends Omit<Auction, "seller"> & { seller?: SellerSummary } = Auction
> {
  auctions: TAuction[];
  pagination: PaginationMeta;
}

export interface WalletTransaction {
  id: string;
  type: "CREDIT" | "DEBIT";
  amount: string;
  description: string | null;
  createdAt: string;
}

export interface WalletData {
  balance: string;
  transactions: WalletTransaction[];
  pagination: PaginationMeta;
}

// dashboard — from GET /api/users/dashboard/stats
export interface DashboardStats {
  buyer: {
    bidsPlaced: number;
    auctionsParticipated: number;
    auctionsWon: number;
    estimatedWinningValue: string | number;
  };
  seller: {
    totalListed: number;
    activeAuctions: number;
    upcomingAuctions: number;
    endedAuctions: number;
    soldAuctions: number;
    totalBidsReceived: number;
    estimatedSalesValue: string | number;
  };
  recentActivity: ActivityItem[];
  payments: {
    completedEarnings: number;
    completedSpending: number;
    note: string;
  };
}

export interface ActivityItem {
  type: "BID_PLACED" | "AUCTION_CREATED";
  id: string;
  amount: string | number;
  createdAt: string;
  auctionId: string;
  auctionTitle: string;
  auctionStatus: AuctionStatus;
}

// public seller profile — from GET /api/users/seller/:username
export interface SellerProfile {
  id: string;
  username: string;
  fullName: string;
  profilePicture: string | null;
  createdAt: string;
  stats: {
    totalAuctions: number;
    activeAuctions: number;
    soldAuctions: number;
  };
}

// seller auction listings — from GET /api/auctions/seller/:sellerId
export interface SellerAuctionsResponse {
  seller: SellerSummary;
  auctions: Auction[];
  pagination: PaginationMeta;
}

// workspace / StateSync types — mirror backend workspace.types.ts exactly
export type OperationType =
  | "UPDATE_AUCTION_FORM"
  | "UPDATE_AUCTION_EDIT_FORM"
  | "CLEAR_AUCTION_FORM"
  | "CLEAR_AUCTION_EDIT_FORM"
  | "UPDATE_BID_DRAFT"
  | "CLEAR_BID_DRAFT"
  | "UPDATE_FILTERS"
  | "UPDATE_NAVIGATION"
  | "UPDATE_SCROLL_POSITION"
  | "CLEAR_WORKSPACE";

export interface WorkspaceStateData {
  auctionForm?: {
    title?: string;
    description?: string;
    category?: string;
    startingPrice?: number;
    startTime?: string;
    endTime?: string;
    images?: Array<{ url: string; publicId: string }>;
    step?: number;
  } | null;
  auctionEditForms?: Record<string, { title?: string; description?: string; category?: string }>;
  navigation?: { path: string; tab?: string; selectedAuctionId?: string } | null;
  auctionListFilters?: {
    status?: string;
    category?: string;
    search?: string;
    sortBy?: string;
    page?: number;
    minPrice?: number;
    maxPrice?: number;
  };
  bidDrafts?: Record<string, number>;
  scrollPositions?: Record<string, number>;
}

export interface WorkspaceResponse {
  id: string;
  version: number;
  state: WorkspaceStateData;
  updatedAt: string;
}

export interface IncomingOperation {
  operationId: string;
  deviceId: string;
  type: OperationType;
  payload: Partial<WorkspaceStateData>;
  baseVersion: number;
}

export type OperationResult =
  | { status: "accepted"; operationId: string; appliedVersion: number }
  | { status: "duplicate"; operationId: string }
  | { status: "rejected"; operationId: string; reason: string };

export interface SyncResponse {
  version: number;
  state: WorkspaceStateData;
  results: OperationResult[];
}

export interface WorkspaceUpdatedPayload {
  version: number;
  state: WorkspaceStateData;
  sourceDeviceId: string;
  results: OperationResult[];
}
