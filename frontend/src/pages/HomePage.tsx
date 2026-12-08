import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  Armchair,
  ArrowRight,
  BookOpen,
  Camera,
  Footprints,
  Gamepad2,
  Gem,
  Laptop,
  PackageSearch,
  Shirt,
  Tags,
  Timer,
} from "lucide-react";
import PageShell from "../components/layout/PageShell";
import AuctionCard from "../components/ui/AuctionCard";
import { AuctionCardSkeleton } from "../components/ui/Skeleton";
import Reveal from "../components/ui/Reveal";
import StatusBadge from "../components/ui/StatusBadge";
import Countdown from "../components/ui/Countdown";
import { fetchAuctions } from "../api/auctions";
import type { Auction, AuctionCategory } from "../types/api";
import { categoryLabels, extractError, formatPrice } from "../lib/utils";
import { useWorkspaceStore } from "../store/useWorkspaceStore";
import { useAuthStore } from "../store/useAuthStore";
import booksMangaImage from "../assets/categories/books-manga.jpg";
import collectiblesImage from "../assets/categories/collectibles.jpg";
import electronicsImage from "../assets/categories/electronics.jpg";
import fashionImage from "../assets/categories/fashion.jpg";
import furnitureImage from "../assets/categories/furniture.jpg";
import gamingImage from "../assets/categories/gaming.jpg";
import otherImage from "../assets/categories/other.jpg";
import sneakersImage from "../assets/categories/sneakers.jpg";
import heroSneakerImage from "../assets/hero-sneaker.webp";

const categoryIcons: Record<AuctionCategory, typeof Laptop> = {
  ELECTRONICS: Laptop,
  GAMING: Gamepad2,
  FASHION: Shirt,
  COLLECTIBLES: Gem,
  SNEAKERS: Footprints,
  FURNITURE: Armchair,
  BOOKS_MANGA: BookOpen,
  OTHER: Tags,
};

const categoryImages: Record<AuctionCategory, string> = {
  ELECTRONICS: electronicsImage,
  GAMING: gamingImage,
  FASHION: fashionImage,
  COLLECTIBLES: collectiblesImage,
  SNEAKERS: sneakersImage,
  FURNITURE: furnitureImage,
  BOOKS_MANGA: booksMangaImage,
  OTHER: otherImage,
};

