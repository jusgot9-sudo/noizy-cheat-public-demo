import { resolveActiveSeason } from "@shared/siteTime";
import { lazy, Suspense, useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import IpVerifyScreen from "./components/IpVerifyScreen";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import ProductPage from "./pages/ProductPage";
import { playTouchSfx, setTouchSoundEnabled, setTouchSoundUrl } from "@/lib/touchSfx";
import { trpc } from "@/lib/trpc";
import { storeIsPaused } from "@shared/store";
import { Maintenance } from "@/components/store/Sections";

const Admin = lazy(() => import("./pages/Admin"));
const Account = lazy(() => import("./pages/Account"));

function AdminFallback() {
  return (
    <div className="grid min-h-screen place-items-center bg-ink">
      <div className="text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-line border-t-brand" />
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-fg-muted">Opening admin control…</p>
      </div>
    </div>
  );
}

function Router() {
  const store = trpc.store.get.useQuery(undefined, { staleTime: 60_000, refetchInterval: 15_000 });
  const settings = store.data?.settings;
  const activeSeason = settings ? resolveActiveSeason(settings) : null;
  const seasonSound = settings && activeSeason ? settings.seasonSounds?.[activeSeason] : undefined;
  useEffect(() => {
    setTouchSoundEnabled((settings?.touchSoundEnabled ?? true) && (seasonSound?.touchOn ?? true));
  }, [settings?.touchSoundEnabled, seasonSound?.touchOn]);
  useEffect(() => {
    // The season's own tap sound wins; empty falls back to the store-wide tap sound.
    setTouchSoundUrl(seasonSound?.touchUrl || settings?.clickSoundUrl || "");
  }, [seasonSound?.touchUrl, settings?.clickSoundUrl]);
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/product/:slug"} component={ProductPage} />
      <Route path={"/account"}>
        {store.data && storeIsPaused(store.data) ? (
          <Maintenance settings={store.data.settings} serverNow={store.data.serverNow} />
        ) : (
          <Suspense fallback={<AdminFallback />}><Account /></Suspense>
        )}
      </Route>
      <Route path={"/admin2010"}>
        <Suspense fallback={<AdminFallback />}>
          <Admin />
        </Suspense>
      </Route>
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("button, a[href], select, [role='button']")) playTouchSfx();
    };
    document.addEventListener("pointerdown", handlePointerDown, { passive: true });
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster
            position="top-center"
            theme="dark"
            toastOptions={{
              style: {
                background: "#150c2c",
                border: "1px solid #4c2f83",
                color: "#f3eeff",
              },
            }}
          />
          <Router />
          <IpVerifyScreen />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
