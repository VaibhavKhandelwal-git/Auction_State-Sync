import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PaginationMeta } from "../../types/api";

interface PaginationProps {
  pagination: PaginationMeta;
  onPageChange: (page: number) => void;
  className?: string;
}

const Pagination = ({ pagination, onPageChange, className = "" }: PaginationProps) => {
  const { currentPage, hasNextPage, hasPreviousPage } = pagination;

  if (!hasNextPage && !hasPreviousPage) return null;

  return (
    <div className={`flex items-center justify-center gap-2 ${className}`}>
      <button
        onClick={() => onPageChange(currentPage - 1)}
        disabled={!hasPreviousPage}
        className="flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-muted transition hover:border-accent hover:text-accent disabled:opacity-40 disabled:cursor-not-allowed"
        aria-label="Previous page"
      >
        <ChevronLeft className="size-4" />
      </button>
      <span className="min-w-[2.5rem] rounded-lg border border-accent bg-accent/10 px-3 py-1.5 text-center text-sm font-medium text-accent">
        {currentPage}
      </span>
      <button
        onClick={() => onPageChange(currentPage + 1)}
        disabled={!hasNextPage}
        className="flex size-9 items-center justify-center rounded-lg border border-line bg-surface text-muted transition hover:border-accent hover:text-accent disabled:opacity-40 disabled:cursor-not-allowed"
        aria-label="Next page"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
};

export default Pagination;
