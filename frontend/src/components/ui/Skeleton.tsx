interface SkeletonProps {
  className?: string;
}

interface AuctionCardSkeletonProps extends SkeletonProps {
  editorialLead?: boolean;
}

export const Skeleton = ({ className = "" }: SkeletonProps) => (
  <div className={`skeleton-shimmer rounded-md ${className}`} />
);

export const AuctionCardSkeleton = ({ className = "", editorialLead = false }: AuctionCardSkeletonProps) => (
  <div className={`overflow-hidden rounded-lg border border-line bg-surface ${className}`}>
    <Skeleton className={`${editorialLead ? "aspect-[16/10]" : "aspect-[5/4]"} w-full rounded-none`} />
    <div className="p-4 space-y-3">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
      <div className="flex items-center justify-between pt-1">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-5 w-16" />
      </div>
    </div>
  </div>
);

export const AuctionDetailSkeleton = () => (
  <div className="space-y-6">
    <Skeleton className="aspect-video w-full rounded-2xl" />
    <div className="space-y-4">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <div className="flex gap-4 pt-2">
        <Skeleton className="h-12 w-40" />
        <Skeleton className="h-12 w-40" />
      </div>
    </div>
  </div>
);

export const DashboardStatSkeleton = () => (
  <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
    <Skeleton className="h-3 w-24" />
    <Skeleton className="h-8 w-32" />
    <Skeleton className="h-3 w-16" />
  </div>
);

export default Skeleton;
