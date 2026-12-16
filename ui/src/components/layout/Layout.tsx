import { Component, Suspense, type ErrorInfo, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorState, LoadingRegion, Skeleton } from "@/components/gov/States";
import { Header } from "./Header";
import { Footer } from "./Footer";

class RouteErrorBoundary extends Component<
  { children: ReactNode; resetKey: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Page crashed:", error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorState
          title="This page hit an error"
          description="Reload to try again. Your wallet and funds are not affected."
          error={this.state.error}
          onRetry={() => window.location.reload()}
        />
      );
    }
    return this.props.children;
  }
}

/** Shown while a page's code chunk loads (first visit to that page only). */
function PageFallback() {
  return (
    <LoadingRegion label="Loading page" className="space-y-4">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-5 w-full max-w-md" />
      <Skeleton className="h-48 w-full" />
    </LoadingRegion>
  );
}

export function Layout() {
  const location = useLocation();
  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only left-4 top-2 z-50 rounded-md bg-gold px-4 py-2 font-semibold text-on-accent focus:not-sr-only focus:fixed"
        >
          Skip to content
        </a>
        <Header />
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          <div className="mx-auto w-full max-w-content px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
            <RouteErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={<PageFallback />}>
                <Outlet />
              </Suspense>
            </RouteErrorBoundary>
          </div>
        </main>
        <Footer />
      </div>
    </TooltipProvider>
  );
}
