import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, ArrowUpRight, CircleAlert, Radio, UserRound } from "lucide-react";
import toast from "react-hot-toast";
import PageShell from "../components/layout/PageShell";
import ImageGallery from "../components/ui/ImageGallery";
import Countdown from "../components/ui/Countdown";
import StatusBadge from "../components/ui/StatusBadge";
import Button from "../components/ui/Button";
import { AuctionDetailSkeleton } from "../components/ui/Skeleton";
import { fetchAuctionBids, fetchAuctionById, placeBid } from "../api/auctions";
import { fetchWalletBalance } from "../api/wallet";
import type { Auction, AuctionSnapshot, AuctionStatus, Bid } from "../types/api";
import { extractError, formatDate, formatPrice, minNextBid } from "../lib/utils";
import { useAuthStore } from "../store/useAuthStore";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

const mergeBidHistory = (existing: Bid[], incoming: Bid[]) => {
  const byId = new Map([...existing, ...incoming].map((bid) => [bid.id, bid]));
  return [...byId.values()]
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, 6);
};

const AuctionDetailPage = () => {
  const { id = "" } = useParams();
  const { authUser, socket } = useAuthStore();
  const updateAuthUser = useAuthStore((state) => state.updateAuthUser);
  const isOnline = useWorkspaceStore((state) => state.isOnline);
  const [auction, setAuction] = useState<Auction | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedId, setLoadedId] = useState("");
  const [loadError, setLoadError] = useState("");
  const [bidValue, setBidValue] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [highlightBid, setHighlightBid] = useState(false);
  const [isLive, setIsLive] = useState(socket?.connected ?? false);
  const highlightTimer = useRef<number | null>(null);
  const liveAuctionUpdate = useRef<{ auctionId: string; update: Partial<AuctionSnapshot> } | null>(null);
  const liveBids = useRef<Bid[]>([]);

  useEffect(() => {
    let active = true;
    liveAuctionUpdate.current = null;
    liveBids.current = [];
    Promise.all([fetchAuctionById(id), fetchAuctionBids(id, 6)])
      .then(([listing, history]) => {
        if (!active) return;
        const latest = liveAuctionUpdate.current?.auctionId === id ? liveAuctionUpdate.current.update : {};
        setAuction({ ...listing, ...latest, seller: latest.seller ?? listing.seller });
        setBids(mergeBidHistory(history, liveBids.current));
      })
      .catch((error: unknown) => {
        if (active) {
          setAuction(null);
          setBids([]);
          setLoadError(extractError(error));
        }
      })
      .finally(() => {
        if (active) {
          setLoadedId(id);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!socket || !id) return;

    const joinRoom = () => {
      setIsLive(true);
      socket.emit("joinAuction", id);
    };
    const onDisconnect = () => setIsLive(false);
    const onNewBid = (payload: { bid: Bid; auction: AuctionSnapshot }) => {
      if (payload.auction.id !== id) return;
      liveAuctionUpdate.current = { auctionId: id, update: payload.auction };
      liveBids.current = mergeBidHistory(liveBids.current, [payload.bid]);
      setAuction((current) => current
        ? { ...current, ...payload.auction, seller: payload.auction.seller ?? current.seller }
        : current);
      setBids((current) => [payload.bid, ...current.filter((bid) => bid.id !== payload.bid.id)].slice(0, 6));
      setHighlightBid(true);
      if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
      highlightTimer.current = window.setTimeout(() => setHighlightBid(false), 900);
    };
    const onPriceChanged = (payload: { auctionId: string; currentPrice: string | number }) => {
      if (payload.auctionId !== id) return;
      const currentUpdate = liveAuctionUpdate.current?.auctionId === id ? liveAuctionUpdate.current.update : {};
      liveAuctionUpdate.current = { auctionId: id, update: { ...currentUpdate, currentPrice: String(payload.currentPrice) } };
      setAuction((current) => current ? { ...current, currentPrice: String(payload.currentPrice) } : current);
    };
    const onStatusChanged = (payload: { auctionId: string; status: AuctionStatus }) => {
      if (payload.auctionId !== id) return;
      const currentUpdate = liveAuctionUpdate.current?.auctionId === id ? liveAuctionUpdate.current.update : {};
      liveAuctionUpdate.current = { auctionId: id, update: { ...currentUpdate, status: payload.status } };
      setAuction((current) => current ? { ...current, status: payload.status } : current);
    };
    const onAuctionError = (message: string) => toast.error(message);

    socket.on("connect", joinRoom);
    socket.on("disconnect", onDisconnect);
    socket.on("newBid", onNewBid);
    socket.on("auctionPriceChanged", onPriceChanged);
    socket.on("auctionStatusChanged", onStatusChanged);
    socket.on("auctionError", onAuctionError);
    if (socket.connected) joinRoom();

    return () => {
      socket.off("connect", joinRoom);
      socket.off("disconnect", onDisconnect);
      socket.off("newBid", onNewBid);
      socket.off("auctionPriceChanged", onPriceChanged);
      socket.off("auctionStatusChanged", onStatusChanged);
      socket.off("auctionError", onAuctionError);
      if (socket.connected) socket.emit("leaveAuction", id);
      if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
    };
  }, [id, socket]);

  const minimumBid = useMemo(() => {
    if (!auction) return 0;
    return bids.length === 0
      ? Number(auction.startingPrice)
      : minNextBid(auction.startingPrice, auction.currentPrice);
  }, [auction, bids.length]);

  const submitBid = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!auction || !authUser) return;
    const amount = Number(bidValue);
    if (!Number.isInteger(amount) || amount < minimumBid) {
      toast.error(`Enter a whole amount of at least ${formatPrice(minimumBid)}.`);
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeBid(auction.id, amount);
      const currentUpdate = liveAuctionUpdate.current?.auctionId === auction.id ? liveAuctionUpdate.current.update : {};
      const currentPrice = Math.max(Number(result.auction.currentPrice), Number(currentUpdate.currentPrice ?? 0));
      const confirmedUpdate = { ...result.auction, ...currentUpdate, currentPrice: String(currentPrice) };
      setAuction((current) => current
        ? { ...current, ...confirmedUpdate, seller: confirmedUpdate.seller ?? current.seller }
        : current);
      setBids((current) => mergeBidHistory(current, [result.bid]));
      liveAuctionUpdate.current = { auctionId: auction.id, update: confirmedUpdate };
      liveBids.current = mergeBidHistory(liveBids.current, [result.bid]);
      setBidValue("");
      toast.success("Your bid is confirmed.");
      try {
        updateAuthUser({ wallet: await fetchWalletBalance() });
      } catch {
        toast.error("Your bid is confirmed, but wallet balance could not be refreshed.");
      }
    } catch (error: unknown) {
      toast.error(extractError(error));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || loadedId !== id) {
    return <PageShell><AuctionDetailSkeleton /></PageShell>;
  }

  if (!auction) {
    return (
      <PageShell>
        <Link to="/auctions" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-accent"><ArrowLeft className="size-4" /> Back to auctions</Link>
        <div className="rounded-xl border border-line bg-surface px-6 py-12 text-center">
          <CircleAlert className="mx-auto size-8 text-negative" />
          <h1 className="mt-4 font-display text-2xl font-semibold">This auction isn’t available</h1>
          <p className="mt-2 text-sm text-muted">{loadError || "The listing may have ended or been removed."}</p>
        </div>
      </PageShell>
    );
  }

  const isSeller = authUser?.id === auction.sellerId;
  const canBid = auction.status === "ACTIVE" && !isSeller && Boolean(authUser);

  return (
    <PageShell>
      <Link to="/auctions" className="mb-6 inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-accent"><ArrowLeft className="size-4" /> Back to auctions</Link>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
        <div className="space-y-7">
          <ImageGallery images={auction.images} title={auction.title} />
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">About this item</p>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-ink/90">{auction.description}</p>
          </section>
          <BidHistory bids={bids} currentUserId={authUser?.id} />
        </div>

        <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <StatusBadge status={auction.status} />
              {auction.status === "ACTIVE" && (
                <span className={`inline-flex items-center gap-1.5 text-xs ${isLive ? "text-positive" : "text-muted"}`}>
                  <Radio className={`size-3.5 ${isLive ? "animate-pulse-soft" : ""}`} /> {isLive ? "Live updates" : "Connecting"}
                </span>
              )}
            </div>
            <p className="mt-5 text-xs uppercase tracking-[0.13em] text-muted">{auction.category.replaceAll("_", " ")}</p>
            <h1 className="mt-2 font-display text-3xl font-semibold leading-tight">{auction.title}</h1>
            <Link to={`/seller/${auction.seller.username}`} className="mt-5 flex items-center gap-3 border-y border-line py-4 transition-colors hover:text-accent">
              {auction.seller.profilePicture ? (
                <img src={auction.seller.profilePicture} alt="" className="size-10 rounded-full object-cover" />
              ) : (
                <span className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-muted"><UserRound className="size-5" /></span>
              )}
              <span className="min-w-0">
                <span className="block text-xs text-muted">Listed by</span>
                <span className="block truncate text-sm font-medium">{auction.seller.fullName} <span className="font-normal text-muted">@{auction.seller.username}</span></span>
              </span>
              <ArrowUpRight className="ml-auto size-4 shrink-0" />
            </Link>

            <div className={`mt-5 rounded-lg bg-surface-2 p-4 ${highlightBid ? "bid-highlight" : ""}`}>
              <p className="text-xs text-muted">Current highest bid</p>
              <p className="mt-1 font-display text-3xl font-semibold tabular-nums">{formatPrice(auction.currentPrice)}</p>
              <p className="mt-2 text-xs text-muted">Starting at {formatPrice(auction.startingPrice)}</p>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-3">
              <span className="text-sm text-muted">{auction.status === "UPCOMING" ? "Starts in" : "Time remaining"}</span>
              <Countdown endTime={auction.endTime} startTime={auction.startTime} status={auction.status} />
            </div>

            {canBid ? (
              <form onSubmit={submitBid} className="mt-5 space-y-3">
                <label htmlFor="bid-amount" className="block text-sm font-medium">Your bid <span className="text-xs font-normal text-muted">Minimum {formatPrice(minimumBid)}</span></label>
                <div className="flex gap-2">
                  <div className="flex min-w-0 flex-1 items-center rounded-lg border border-line bg-bg px-3 focus-within:border-accent">
                    <span className="text-sm text-muted">₹</span>
                    <input
                      id="bid-amount"
                      type="number"
                      min={minimumBid}
                      step="1"
                      required
                      value={bidValue}
                      onChange={(event) => setBidValue(event.target.value)}
                      placeholder={String(minimumBid)}
                      className="min-w-0 flex-1 bg-transparent px-2 py-3 text-sm text-ink outline-none"
                    />
                  </div>
                  <Button type="submit" loading={submitting} disabled={!isOnline || auction.status !== "ACTIVE"}>Place bid</Button>
                </div>
                <p className="text-xs leading-5 text-muted">Bids are only confirmed after the server accepts them. Your wallet must cover the full bid amount.</p>
                {!isOnline && <p role="status" className="text-xs text-negative">You’re offline. Bidding is unavailable until you reconnect.</p>}
              </form>
            ) : (
              <div className="mt-5 rounded-lg border border-line bg-surface-2 p-4 text-sm">
                {isSeller ? (
                  <p className="text-muted">You’re the seller of this auction.</p>
                ) : authUser ? (
                  <p className="text-muted">Bidding is not available for this auction.</p>
                ) : (
                  <p className="text-muted">Sign in to place a bid. <Link to="/login" className="font-medium text-accent hover:underline">Log in</Link></p>
                )}
              </div>
            )}
            <p className="mt-5 border-t border-line pt-4 text-xs text-muted">Listed {formatDate(auction.createdAt)}</p>
          </section>
        </aside>
      </div>
    </PageShell>
  );
};

