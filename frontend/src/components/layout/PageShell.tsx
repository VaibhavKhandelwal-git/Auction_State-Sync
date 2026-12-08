import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { Compass, Home, Plus, User, Wallet } from "lucide-react";
import Navbar from "./Navbar";
import OfflineBanner from "../ui/OfflineBanner";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";

interface PageShellProps {
  children: ReactNode;
  fullWidth?: boolean;
  footer?: boolean;
}

const Footer = () => (
  <footer className="mt-20 border-t border-line bg-surface/50">
    <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div>
        <p className="font-display text-xl font-bold tracking-tight">grabit</p>
        <p className="mt-1 text-xs text-muted">Good finds. Fair bids. Yours to grab.</p>
      </div>
      <div className="flex items-center justify-end gap-5">
        <Link to="/auctions" className="text-sm text-muted transition-colors hover:text-accent">Explore auctions</Link>
      </div>
    </div>
  </footer>
);

const MobileNav = () => {
  const { pathname } = useLocation();
  const items = [
    { to: "/", label: "Home", icon: Home },
    { to: "/auctions", label: "Explore", icon: Compass },
    { to: "/auctions/create", label: "Create", icon: Plus },
    { to: "/wallet", label: "Wallet", icon: Wallet },
    { to: "/profile", label: "Profile", icon: User },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-bg/95 px-2 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-2 backdrop-blur-md md:hidden" aria-label="Mobile navigation">
      {items.map(({ to, label, icon: Icon }) => {
        const active = pathname === to || (to !== "/" && pathname.startsWith(to));
        return (
          <Link key={to} to={to} aria-label={label} className={`flex flex-col items-center gap-1 py-1 text-[10px] transition-colors ${active ? "text-accent" : "text-muted"}`}>
            <Icon className={`size-5 transition-transform ${active ? "scale-105" : ""}`} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
};

const PageShell = ({ children, fullWidth = false, footer = true }: PageShellProps) => {
  useOnlineStatus();

  return (
    <div className="min-h-screen bg-bg pb-20 md:pb-0">
      <Navbar />
      <OfflineBanner />
      <main className={`${fullWidth ? "" : "mx-auto max-w-7xl px-4 py-8 sm:px-6"} page-transition`}>
        {children}
      </main>
      {footer && <Footer />}
      <MobileNav />
    </div>
  );
};

export default PageShell;
