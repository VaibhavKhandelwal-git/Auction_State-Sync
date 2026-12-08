import { useState, useEffect } from "react";
import { formatCountdown } from "../../lib/utils";
import type { AuctionStatus } from "../../types/api";

interface CountdownProps {
  endTime: string;
  startTime?: string;
  status: AuctionStatus;
  className?: string;
  compact?: boolean;
}

const Countdown = ({ endTime, startTime, status, className = "", compact = false }: CountdownProps) => {
  const targetTime = status === "UPCOMING" && startTime ? startTime : endTime;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const secs = Math.max(0, Math.floor((new Date(targetTime).getTime() - now) / 1000));

  if (status === "ENDED" || status === "CANCELLED") {
    return (
      <span className={`text-muted ${compact ? "text-xs" : "text-sm"} ${className}`}>
        {status === "ENDED" ? "Ended" : "Cancelled"}
      </span>
    );
  }

  const isUrgent = status === "ACTIVE" && secs < 300; // < 5 min
  const label = status === "UPCOMING" ? "Starts in" : "Ends in";

  return (
    <span
      className={`inline-flex items-center gap-1 font-medium tabular-nums ${
        isUrgent ? "text-negative" : "text-ink"
      } ${compact ? "text-xs" : "text-sm"} ${className}`}
    >
      {!compact && <span className="text-muted font-normal">{label}</span>}
      {formatCountdown(secs)}
    </span>
  );
};

export default Countdown;
