import { useEffect, useState } from "react";
import { useParams } from "react-router";
import { BadgeCheck, CircleAlert, PackageOpen, UserRound } from "lucide-react";
import PageShell from "../components/layout/PageShell";
import AuctionCard from "../components/ui/AuctionCard";
import Pagination from "../components/ui/Pagination";
import { AuctionCardSkeleton } from "../components/ui/Skeleton";
import { fetchSellerAuctions } from "../api/auctions";
import { fetchSellerProfile } from "../api/users";
import type { Auction, PaginatedAuctions, SellerProfile } from "../types/api";
import { extractError, formatDate } from "../lib/utils";

const SellerPage = () => {
  const { username = "" } = useParams();
  const [seller, setSeller] = useState<SellerProfile | null>(null);
  const [listings, setListings] = useState<PaginatedAuctions | null>(null);
  const [listingsSellerId, setListingsSellerId] = useState("");
  const [page, setPage] = useState(1);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileUsername, setProfileUsername] = useState("");
  const [loadingListings, setLoadingListings] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchSellerProfile(username)
      .then((profile) => {
        if (active) setSeller(profile);
      })
      .catch((cause: unknown) => {
        if (active) setError(extractError(cause));
      })
      .finally(() => {
        if (active) {
          setProfileUsername(username);
          setLoadingProfile(false);
        }
      });
    return () => {
      active = false;
    };
  }, [username]);

  useEffect(() => {
    if (!seller || seller.username !== username) return;
    let active = true;
    fetchSellerAuctions(seller.id, page)
      .then((data) => {
        if (active) setListings(data);
      })
      .catch((cause: unknown) => {
        if (active) {
          setListings(null);
          setError(extractError(cause));
        }
      })
      .finally(() => {
        if (active) {
          setListingsSellerId(seller.id);
          setLoadingListings(false);
        }
      });
    return () => {
      active = false;
    };
  }, [seller, page, username]);

  const changePage = (nextPage: number) => {
    setLoadingListings(true);
    setError("");
    setPage(nextPage);
  };

  return (
    <PageShell>
      {loadingProfile || profileUsername !== username ? (
        <div className="animate-fade-up rounded-xl border border-line bg-surface p-6 sm:p-8">
          <div className="flex items-center gap-5">
            <span className="skeleton-shimmer size-20 rounded-full" />
            <div className="flex-1 space-y-3"><span className="skeleton-shimmer block h-5 w-44 rounded" /><span className="skeleton-shimmer block h-3 w-28 rounded" /></div>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-3"><span className="skeleton-shimmer h-16 rounded-lg" /><span className="skeleton-shimmer h-16 rounded-lg" /><span className="skeleton-shimmer h-16 rounded-lg" /></div>
        </div>
      ) : seller?.username === username ? (
        <>
          <header className="rounded-xl border border-line bg-surface p-6 sm:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              {seller.profilePicture ? <img src={seller.profilePicture} alt={seller.fullName} className="size-20 rounded-full border border-line object-cover" /> : <span className="flex size-20 items-center justify-center rounded-full bg-surface-2 text-muted"><UserRound className="size-9" /></span>}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">Seller profile</p>
                <h1 className="mt-1 flex items-center gap-2 font-display text-3xl font-semibold">{seller.fullName}<BadgeCheck className="size-5 text-accent" /></h1>
                <p className="mt-1 text-sm text-muted">@{seller.username} · Member since {formatDate(seller.createdAt)}</p>
              </div>
            </div>
            <div className="mt-7 grid grid-cols-3 gap-3 border-t border-line pt-5">
              <ProfileMetric label="Auctions" value={seller.stats.totalAuctions} />
              <ProfileMetric label="Live now" value={seller.stats.activeAuctions} />
              <ProfileMetric label="Sold" value={seller.stats.soldAuctions} />
            </div>
          </header>

          <section className="mt-9">
            <div className="mb-5">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">From this seller</p>
              <h2 className="mt-1 font-display text-2xl font-semibold">Auctions</h2>
            </div>
            {error && <div role="alert" className="mb-4 rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</div>}
            {loadingListings || listingsSellerId !== seller.id ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <AuctionCardSkeleton key={index} />)}</div>
            ) : listings?.auctions.length ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{listings.auctions.map((auction: Auction, index) => <AuctionCard key={auction.id} auction={auction} className="animate-fade-up" style={{ animationDelay: `${index * 45}ms` }} />)}</div>
                <Pagination pagination={listings.pagination} onPageChange={changePage} className="mt-7" />
              </>
            ) : (
              <div className="rounded-xl border border-dashed border-line bg-surface/50 px-5 py-10 text-center">
                <PackageOpen className="mx-auto size-6 text-muted" />
                <p className="mt-3 text-sm font-medium">No auctions to show</p>
                <p className="mt-1 text-xs text-muted">This seller doesn’t have any visible listings right now.</p>
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center">
          <CircleAlert className="mx-auto size-8 text-negative" />
          <h1 className="mt-4 font-display text-2xl font-semibold">Seller not found</h1>
          <p className="mt-2 text-sm text-muted">{error || "This profile may no longer be available."}</p>
        </div>
      )}
    </PageShell>
  );
};

const ProfileMetric = ({ label, value }: { label: string; value: number }) => (
  <div className="rounded-lg bg-bg px-3 py-3 text-center">
    <p className="font-display text-2xl font-semibold tabular-nums">{value}</p>
    <p className="mt-1 text-xs text-muted">{label}</p>
  </div>
);

export default SellerPage;
