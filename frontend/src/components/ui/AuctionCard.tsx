import { useState } from "react";
import { Link } from "react-router";
import { User, ImageOff } from "lucide-react";
import type { CSSProperties } from "react";
import type { Auction } from "../../types/api";
import { formatPrice, categoryLabels } from "../../lib/utils";
import StatusBadge from "./StatusBadge";
import Countdown from "./Countdown";

interface AuctionCardProps {
  auction: Auction;
  className?: string;
  style?: CSSProperties;
  editorialLead?: boolean;
}

const AuctionCard = ({ auction, className = "", style, editorialLead = false }: AuctionCardProps) => {
  const thumb = auction.images[0]?.url ?? null;
  const [failedThumb, setFailedThumb] = useState<string | null>(null);

  return (
    <article
      className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-lg border border-line bg-surface transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-md ${className}`}
      style={style}
    >
      <Link to={`/auctions/${auction.id}`} aria-label={`View auction: ${auction.title}`} className="absolute inset-0 z-10 rounded-lg" />
      <div className={`relative overflow-hidden bg-surface-2 ${editorialLead ? "aspect-[16/10]" : "aspect-[5/4]"}`}>
        {thumb && failedThumb !== thumb ? (
          <img
            src={thumb}
            alt={auction.title}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
            decoding="async"
            onError={() => setFailedThumb(thumb)}
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2 text-muted">
            <span className="flex size-12 items-center justify-center rounded-full border border-line bg-surface/60">
              <ImageOff className="size-5" />
            </span>
            <span className="text-xs">Image unavailable</span>
          </div>
        )}
        <div className="absolute left-3 top-3 z-[1]">
          <StatusBadge status={auction.status} />
        </div>
        <div className="absolute right-3 top-3 z-[1]">
          <span className="rounded-full bg-bg/80 px-2.5 py-0.5 text-xs font-medium text-muted backdrop-blur-sm">
            {categoryLabels[auction.category]}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <h3 className="line-clamp-2 min-h-[2.75rem] font-medium leading-snug text-ink transition-colors group-hover:text-accent">
          {auction.title}
        </h3>

        <Link
          to={`/seller/${auction.seller.username}`}
          aria-label={`View ${auction.seller.fullName}'s profile`}
          className="relative z-20 flex w-fit items-center gap-2 text-xs text-muted transition-colors hover:text-accent"
        >
          {auction.seller.profilePicture ? (
            <img
              src={auction.seller.profilePicture}
              alt={auction.seller.fullName}
              className="size-5 rounded-full border border-line object-cover"
            />
          ) : (
            <span className="flex size-5 items-center justify-center rounded-full bg-surface-2">
              <User className="size-3" />
            </span>
          )}
          <span>@{auction.seller.username}</span>
        </Link>

        <div className="mt-auto flex items-end justify-between gap-2 border-t border-line pt-3">
          <div>
            <p className="text-xs text-muted">Current bid</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">
              {formatPrice(auction.currentPrice)}
            </p>
          </div>
          <Countdown
            endTime={auction.endTime}
            startTime={auction.startTime}
            status={auction.status}
            compact
          />
        </div>
      </div>
    </article>
  );
};

export default AuctionCard;
