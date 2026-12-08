import type { AuctionStatus } from "../../types/api";
import { statusLabels, statusColors } from "../../lib/utils";

interface StatusBadgeProps {
  status: AuctionStatus;
  className?: string;
}

const StatusBadge = ({ status, className = "" }: StatusBadgeProps) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusColors[status]} ${className}`}
  >
    {status === "ACTIVE" && (
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#14532d] opacity-75 dark:bg-[#86efac]" />
        <span className="relative inline-flex size-1.5 rounded-full bg-[#14532d] dark:bg-[#86efac]" />
      </span>
    )}
    {statusLabels[status]}
  </span>
);

export default StatusBadge;