const BidHistory = ({ bids, currentUserId }: { bids: Bid[]; currentUserId?: string }) => (
  <section className="rounded-xl border border-line bg-surface p-5 sm:p-6">
    <div className="flex items-end justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">Server-confirmed activity</p>
        <h2 className="mt-1 font-display text-2xl font-semibold">Bid history</h2>
      </div>
      <span className="text-xs text-muted">Latest {bids.length}</span>
    </div>
    {bids.length ? (
      <ol className="mt-5 divide-y divide-line">
        {bids.map((bid, index) => (
          <li key={bid.id} className="animate-fade-up flex items-center gap-3 py-4 first:pt-0 last:pb-0" style={{ animationDelay: `${index * 45}ms` }}>
            {bid.user?.profilePicture ? <img src={bid.user.profilePicture} alt="" className="size-9 rounded-full object-cover" /> : <span className="flex size-9 items-center justify-center rounded-full bg-surface-2 text-muted"><UserRound className="size-4" /></span>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{bid.userId === currentUserId ? "You" : bid.user?.fullName ?? "Bidder"}</p>
              <p className="text-xs text-muted">{new Date(bid.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
            </div>
            <p className="font-semibold tabular-nums">{formatPrice(bid.amount)}</p>
          </li>
        ))}
      </ol>
    ) : (
      <p className="mt-5 rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-muted">No bids have been placed yet.</p>
    )}
  </section>
);

export default AuctionDetailPage;
