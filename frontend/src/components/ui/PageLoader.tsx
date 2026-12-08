import { Loader2 } from "lucide-react";

const PageLoader = () => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg">
      <div className="flex flex-col items-center gap-4">
        <span className="font-display text-3xl font-black text-ink">
          grabit
        </span>
        <Loader2 className="size-6 animate-spin text-accent" />
      </div>
    </div>
  );
};

export default PageLoader;