const HomePage = () => {
  const [endingSoon, setEndingSoon] = useState<Auction[]>([]);
  const [liveAuctions, setLiveAuctions] = useState<Auction[]>([]);
  const [recent, setRecent] = useState<Auction[]>([]);
  const [upcoming, setUpcoming] = useState<Auction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [failedFeaturedImage, setFailedFeaturedImage] = useState<string | null>(null);
  const navigate = useNavigate();
  const socket = useAuthStore((state) => state.socket);
  const { state: workspaceState, applyOp } = useWorkspaceStore();

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchAuctions({ status: "ACTIVE", sortBy: "asc", page: 1 }),
      fetchAuctions({ status: "ACTIVE", sortBy: "latest", page: 1 }),
      fetchAuctions({ status: "UPCOMING", sortBy: "asc", page: 1 }),
      fetchAuctions({ status: "ACTIVE", sortBy: "latest", page: 1 }),
      fetchAuctions({ status: "UPCOMING", sortBy: "latest", page: 1 }),
      fetchAuctions({ status: "ENDED", sortBy: "latest", page: 1 }),
    ])
      .then(([ending, latest, scheduled, live, upcomingLatest, endedLatest]) => {
        if (!active) return;
        setEndingSoon(ending.auctions);
        setLiveAuctions(live.auctions);
        setRecent([...latest.auctions, ...upcomingLatest.auctions, ...endedLatest.auctions]
          .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
          .slice(0, 12));
        setUpcoming(scheduled.auctions);
        setError("");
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
  }, []);

  useEffect(() => {
    if (!socket) return;
    const updatePrice = (payload: { auctionId: string; currentPrice: string | number }) => {
      const update = (auction: Auction) => auction.id === payload.auctionId
        ? { ...auction, currentPrice: String(payload.currentPrice) }
        : auction;
      setEndingSoon((items) => items.map(update));
      setLiveAuctions((items) => items.map(update));
      setRecent((items) => items.map(update));
      setUpcoming((items) => items.map(update));
    };
    socket.on("auctionPriceChanged", updatePrice);
    return () => {
      socket.off("auctionPriceChanged", updatePrice);
    };
  }, [socket]);

  const featured = endingSoon[0];
  const featuredImage = featured?.images[0]?.url ?? null;
  const categories = Object.entries(categoryLabels) as [AuctionCategory, string][];
  const savedCategory = workspaceState.auctionListFilters?.category ?? "";

  const selectCategory = (category: AuctionCategory) => {
    void applyOp("UPDATE_FILTERS", {
      auctionListFilters: { ...workspaceState.auctionListFilters, category },
    });
    navigate(`/auctions?category=${category}`);
  };

  return (
    <PageShell fullWidth>
      <section className="relative isolate aspect-[4/5] min-h-[640px] w-full overflow-hidden bg-[#080808] md:aspect-[16/10] md:min-h-0">
          <img
            src={featuredImage && failedFeaturedImage !== featuredImage ? featuredImage : heroSneakerImage}
            alt=""
            className="hero-image-drift absolute inset-0 size-full object-cover object-center"
            onError={() => {
              if (featuredImage) setFailedFeaturedImage(featuredImage);
            }}
          />
          <div className="hero-image-scrim absolute inset-0" />

          <div className="absolute inset-0 mx-auto flex max-w-7xl flex-col justify-between px-5 py-8 sm:px-8 sm:py-10 lg:px-12 lg:py-12">
            <div className="flex flex-1 items-center py-14 sm:py-16">
              <div className="animate-fade-up max-w-3xl">
                <h1 className="font-display text-5xl font-medium leading-[0.98] tracking-[-0.045em] text-white sm:text-6xl lg:text-7xl xl:text-8xl">
                  Good finds.
                  <br />
                  <span className="text-accent">Great stories.</span>
                </h1>
                <p className="mt-6 max-w-lg text-sm leading-7 text-white/75 sm:text-base sm:leading-8">
                  Discover pieces worth keeping, meet the people behind them, and make your bid when the moment feels right.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Link to="/auctions" className="hero-primary-cta inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition duration-200 hover:-translate-y-0.5 hover:bg-accent-hover">
                    Explore auctions <ArrowRight className="size-4" />
                  </Link>
                  <Link to="/auctions/create" className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-black/20 px-5 py-3 text-sm font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:border-white/70 hover:bg-black/35">
                    <Camera className="size-4" /> Sell something
                  </Link>
                </div>
                {featured && (
                  <div className="mt-9 max-w-2xl border-t border-white/25 pt-4">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <StatusBadge status={featured.status} />
                      <span className="text-xs text-white/70">{categoryLabels[featured.category]}</span>
                      <span className="inline-flex items-center gap-1.5 text-xs text-white/70">
                        <Timer className="size-3.5 text-accent" />
                        <Countdown endTime={featured.endTime} startTime={featured.startTime} status={featured.status} compact />
                      </span>
                    </div>
                    <Link to={`/auctions/${featured.id}`} className="mt-2 block max-w-xl font-display text-xl font-semibold leading-tight text-white transition-colors hover:text-accent sm:text-2xl">
                      {featured.title}
                    </Link>
                    <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                      <span className="text-white"><span className="text-white/65">Current bid </span><span className="font-semibold tabular-nums">{formatPrice(featured.currentPrice)}</span></span>
                      <Link to={`/seller/${featured.seller.username}`} className="inline-flex items-center gap-2 text-white/70 transition-colors hover:text-white">
                        {featured.seller.profilePicture ? (
                          <img src={featured.seller.profilePicture} alt="" className="size-5 rounded-full object-cover" />
                        ) : (
                          <span className="flex size-5 items-center justify-center rounded-full bg-white/15 text-[10px] text-white">
                            {featured.seller.username.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        @{featured.seller.username}
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

      <div className="mx-auto w-full max-w-screen-2xl px-5 sm:px-8 lg:px-12">
        <section className="border-y border-line py-12 sm:py-14">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">Browse by interest</p>
              <h2 className="mt-1 font-display text-3xl font-medium tracking-tight sm:text-4xl">Find your corner</h2>
            </div>
            <Link to="/auctions" className="hidden items-center gap-1 text-sm font-medium text-accent hover:gap-2 sm:inline-flex">All auctions <ArrowRight className="size-4" /></Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {categories.map(([category, label], index) => {
              const Icon = categoryIcons[category];
              return (
                <button
                  type="button"
                  key={category}
                  onClick={() => selectCategory(category)}
                  aria-pressed={savedCategory === category}
                  className={`group card-arrive relative aspect-[5/4] overflow-hidden rounded-lg border text-left shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-accent/70 hover:shadow-lg ${savedCategory === category ? "border-accent ring-2 ring-accent/50" : "border-line"}`}
                  style={{ animationDelay: `${index * 45}ms` }}
                >
                  <img src={categoryImages[category]} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-110" />
                  <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/5 transition-colors group-hover:from-black/90" />
                  <span className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 text-white sm:inset-x-4 sm:bottom-4">
                    <span className="flex items-center gap-2 text-sm font-semibold drop-shadow-sm sm:text-base">
                      <Icon className="size-4 shrink-0" />
                      {label}
                    </span>
                    <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-1" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {error && (
          <div role="alert" className="mt-8 rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">
            Auctions could not be loaded: {error}
          </div>
        )}

        <Reveal>
          <AuctionSection
            title="Live auctions"
            eyebrow="Happening now"
            auctions={liveAuctions.slice(0, 8)}
            loading={loading}
            href="/auctions?status=ACTIVE&sortBy=asc"
            rail
            empty={{ title: "Nothing live just yet", description: "Explore what is coming up or check back as new sellers list.", actionLabel: "Browse upcoming", actionTo: "/auctions?status=UPCOMING&sortBy=asc" }}
          />
        </Reveal>

        <Reveal>
          <AuctionSection
            title="Ending soon"
            eyebrow="The clock is moving"
            auctions={endingSoon.slice(0, 4)}
            loading={loading}
            href="/auctions?status=ACTIVE&sortBy=asc"
            empty={{ title: "No auctions are close to ending", description: "See all current listings and find one worth following.", actionLabel: "Explore auctions", actionTo: "/auctions" }}
          />
        </Reveal>

        <Reveal>
          <AuctionSection
            title="Recently added"
            eyebrow="Fresh on grabit"
            auctions={recent.slice(0, 7)}
            loading={loading}
            href="/auctions?status=ACTIVE&sortBy=latest"
            editorial
            empty={{ title: "The next listing could be yours", description: "There are no auctions to show yet. Share something worth finding.", actionLabel: "Create an auction", actionTo: "/auctions/create" }}
          />
        </Reveal>

        <Reveal>
          <AuctionSection
            title="Coming up"
            eyebrow="On the horizon"
            auctions={upcoming.slice(0, 4)}
            loading={loading}
            href="/auctions?status=UPCOMING&sortBy=asc"
            empty={{ title: "Nothing scheduled yet", description: "Explore live listings while sellers prepare their next auctions.", actionLabel: "See live auctions", actionTo: "/auctions?status=ACTIVE&sortBy=asc" }}
          />
        </Reveal>
      </div>
    </PageShell>
  );
};

interface AuctionSectionProps {
  title: string;
  eyebrow: string;
  auctions: Auction[];
  loading: boolean;
  href: string;
  empty: {
    title: string;
    description: string;
    actionLabel: string;
    actionTo: string;
  };
  rail?: boolean;
  editorial?: boolean;
}

const AuctionSection = ({ title, eyebrow, auctions, loading, href, empty, rail = false, editorial = false }: AuctionSectionProps) => {
  const gridClass = rail
    ? "flex snap-x snap-mandatory gap-5 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    : editorial
      ? "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-12"
      : "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4";

  const cardClass = (index: number) => {
    if (rail) return "w-[min(84vw,360px)] shrink-0 snap-start";
    if (editorial) return index === 0 ? "lg:col-span-6" : "lg:col-span-3";
    return "";
  };

  return (
    <section className="py-12 sm:py-14">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">{eyebrow}</p>
          <h2 className="mt-1 font-display text-3xl font-medium tracking-tight sm:text-4xl">{title}</h2>
        </div>
        <Link to={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-accent transition-all hover:gap-2">See all <ArrowRight className="size-4" /></Link>
      </div>
      {loading ? (
        <div className={gridClass}>
          {[0, 1, 2, 3, 4, 5, 6].slice(0, editorial ? 7 : 4).map((index) => (
            <AuctionCardSkeleton key={index} className={cardClass(index)} editorialLead={editorial && index === 0} />
          ))}
        </div>
      ) : auctions.length ? (
        <div className={gridClass}>
          {auctions.map((auction, index) => (
            <AuctionCard
              key={auction.id}
              auction={auction}
              className={`${cardClass(index)} card-arrive`}
              editorialLead={editorial && index === 0}
              style={{ animationDelay: `${index * 70}ms` }}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
              <PackageSearch className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">{empty.title}</p>
              <p className="mt-0.5 text-sm text-muted">{empty.description}</p>
            </div>
          </div>
          <Link to={empty.actionTo} className="inline-flex shrink-0 items-center gap-1.5 pl-[52px] text-sm font-semibold text-accent transition-all hover:gap-2.5 sm:pl-0">
            {empty.actionLabel} <ArrowRight className="size-4" />
          </Link>
        </div>
      )}
    </section>
  );
};

export default HomePage;
