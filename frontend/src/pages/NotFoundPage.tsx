import { Link } from "react-router";
import PageShell from "../components/layout/PageShell";
import Button from "../components/ui/Button";

const NotFoundPage = () => {
  return (
    <PageShell>
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 text-center">
        <p className="font-display text-8xl font-black text-line">404</p>
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Page not found</h1>
          <p className="mt-2 text-muted">
            Whatever you were looking for isn't here.
          </p>
        </div>
        <Link to="/">
          <Button variant="primary" size="md">
            Back to homepage
          </Button>
        </Link>
      </div>
    </PageShell>
  );
};

export default NotFoundPage;
