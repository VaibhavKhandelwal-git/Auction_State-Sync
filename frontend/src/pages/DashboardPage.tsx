import { useEffect, useState } from "react";
import { Activity, ArrowRight, BadgeCheck, CircleDollarSign, Gavel, PackageCheck, Store } from "lucide-react";
import { Link } from "react-router";
import PageShell from "../components/layout/PageShell";
import AuctionCard from "../components/ui/AuctionCard";
import Pagination from "../components/ui/Pagination";
import EmptyState from "../components/ui/EmptyState";
import { AuctionCardSkeleton, DashboardStatSkeleton } from "../components/ui/Skeleton";
import { fetchDashboardStats } from "../api/users";
import { fetchMyAuctions, fetchMyParticipatedAuctions, fetchMyWonAuctions } from "../api/auctions";
import type { ActivityItem, Auction, AuctionStatus, DashboardStats, MyAuction, MyParticipatedAuction, PaginatedAuctions } from "../types/api";
import { extractError, formatDate, formatPrice } from "../lib/utils";
import { useAuthStore } from "../store/useAuthStore";

type DashboardTab = "overview" | "my-auctions" | "my-bids" | "won";

const DashboardPage = () => {
  const [tab, setTab] = useState<DashboardTab>("overview");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState("");

  useEffect(() => {
    let active = true;
    fetchDashboardStats()
      .then((data) => {
        if (active) setStats(data);
      })
      .catch((error: unknown) => {
        if (active) setStatsError(extractError(error));
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const tabs: { value: DashboardTab; label: string }[] = [
    { value: "overview", label: "Overview" },
    { value: "my-auctions", label: "My auctions" },
    { value: "my-bids", label: "My bids" },
    { value: "won", label: "Won" },
  ];

  return (
    <PageShell>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Your grabit</p>
          <h1 className="mt-2 font-display text-4xl font-semibold">Dashboard</h1>
          <p className="mt-2 text-sm text-muted">A clear view of your auctions and activity.</p>
        </div>
        <Link to="/auctions/create" className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink transition hover:-translate-y-0.5">Create auction <ArrowRight className="size-4" /></Link>
      </header>

      <nav className="mb-7 flex gap-1 overflow-x-auto border-b border-line" aria-label="Dashboard sections">
        {tabs.map(({ value, label }) => (
          <button key={value} type="button" onClick={() => setTab(value)} className={`relative whitespace-nowrap px-4 py-3 text-sm transition-colors ${tab === value ? "font-semibold text-accent" : "text-muted hover:text-ink"}`}>
            {label}
            {tab === value && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" />}
          </button>
        ))}
      </nav>

      {tab === "overview" && (
        <Overview stats={stats} loading={statsLoading} error={statsError} />
      )}
      {tab === "my-auctions" && <AuctionsList mode="seller" />}
      {tab === "my-bids" && <AuctionsList mode="bids" />}
      {tab === "won" && <AuctionsList mode="won" />}
    </PageShell>
  );
};

const Overview = ({ stats, loading, error }: { stats: DashboardStats | null; loading: boolean; error: string }) => {
  const cards = stats ? [
    { label: "Auctions listed", value: stats.seller.totalListed, icon: Store },
    { label: "Bids placed", value: stats.buyer.bidsPlaced, icon: Gavel },
    { label: "Auctions won", value: stats.buyer.auctionsWon, icon: BadgeCheck },
    { label: "Active listings", value: stats.seller.activeAuctions, icon: CircleDollarSign, link: "/auctions/create" },
  ] : [];

  return (
    <div className="space-y-8">
      {error && <div role="alert" className="rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">Dashboard data could not be loaded: {error}</div>}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {loading ? Array.from({ length: 4 }, (_, index) => <DashboardStatSkeleton key={index} />) : cards.map(({ label, value, icon: Icon, link }) => (
          <div key={label} className="rounded-xl border border-line bg-surface p-5 transition hover:-translate-y-0.5 hover:shadow-sm">
            <div className="flex items-center justify-between text-muted"><span className="text-sm">{label}</span><Icon className="size-4 text-accent" /></div>
            {link ? <Link to={link} className="mt-4 block font-display text-2xl font-semibold hover:text-accent">{value}</Link> : <p className="mt-4 font-display text-3xl font-semibold tabular-nums">{value}</p>}
          </div>
        ))}
      </section>

      {stats && (
        <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">Your recent activity</p><h2 className="mt-1 font-display text-2xl font-semibold">The latest</h2></div>
              <Activity className="size-5 text-accent" />
            </div>
            {stats.recentActivity.length ? <ActivityList activity={stats.recentActivity} /> : <p className="mt-5 text-sm text-muted">Your auction and bidding activity will appear here.</p>}
          </section>
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">Seller snapshot</p>
            <h2 className="mt-1 font-display text-2xl font-semibold">Your listings</h2>
            <div className="mt-5 space-y-4">
              <MetricRow icon={PackageCheck} label="Active auctions" value={stats.seller.activeAuctions} />
              <MetricRow icon={Store} label="Upcoming" value={stats.seller.upcomingAuctions} />
              <MetricRow icon={Gavel} label="Bids received" value={stats.seller.totalBidsReceived} />
            </div>
            <p className="mt-5 border-t border-line pt-4 text-xs leading-5 text-muted">Estimated sales values reflect auction outcomes. Completed payment tracking is not available.</p>
          </section>
        </div>
      )}

      {stats && (
        <section className="grid gap-4 sm:grid-cols-2">
          <SummaryCard label="Estimated value of won auctions" value={formatPrice(stats.buyer.estimatedWinningValue)} detail={`${stats.buyer.auctionsWon} completed auction${stats.buyer.auctionsWon === 1 ? "" : "s"}`} />
          <SummaryCard label="Estimated sales value" value={formatPrice(stats.seller.estimatedSalesValue)} detail={`${stats.seller.soldAuctions} auction${stats.seller.soldAuctions === 1 ? "" : "s"} with a winner`} />
        </section>
      )}
    </div>
  );
};

const MetricRow = ({ icon: Icon, label, value }: { icon: typeof Store; label: string; value: number }) => (
  <div className="flex items-center gap-3">
    <span className="flex size-9 items-center justify-center rounded-lg bg-accent-soft text-accent"><Icon className="size-4" /></span>
    <span className="flex-1 text-sm text-muted">{label}</span>
    <span className="font-semibold tabular-nums">{value}</span>
  </div>
);

const SummaryCard = ({ label, value, detail }: { label: string; value: string; detail: string }) => (
  <div className="rounded-xl border border-line bg-surface p-5">
    <div className="flex items-center gap-2 text-sm text-muted"><CircleDollarSign className="size-4 text-accent" />{label}</div>
    <p className="mt-3 font-display text-3xl font-semibold tabular-nums">{value}</p>
    <p className="mt-1 text-xs text-muted">{detail}</p>
  </div>
);

const ActivityList = ({ activity }: { activity: ActivityItem[] }) => (
  <ol className="mt-5 divide-y divide-line">
    {activity.map((item) => (
      <li key={`${item.type}-${item.id}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">{item.type === "BID_PLACED" ? <Gavel className="size-4" /> : <Store className="size-4" />}</span>
        <div className="min-w-0 flex-1">
          <Link to={`/auctions/${item.auctionId}`} className="block truncate text-sm font-medium hover:text-accent">{item.auctionTitle}</Link>
          <p className="mt-0.5 text-xs text-muted">{item.type === "BID_PLACED" ? "You placed a bid" : "You created an auction"} · {formatDate(item.createdAt)}</p>
        </div>
        <span className="text-sm font-semibold tabular-nums">{formatPrice(item.amount)}</span>
      </li>
    ))}
  </ol>
);

type AuctionsListMode = "seller" | "bids" | "won";

const AuctionsList = ({ mode }: { mode: AuctionsListMode }) => {
  const authUser = useAuthStore((state) => state.authUser);
  const [data, setData] = useState<PaginatedAuctions<Auction | MyAuction | MyParticipatedAuction> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<AuctionStatus | "">("");

  useEffect(() => {
    let active = true;
    const request = mode === "seller"
      ? fetchMyAuctions({ page, sortBy: "latest", ...(status ? { status } : {}) })
      : mode === "bids"
        ? fetchMyParticipatedAuctions(page)
        : fetchMyWonAuctions(page);
    request
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(extractError(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, page, status]);

  const changePage = (nextPage: number) => {
    setLoading(true);
    setError("");
    setPage(nextPage);
  };
  const changeStatus = (nextStatus: AuctionStatus | "") => {
    setLoading(true);
    setError("");
    setStatus(nextStatus);
    setPage(1);
  };

  const heading = mode === "seller" ? "My auctions" : mode === "bids" ? "My bids" : "Won auctions";
  const description = mode === "seller" ? "Manage the auctions you have listed." : mode === "bids" ? "Auctions you have participated in with confirmed bids." : "Completed auctions where you were the winner.";

  return (
    <section>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="font-display text-2xl font-semibold">{heading}</h2><p className="mt-1 text-sm text-muted">{description}</p></div>
        {mode === "seller" && (
          <select value={status} onChange={(event) => changeStatus(event.target.value as AuctionStatus | "")} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
            <option value="">All statuses</option>
            <option value="ACTIVE">Live</option><option value="UPCOMING">Upcoming</option><option value="ENDED">Ended</option><option value="CANCELLED">Cancelled</option>
          </select>
        )}
      </header>
      {error && <div role="alert" className="mb-5 rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</div>}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <AuctionCardSkeleton key={index} />)}</div>
      ) : data?.auctions.length ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.auctions.map((auction, index) => {
              const seller = auction.seller ?? (authUser ? {
                id: authUser.id,
                fullName: authUser.fullName,
                username: authUser.username,
                profilePicture: authUser.profilePicture,
              } : undefined);
              if (!seller) return null;
              return (
                <div key={auction.id} className="animate-fade-up" style={{ animationDelay: `${index * 50}ms` }}>
                  <AuctionCard auction={{ ...auction, seller }} />
                  {mode === "bids" && "bids" in auction && auction.bids[0] && (
                    <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-surface px-3 py-2 text-xs">
                      <span className="text-muted">Your highest bid</span>
                      <span className="font-semibold tabular-nums">{formatPrice(auction.bids[0].amount)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <Pagination pagination={data.pagination} onPageChange={changePage} className="mt-7" />
        </>
      ) : (
        <EmptyState title={error ? "Could not load auctions" : "Nothing here yet"} description={error ? "Please try again in a moment." : mode === "seller" ? "Your listings will show up here." : mode === "bids" ? "Once you place a bid, its auction will appear here." : "Auctions you win will be collected here."} />
      )}
    </section>
  );
};

export default DashboardPage;
