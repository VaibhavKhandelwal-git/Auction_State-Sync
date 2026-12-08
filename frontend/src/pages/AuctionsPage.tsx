import { useEffect, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useSearchParams } from "react-router";
import PageShell from "../components/layout/PageShell";
import AuctionCard from "../components/ui/AuctionCard";
import Pagination from "../components/ui/Pagination";
import EmptyState from "../components/ui/EmptyState";
import { AuctionCardSkeleton } from "../components/ui/Skeleton";
import { fetchAuctions, type GetAuctionsParams } from "../api/auctions";
import type { Auction, AuctionCategory, AuctionStatus, PaginatedAuctions } from "../types/api";
import { categoryLabels, extractError } from "../lib/utils";
import Reveal from "../components/ui/Reveal";
import { useAuthStore } from "../store/useAuthStore";

const defaultResults: PaginatedAuctions = {
  auctions: [],
  pagination: { currentPage: 1, hasNextPage: false, hasPreviousPage: false },
};

const AuctionsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [results, setResults] = useState<PaginatedAuctions>(defaultResults);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<GetAuctionsParams>(() => ({
    search: searchParams.get("search") ?? "",
    category: (searchParams.get("category") ?? "") as AuctionCategory | "",
    status: (searchParams.get("status") ?? "ACTIVE") as AuctionStatus | "",
    sortBy: (searchParams.get("sortBy") ?? "asc") as GetAuctionsParams["sortBy"],
    page: Number(searchParams.get("page") ?? 1),
    minPrice: "",
    maxPrice: "",
  }));
  const [priceRange, setPriceRange] = useState({ min: "", max: "" });
  const socket = useAuthStore((state) => state.socket);

  useEffect(() => {
    let active = true;

    const timer = window.setTimeout(() => {
      fetchAuctions({
        ...filters,
        minPrice: priceRange.min ? Number(priceRange.min) : "",
        maxPrice: priceRange.max ? Number(priceRange.max) : "",
      })
        .then((data) => {
          if (active) setResults(data);
        })
        .catch((cause: unknown) => {
          if (active) setError(extractError(cause));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, filters.search ? 250 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [filters, priceRange]);

  useEffect(() => {
    if (!socket) return;
    const updatePrice = (payload: { auctionId: string; currentPrice: string | number }) => {
      setResults((current) => ({
        ...current,
        auctions: current.auctions.map((auction) => auction.id === payload.auctionId
          ? { ...auction, currentPrice: String(payload.currentPrice) }
          : auction),
      }));
    };
    socket.on("auctionPriceChanged", updatePrice);
    return () => {
      socket.off("auctionPriceChanged", updatePrice);
    };
  }, [socket]);

  useEffect(() => {
    const next = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== "" && value !== undefined) next.set(key, String(value));
    });
    setSearchParams(next, { replace: true });
  }, [filters, setSearchParams]);

  const updateFilter = <K extends keyof GetAuctionsParams>(key: K, value: GetAuctionsParams[K]) => {
    setLoading(true);
    setError("");
    setFilters((current) => ({ ...current, [key]: value, page: key === "page" ? Number(value) : 1 }));
  };

  const reset = () => {
    setLoading(true);
    setError("");
    setFilters({ search: "", category: "", status: "ACTIVE", sortBy: "asc", page: 1, minPrice: "", maxPrice: "" });
    setPriceRange({ min: "", max: "" });
  };

  return (
    <PageShell>
      <Reveal>
        <header className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">The marketplace</p>
            <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Explore auctions</h1>
            <p className="mt-2 text-sm text-muted">Find something with a story behind it.</p>
          </div>
          <p className="text-sm text-muted">{loading ? "Finding listings…" : `${results.auctions.length} on this page`}</p>
        </header>
      </Reveal>

      <div className="mb-6 grid gap-3 rounded-xl border border-line bg-surface p-4 lg:grid-cols-[minmax(220px,1fr)_170px_190px_175px_auto]">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={filters.search ?? ""}
            onChange={(event) => updateFilter("search", event.target.value)}
            placeholder="Search auctions"
            aria-label="Search auctions"
            className="w-full rounded-lg border border-line bg-bg py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-accent"
          />
        </label>

        <select
          value={filters.category ?? ""}
          onChange={(event) => updateFilter("category", event.target.value as AuctionCategory | "")}
          aria-label="Filter by category"
          className="rounded-lg border border-line bg-bg px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
        >
          <option value="">All categories</option>
          {Object.entries(categoryLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>

        <select
          value={filters.status ?? "ACTIVE"}
          onChange={(event) => updateFilter("status", event.target.value as AuctionStatus)}
          aria-label="Filter by status"
          className="rounded-lg border border-line bg-bg px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
        >
          <option value="ACTIVE">Live now</option>
          <option value="UPCOMING">Upcoming</option>
          <option value="ENDED">Ended</option>
          <option value="CANCELLED">Cancelled</option>
        </select>

        <select
          value={filters.sortBy ?? ""}
          onChange={(event) => updateFilter("sortBy", event.target.value as GetAuctionsParams["sortBy"])}
          aria-label="Sort auctions"
          className="rounded-lg border border-line bg-bg px-3 py-2.5 text-sm text-ink outline-none focus:border-accent"
        >
          <option value="asc">Ending soon</option>
          <option value="desc">Ending latest</option>
          <option value="latest">Recently added</option>
          <option value="priceLowToHigh">Starting price: low to high</option>
          <option value="priceHighToLow">Starting price: high to low</option>
        </select>

        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-3 py-2.5 text-sm text-muted transition hover:border-accent hover:text-accent"
        >
          <X className="size-4" /> Reset
        </button>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-2 text-xs text-muted"><SlidersHorizontal className="size-3.5" /> Starting price</div>
        <label className="flex items-center gap-2 text-xs text-muted">
          Min
          <input
            type="number"
            min="0"
            value={priceRange.min}
            onChange={(event) => { setLoading(true); setError(""); setPriceRange((current) => ({ ...current, min: event.target.value })); }}
            className="w-28 rounded-md border border-line bg-surface px-2.5 py-2 text-sm text-ink"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-muted">
          Max
          <input
            type="number"
            min="0"
            value={priceRange.max}
            onChange={(event) => { setLoading(true); setError(""); setPriceRange((current) => ({ ...current, max: event.target.value })); }}
            className="w-28 rounded-md border border-line bg-surface px-2.5 py-2 text-sm text-ink"
          />
        </label>
      </div>

      {error && <div role="alert" className="mb-5 rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">Could not load auctions: {error}</div>}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <AuctionCardSkeleton key={index} />)}</div>
      ) : results.auctions.length ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.auctions.map((auction: Auction, index) => (
              <AuctionCard key={auction.id} auction={auction} className="animate-fade-up" style={{ animationDelay: `${index * 45}ms` }} />
            ))}
          </div>
          <Pagination pagination={results.pagination} onPageChange={(page) => updateFilter("page", page)} className="mt-8" />
        </>
      ) : (
        <EmptyState
          title={error ? "Listings unavailable" : "No auctions found"}
          description={error ? "Check your connection and try again." : "Try another search or clear some filters."}
          action={!error ? { label: "Clear filters", onClick: reset } : undefined}
        />
      )}
    </PageShell>
  );
};

export default AuctionsPage;
