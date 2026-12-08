import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, CircleDollarSign, CreditCard } from "lucide-react";
import PageShell from "../components/layout/PageShell";
import Pagination from "../components/ui/Pagination";
import { DashboardStatSkeleton } from "../components/ui/Skeleton";
import { fetchWallet } from "../api/wallet";
import type { WalletData } from "../types/api";
import { extractError, formatDate, formatPrice } from "../lib/utils";

const WalletPage = () => {
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchWallet(page)
      .then((data) => {
        if (active) setWallet(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(extractError(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);

  const changePage = (nextPage: number) => {
    setLoading(true);
    setError("");
    setPage(nextPage);
  };

  return (
    <PageShell>
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Your funds</p>
        <h1 className="mt-2 font-display text-4xl font-semibold">Wallet</h1>
        <p className="mt-2 text-sm text-muted">Your available balance and account transaction history.</p>
      </header>

      {error && <div role="alert" className="mb-6 rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">Wallet data could not be loaded: {error}</div>}

      {loading ? <DashboardStatSkeleton /> : wallet && (
        <section className="relative overflow-hidden rounded-xl border border-line bg-surface p-6 sm:p-8">
          <div className="absolute -right-8 -top-8 size-40 rounded-full border border-accent/20" />
          <div className="absolute -right-1 -top-1 size-24 rounded-full border border-accent/20" />
          <div className="relative">
            <div className="flex items-center gap-2 text-sm text-muted"><CircleDollarSign className="size-4 text-accent" /> Available balance</div>
            <p className="mt-4 font-display text-4xl font-semibold tabular-nums text-emerald-700 sm:text-5xl dark:text-emerald-400">{formatPrice(wallet.balance)}</p>
            <p className="mt-3 max-w-xl text-xs leading-5 text-muted">Wallet balances are managed by the existing auction service. Funding and withdrawal options aren’t available in the current backend.</p>
          </div>
        </section>
      )}

      <section className="mt-9">
        <div className="mb-4 flex items-end justify-between">
          <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-muted">Ledger</p><h2 className="mt-1 font-display text-2xl font-semibold">Transactions</h2></div>
          {wallet && <span className="text-xs text-muted">Page {wallet.pagination.currentPage}</span>}
        </div>

        {loading ? (
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            {Array.from({ length: 5 }, (_, index) => <div key={index} className="flex items-center gap-4 border-b border-line p-4 last:border-0"><span className="skeleton-shimmer size-10 rounded-full" /><div className="flex-1 space-y-2"><span className="skeleton-shimmer block h-3 w-1/3 rounded" /><span className="skeleton-shimmer block h-3 w-1/2 rounded" /></div><span className="skeleton-shimmer h-4 w-20 rounded" /></div>)}
          </div>
        ) : wallet?.transactions.length ? (
          <div className="overflow-hidden rounded-xl border border-line bg-surface">
            <ul className="divide-y divide-line">
              {wallet.transactions.map((transaction) => {
                const credit = transaction.type === "CREDIT";
                const Icon = credit ? ArrowDownLeft : ArrowUpRight;
                return (
                  <li key={transaction.id} className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2/50 sm:gap-4">
                    <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${credit ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-accent-soft text-accent"}`}><Icon className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{transaction.description || (credit ? "Wallet credit" : "Wallet debit")}</p>
                      <p className="mt-1 text-xs text-muted">{formatDate(transaction.createdAt)}</p>
                    </div>
                    <p className={`whitespace-nowrap text-sm font-semibold tabular-nums ${credit ? "text-emerald-700 dark:text-emerald-400" : "text-ink"}`}>{credit ? "+" : "−"}{formatPrice(transaction.amount)}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-surface/50 px-5 py-10 text-center">
            <CreditCard className="mx-auto size-6 text-muted" />
            <p className="mt-3 text-sm font-medium">No transactions yet</p>
            <p className="mt-1 text-xs text-muted">Wallet activity from the backend will appear here.</p>
          </div>
        )}
        {wallet && <Pagination pagination={wallet.pagination} onPageChange={changePage} className="mt-6" />}
      </section>
    </PageShell>
  );
};

export default WalletPage;
