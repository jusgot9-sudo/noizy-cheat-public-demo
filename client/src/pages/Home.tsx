import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Ticker } from "@/components/store/Brand";
import { StoreHeader } from "@/components/store/StoreHeader";
import { Hero } from "@/components/store/Hero";
import { Catalog } from "@/components/store/Catalog";
import { Benefits, Contact, Faq, Footer, FreePanels, Maintenance, Reviews } from "@/components/store/Sections";
import { StoreLoading } from "@/components/store/Seasonal";
import { NetworkError } from "@/components/store/NetworkError";
import { StoreAssistant } from "@/components/store/StoreAssistant";
import { AmbientSound } from "@/components/store/AmbientSound";
import { Fireworks, NewYearSound } from "@/components/store/NewYear";
import { resolveActiveSeason, newYearStatus } from "@shared/siteTime";
import { DEFAULT_BRAND, isHexColor, lighten } from "@shared/color";
import { SeasonalOverlay } from "@/components/store/Seasonal";
import { HOME_SECTION_KEYS, storeIsPaused, type StoreSettings } from "@shared/store";
import { readBrowserStorage, removeBrowserStorage, writeBrowserStorage } from "@/lib/safeStorage";

const ADMIN_INTENT_KEY = "noizy-admin-intent";
const CATALOG_RETURN_KEY = "noizy-catalog-return";
const LOADER_SHOWN_KEY = "noizy-loader-shown";
const SPLASH_MS = 6000;

