import { useState, useEffect } from "react";

export const useCountdown = (targetDate: string) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  return Math.max(0, Math.floor((new Date(targetDate).getTime() - now) / 1000));
};
