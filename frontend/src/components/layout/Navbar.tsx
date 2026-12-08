import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Plus, Wallet, User } from "lucide-react";
import Logo from "../ui/Logo";
import ThemeToggle from "../ui/ThemeToggle";
import { useAuthStore } from "../../store/useAuthStore";
import { fetchWalletBalance } from "../../api/wallet";
import { formatPrice } from "../../lib/utils";

const Navbar = () => {
  const { authUser } = useAuthStore();
  const [balanceResult, setBalanceResult] = useState<{
    userId: string;
    balance: string | null;
    sourceBalance: string | null;
    unavailable: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (!authUser) return;
    const sourceBalance = authUser.wallet?.balance ?? null;

    fetchWalletBalance()
      .then((wallet) => {
        if (active) setBalanceResult({ userId: authUser.id, balance: wallet.balance, sourceBalance, unavailable: false });
      })
      .catch(() => {
        if (active) setBalanceResult({ userId: authUser.id, balance: null, sourceBalance, unavailable: true });
      });

    return () => {
      active = false;
    };
  }, [authUser]);

  const currentResult = authUser && balanceResult?.userId === authUser.id ? balanceResult : null;
  const hasUpdatedAuthBalance = Boolean(authUser?.wallet?.balance && currentResult && authUser.wallet.balance !== currentResult.sourceBalance);
  const balance = hasUpdatedAuthBalance
    ? authUser?.wallet?.balance ?? null
    : currentResult?.balance ?? authUser?.wallet?.balance ?? null;
  const balanceUnavailable = Boolean(currentResult?.unavailable && !hasUpdatedAuthBalance);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
        {/* left — wordmark */}
        <Logo size="md" />

        <div className="flex-1" />

        {/* right — actions */}
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {authUser ? (
            <>
              {/* create auction */}
              <Link
                to="/auctions/create"
                aria-label="Create auction"
                className="flex items-center justify-center rounded-lg border border-line bg-surface-2 p-2 text-muted transition hover:border-accent hover:text-accent"
              >
                <Plus className="size-4" />
              </Link>

              {/* wallet */}
              <Link
                to="/wallet"
                title={balanceUnavailable ? "Wallet balance unavailable" : undefined}
                aria-label={balanceUnavailable ? "Wallet balance unavailable" : `Wallet ${balance !== null ? formatPrice(balance) : ""}`}
                className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-2 text-sm text-muted transition hover:border-accent hover:text-ink sm:px-3"
              >
                <Wallet className={`size-4 ${balance !== null && !balanceUnavailable ? "text-emerald-700 dark:text-emerald-400" : "text-muted"}`} />
                <span className={`font-semibold ${balance !== null && !balanceUnavailable ? "text-emerald-700 dark:text-emerald-400" : "text-ink"}`}>
                  {balanceUnavailable ? "Unavailable" : balance !== null ? formatPrice(balance) : "Wallet"}
                </span>
              </Link>

              {/* avatar / profile */}
              <Link
                to="/profile"
                aria-label="Your profile"
                className="size-9 overflow-hidden rounded-full border border-line bg-surface-2 transition hover:border-accent"
              >
                {authUser.profilePicture ? (
                  <img
                    src={authUser.profilePicture}
                    alt={authUser.fullName}
                    className="size-full object-cover"
                  />
                ) : (
                  <span className="flex size-full items-center justify-center text-muted">
                    <User className="size-4" />
                  </span>
                )}
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-4 py-2 text-sm font-medium text-muted transition hover:text-ink"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition hover:brightness-110"
              >
                Sign up
              </Link>
            </>
          )}

        </div>
      </div>
    </header>
  );
};

export default Navbar;