export default function Home() {
  const [, setLocation] = useLocation();
  const [splashVisible, setSplashVisible] = useState(() => readBrowserStorage(LOADER_SHOWN_KEY) !== "1");
  const hasAdminIntent =
    typeof window !== "undefined" && readBrowserStorage(ADMIN_INTENT_KEY) === "1";
  const me = trpc.auth.me.useQuery(undefined, { enabled: hasAdminIntent, retry: false });
  const storeQuery = trpc.store.get.useQuery(undefined, { staleTime: 0, refetchInterval: 10_000, refetchOnWindowFocus: true });

  useEffect(() => {
    if (me.data) {
      removeBrowserStorage(ADMIN_INTENT_KEY);
      setLocation("/admin2010");
    }
  }, [me.data, setLocation]);

  useEffect(() => {
    document.title = "NOIZY CHEAT — Sri Lanka Mobile Panel Store";
  }, []);

  // The logo loader runs for SPLASH_MS from the very first paint, once per browser session.
  // Refreshing the page later never replays it (sessionStorage flag is set immediately).
  useEffect(() => {
    if (!splashVisible) return;
    writeBrowserStorage(LOADER_SHOWN_KEY, "1");
    const timer = window.setTimeout(() => setSplashVisible(false), SPLASH_MS);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If the admin turned the loader off, skip it as soon as settings arrive.
  useEffect(() => {
    if (storeQuery.data && !storeQuery.data.settings.showLoader) setSplashVisible(false);
  }, [storeQuery.data?.settings.showLoader]);

  // Auto-recover from a dropped connection without reloading the page.
  useEffect(() => {
    const retry = () => void storeQuery.refetch();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [storeQuery.refetch]);

  useEffect(() => {
    const saved = readBrowserStorage(CATALOG_RETURN_KEY);
    if (!saved) return;
    removeBrowserStorage(CATALOG_RETURN_KEY);
    try {
      const position = JSON.parse(saved) as { scrollY?: number };
      window.requestAnimationFrame(() => window.scrollTo(0, Math.max(0, Number(position.scrollY) || 0)));
    } catch {
      // Ignore invalid return state and leave the storefront at the top.
    }
  }, []);

  const failed = storeQuery.isError || (!storeQuery.isLoading && !storeQuery.data);

  if (failed && !storeQuery.data) {
    return <NetworkError error={storeQuery.error} retrying={storeQuery.isFetching} onRetry={() => void storeQuery.refetch()} />;
  }

  if (splashVisible || storeQuery.isLoading || !storeQuery.data) {
    const loaded = storeQuery.data?.settings;
    const loadedSeason = loaded ? resolveActiveSeason(loaded) : null;
    const loadedSound = loaded && loadedSeason ? loaded.seasonSounds?.[loadedSeason] : undefined;
    return (
      <StoreLoading
        logoUrl={loaded?.logoUrl}
        storeName={loaded?.storeName}
        message={loaded?.loadingMessage}
        showSnow={loaded?.showSnow ?? true}
        showSanta={true}
        animationSpeed={loaded?.animationSpeed}
        ambientSoundUrl={loadedSound?.ambientUrl || loaded?.ambientSoundUrl}
        durationMs={SPLASH_MS}
      />
    );
  }

  const { settings, products, reviews, faqs } = storeQuery.data;
  const season = resolveActiveSeason(settings);
  const seasonSound = season ? settings.seasonSounds?.[season] : undefined;
  const newYear = newYearStatus(settings);
  // Older installs used red as the default brand; move that legacy default to violet
  // while continuing to respect a colour the store owner intentionally selected.
  const savedBrand = isHexColor(settings.brandColor) ? settings.brandColor.toLowerCase() : DEFAULT_BRAND;
  const brand = savedBrand === "#ff1a1a" || savedBrand === "#ff2b1c" ? DEFAULT_BRAND : savedBrand;
  const soft = lighten(brand, 0.15);
  const brandHex = brand.slice(1);
  const expandedBrandHex = brandHex.length === 3 ? [...brandHex].map(part => `${part}${part}`).join("") : brandHex;
  const brandRgb = [0, 2, 4].map(offset => parseInt(expandedBrandHex.slice(offset, offset + 2), 16)).join(" ");
  // Sets the runtime brand variables (utilities and plain CSS both read them).
  const brandStyle = {
    "--brand": brand,
    "--brand-soft": soft,
    "--brand-rgb": brandRgb,
    "--color-brand": brand,
    "--color-brand-soft": soft,
    "--primary": brand,
    "--ring": brand,
    "--chart-1": brand,
    "--sidebar-primary": brand,
    "--sidebar-ring": brand,
  } as CSSProperties;
  const tickerPosition = settings.tickerPosition ?? "top";
  // The scrolling ribbon can be dropped anywhere from Admin -> Settings -> Ribbon position.
  const ribbon = (
    <Ticker
      storeName={settings.storeName}
      tagline={settings.tagline}
      tickerText={settings.tickerText}
      animationSpeed={settings.animationSpeed}
    />
  );

  if (storeIsPaused(storeQuery.data)) {
    return <Maintenance settings={settings} serverNow={storeQuery.data.serverNow} showProductLinks />;
  }

  return (
    <div className="scanlines relative isolate min-h-screen bg-ink text-foreground" style={brandStyle}>
      <SeasonalOverlay settings={{ ...settings, showSanta: true }} fullPage snowOnly />
      {newYear.active && settings.newYearFireworks ? <Fireworks /> : null}
      {newYear.active && settings.newYearSoundUrl ? <NewYearSound src={settings.newYearSoundUrl} /> : null}
      <div className="relative z-[1]">
      <AmbientSound src={seasonSound?.ambientUrl || settings.ambientSoundUrl} on={seasonSound?.ambientOn ?? true} volumePct={seasonSound?.ambientVolume ?? 100} />
      {settings.showTicker && tickerPosition === "top" ? ribbon : null}

      {newYear.active ? (
        <div className="border-b border-amber-300/30 bg-gradient-to-r from-red-950 via-amber-950 to-red-950 px-4 py-3 text-center font-display text-sm font-semibold text-amber-100 sm:text-base">
          {settings.newYearMessage || "සුභ අලුත් අවුරුද්දක් වේවා!"}
        </div>
      ) : null}
      {newYear.state === "pre" && settings.newYearShowCountdown ? (
        <div className="border-b border-amber-300/30 bg-amber-950/60 px-4 py-2 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-amber-100">
          {newYear.daysLeft === 1 ? "New Year starts tomorrow" : `${newYear.daysLeft} days until New Year`}
        </div>
      ) : null}

      {settings.announcementOn && settings.announcement ? (
        <div className="border-b border-brand/30 bg-brand/10 px-4 py-2.5 text-center text-xs text-brand-soft">
          {settings.announcement}
        </div>
      ) : null}

      {settings.walletComingSoon ? (
        <div className="border-b border-amber-400/20 bg-amber-400/5 px-4 py-1.5 text-center font-mono text-[10px] font-medium text-amber-200">
          Wallet Coming Soon
        </div>
      ) : null}

      <StoreHeader settings={settings} />
      {settings.showTicker && tickerPosition === "belowHeader" ? ribbon : null}

      <main>
        {settings.showTicker && tickerPosition === "belowHero" && !settings.showHero ? ribbon : null}
        {(settings.sectionOrder?.length ? settings.sectionOrder : HOME_SECTION_KEYS).map(key => (
          <Fragment key={key}>
            {homeSection(key, settings, products, reviews, faqs)}
            {key === "hero" && settings.showTicker && tickerPosition === "belowHero" ? ribbon : null}
          </Fragment>
        ))}
      </main>

      {settings.showTicker && tickerPosition === "aboveFooter" ? ribbon : null}
      <Footer settings={settings} />
      {settings.showTicker && tickerPosition === "bottom" ? ribbon : null}

      {settings.showFloatWhatsApp ? <StoreAssistant settings={settings} /> : null}
      </div>
    </div>
  );
}

/** One home page section, rendered only when its own switch is on. Order comes from the admin's section list. */
function homeSection(
  key: string,
  settings: StoreSettings,
  products: StorePayloadProducts,
  reviews: StorePayloadReviews,
  faqs: StorePayloadFaqs,
): ReactNode {
  switch (key) {
    case "hero":
      return settings.showHero ? <Hero settings={{ ...settings, showSanta: true }} liveCount={products.length} /> : null;
    case "catalog":
      return settings.showCatalog ? <Catalog products={products} settings={settings} /> : null;
    case "freePanels":
      return settings.showFreePanels ? <FreePanels settings={settings} /> : null;
    case "benefits":
      return settings.showBenefits ? <Benefits settings={settings} /> : null;
    case "reviews":
      return settings.showReviews ? <Reviews reviews={reviews} settings={settings} /> : null;
    case "faq":
      return settings.showFaq ? <Faq faqs={faqs} settings={settings} /> : null;
    case "contact":
      return settings.showContact ? <Contact settings={settings} /> : null;
    default:
      return null;
  }
}

type StorePayloadProducts = Parameters<typeof Catalog>[0]["products"];
type StorePayloadReviews = Parameters<typeof Reviews>[0]["reviews"];
type StorePayloadFaqs = Parameters<typeof Faq>[0]["faqs"];
