import { Component, lazy, Suspense, useEffect, type ErrorInfo, type ReactElement, type ReactNode } from "react";
import { Routes, Route, Navigate, useLocation, Link } from "react-router";
import { Toaster } from "react-hot-toast";
import { useAuthStore } from "./store/useAuthStore";
import { useThemeStore } from "./store/useThemeStore";
import PageLoader from "./components/ui/PageLoader";

const loadLoginPage = () => import("./pages/LoginPage");
const loadSignupPage = () => import("./pages/SignupPage");
const loadHomePage = () => import("./pages/HomePage");
const loadNotFoundPage = () => import("./pages/NotFoundPage");
const loadAuctionsPage = () => import("./pages/AuctionsPage");
const loadAuctionDetailPage = () => import("./pages/AuctionDetailPage");
const loadCreateAuctionPage = () => import("./pages/CreateAuctionPage");
const loadDashboardPage = () => import("./pages/DashboardPage");
const loadProfilePage = () => import("./pages/ProfilePage");
const loadWalletPage = () => import("./pages/WalletPage");
const loadSellerPage = () => import("./pages/SellerPage");

const LoginPage = lazy(loadLoginPage);
const SignupPage = lazy(loadSignupPage);
const HomePage = lazy(loadHomePage);
const NotFoundPage = lazy(loadNotFoundPage);
const AuctionsPage = lazy(loadAuctionsPage);
const AuctionDetailPage = lazy(loadAuctionDetailPage);
const CreateAuctionPage = lazy(loadCreateAuctionPage);
const DashboardPage = lazy(loadDashboardPage);
const ProfilePage = lazy(loadProfilePage);
const WalletPage = lazy(loadWalletPage);
const SellerPage = lazy(loadSellerPage);

const routeLoaders = [
  loadLoginPage,
  loadSignupPage,
  loadHomePage,
  loadNotFoundPage,
  loadAuctionsPage,
  loadAuctionDetailPage,
  loadCreateAuctionPage,
  loadDashboardPage,
  loadProfilePage,
  loadWalletPage,
  loadSellerPage,
];

class RouteLoadErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Route failed to load", error, errorInfo);
  }

  render() {
    if (this.state.error) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-bg px-5 text-ink">
          <section className="max-w-lg rounded-xl border border-line bg-surface p-7 text-center">
            <h1 className="font-display text-2xl font-semibold">This page is unavailable</h1>
            <p className="mt-3 text-sm text-muted">
              The page could not be loaded. Reconnect to the internet and try again. Previously loaded
              pages may still work offline; auction listings and other remote data may need a connection.
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                disabled={!navigator.onLine}
                onClick={() => window.location.reload()}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                {navigator.onLine ? "Reload page" : "Reconnect to retry"}
              </button>
              <Link to="/" className="rounded-lg border border-line px-4 py-2 text-sm font-medium">
                Go home
              </Link>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}

const routePage = (element: ReactElement) => (
  <RouteLoadErrorBoundary>
    <Suspense fallback={<PageLoader />}>{element}</Suspense>
  </RouteLoadErrorBoundary>
);

function RequireAuth({ children }: { children: ReactElement }) {
  const { authUser, isCheckingAuth } = useAuthStore();
  const location = useLocation();

  if (isCheckingAuth) return <PageLoader />;
  if (!authUser) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function App() {
  const { checkAuth, isCheckingAuth, authUser } = useAuthStore();

  useThemeStore();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    let preloadInProgress = false;
    const preload = () => {
      if (!navigator.onLine || preloadInProgress) return;
      preloadInProgress = true;
      void Promise.allSettled(routeLoaders.map((loadRoute) => loadRoute()))
        .finally(() => {
          preloadInProgress = false;
        });
    };

    preload();
    window.addEventListener("online", preload);
    return () => {
      window.removeEventListener("online", preload);
    };
  }, []);

  if (isCheckingAuth) return <PageLoader />;

  return (
    <>
      <Routes>
        <Route path="/login" element={routePage(!authUser ? <LoginPage /> : <Navigate to="/" replace />)} />
        <Route path="/signup" element={routePage(!authUser ? <SignupPage /> : <Navigate to="/" replace />)} />
        <Route path="/" element={routePage(<HomePage />)} />
        <Route path="/auctions" element={routePage(<AuctionsPage />)} />
        <Route path="/auctions/:id" element={routePage(<AuctionDetailPage />)} />
        <Route path="/seller/:username" element={routePage(<SellerPage />)} />
        <Route path="/auctions/create" element={routePage(<RequireAuth><CreateAuctionPage /></RequireAuth>)} />
        <Route path="/dashboard" element={routePage(<RequireAuth><DashboardPage /></RequireAuth>)} />
        <Route path="/profile" element={routePage(<RequireAuth><ProfilePage /></RequireAuth>)} />
        <Route path="/wallet" element={routePage(<RequireAuth><WalletPage /></RequireAuth>)} />
        <Route path="*" element={routePage(<NotFoundPage />)} />
      </Routes>

      <Toaster
        position="bottom-right"
        toastOptions={{
          className: "!bg-surface !text-ink !border !border-line !rounded-xl !text-sm",
        }}
      />
    </>
  );
}

export default App;
