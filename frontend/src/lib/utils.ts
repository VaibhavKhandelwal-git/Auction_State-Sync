import type { AuctionCategory, AuctionStatus } from "../types/api";

// format Prisma Decimal string as Indian Rupees
export const formatPrice = (value: string | number): string => {
  const n = Number(value);
  if (isNaN(n)) return "₹0";
  return `₹${n.toLocaleString("en-IN")}`;
};

// format a date string as relative time ("2 hours ago") or absolute
export const formatRelativeTime = (dateStr: string): string => {
  const date = new Date(dateStr);
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export const formatDate = (dateStr: string): string => {
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// seconds remaining until a date
export const secondsUntil = (dateStr: string): number => {
  return Math.max(0, Math.floor((new Date(dateStr).getTime() - Date.now()) / 1000));
};

// human countdown string from seconds
export const formatCountdown = (secs: number): string => {
  if (secs <= 0) return "Ended";
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
};

export const categoryLabels: Record<AuctionCategory, string> = {
  ELECTRONICS: "Electronics",
  GAMING: "Gaming",
  FASHION: "Fashion",
  COLLECTIBLES: "Collectibles",
  SNEAKERS: "Sneakers",
  FURNITURE: "Furniture",
  BOOKS_MANGA: "Books & Manga",
  OTHER: "Other",
};

export const statusLabels: Record<AuctionStatus, string> = {
  UPCOMING: "Upcoming",
  ACTIVE: "Live",
  ENDED: "Ended",
  CANCELLED: "Cancelled",
};

export const statusColors: Record<AuctionStatus, string> = {
  ACTIVE: "bg-[#14532d]/15 text-[#14532d] border-[#14532d]/30 dark:bg-[#14532d]/40 dark:text-[#86efac] dark:border-[#22c55e]/35",
  UPCOMING: "bg-[#8a6a00]/15 text-[#8a6a00] border-[#8a6a00]/30 dark:bg-[#713f12]/40 dark:text-[#facc15] dark:border-[#eab308]/35",
  ENDED: "bg-[#b42318]/12 text-[#b42318] border-[#b42318]/30 dark:bg-[#7f1d1d]/40 dark:text-[#fca5a5] dark:border-[#ef4444]/35",
  CANCELLED: "bg-[#737373]/12 text-[#737373] border-[#737373]/30 dark:bg-[#525252]/40 dark:text-[#d4d4d4] dark:border-[#a3a3a3]/35",
};

// minimum next bid = currentPrice + ceil(startingPrice * 0.01)
export const minNextBid = (startingPrice: string, currentPrice: string): number => {
  const sp = Number(startingPrice);
  const cp = Number(currentPrice);
  const increment = Math.ceil(sp * 0.01);
  return cp + increment;
};

export const extractError = (error: unknown): string => {
  const responseError = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
  if (responseError) return responseError;
  if (error instanceof Error && error.message === "Network Error") {
    return "Unable to reach the server. Check your connection and try again.";
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    (error as { response?: unknown }).response
  ) {
    return "The server returned an unexpected response. Please try again.";
  }
  return "Something went wrong";
};
