import type { LucideIcon } from "lucide-react";
import { PackageSearch } from "lucide-react";
import Button from "./Button";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

const EmptyState = ({
  icon: Icon = PackageSearch,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) => (
  <div className={`flex flex-col items-center justify-center gap-4 py-16 text-center ${className}`}>
    <div className="flex size-14 items-center justify-center rounded-full bg-surface-2 text-muted">
      <Icon className="size-7" />
    </div>
    <div className="space-y-1">
      <p className="font-medium text-ink">{title}</p>
      {description && <p className="text-sm text-muted">{description}</p>}
    </div>
    {action && (
      <Button variant="secondary" size="sm" onClick={action.onClick}>
        {action.label}
      </Button>
    )}
  </div>
);

export default EmptyState;
