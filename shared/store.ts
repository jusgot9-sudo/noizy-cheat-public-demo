import type { WalletPaymentSettings } from "./wallet";
import type { SeoSettings } from "./seo";

/** Sound set for one season. Empty URLs fall back to the bundled defaults. */
export type SeasonSound = {
  ambientUrl: string;
  touchUrl: string;
  ambientOn: boolean;
  touchOn: boolean;
  /** 0–100. Scales the ambient loop (100 = the loudest level the player allows). */
  ambientVolume: number;
};
export type SeasonSounds = Record<ActiveSeason, SeasonSound>;

/** Date-only season override. End date empty = from start date until switched off. */
export type SeasonSchedule = {
  enabled: boolean;
  season: ActiveSeason;
  startDate: string;
  endDate: string;
};

export type FooterLink = { label: string; url: string };

/** Home page sections the admin can reorder. "ticker" stays controlled by its own position setting. */
export const HOME_SECTION_KEYS = ["hero", "catalog", "freePanels", "benefits", "reviews", "faq", "contact"] as const;
export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number];

export type PackageOption = {
  id: string;
  label: string;
  price: number;
  compareAtPrice?: number;
};

export type SeasonMode = "auto" | "winter" | "rain" | "autumn" | "summer" | "spring" | "off";
export const SEASON_MODES: SeasonMode[] = ["auto", "winter", "rain", "autumn", "summer", "spring", "off"];
export type ActiveSeason = Exclude<SeasonMode, "auto" | "off">;

/** Where the scrolling ribbon (ticker) sits on the home page. The admin can drop it anywhere in this list. */
export type TickerPosition = "top" | "belowHeader" | "belowHero" | "aboveFooter" | "bottom";
export const TICKER_POSITIONS: TickerPosition[] = ["top", "belowHeader", "belowHero", "aboveFooter", "bottom"];

/** Pick the season to render. "auto" follows the calendar month (Sri Lanka style: monsoon rain, sunny summer, cool winter). */
export function resolveSeason(mode: SeasonMode | undefined, now = new Date()): ActiveSeason | null {
  const m = mode ?? "auto";
  if (m === "off") return null;
  if (m !== "auto") return m;
  const month = now.getMonth() + 1;
  if (month === 12 || month === 1) return "winter";
  if (month >= 2 && month <= 3) return "summer";
  if (month >= 4 && month <= 5) return "spring";
  if (month >= 6 && month <= 9) return "rain";
  return "autumn";
}

export type ProductAvailability = "online" | "maintenance" | "offline";

export type Benefit = {
  id: string;
  title: string;
  body: string;
  sort: number;
};

export type FreePanel = {
  id: string;
  name: string;
  version: string;
  platform: "android" | "ios" | "both";
  description: string;
  size: string;
  imageUrl: string;
  downloadUrl: string;
  hidden: boolean;
  sort: number;
};

export type StoreSettings = {
  storeName: string;
  tagline: string;
  heroKicker: string;
  heroTitle: string;
  heroAccent: string;
  heroBody: string;
  announcement: string;
  announcementOn: boolean;
  walletComingSoon: boolean;
  showTicker: boolean;
  showHero: boolean;
  showHeroStats: boolean;
  showCatalog: boolean;
  showFreePanels: boolean;
  freePanelsKicker: string;
  freePanelsTitle: string;
  freePanelsBody: string;
  freePanels: FreePanel[];
  showBenefits: boolean;
  showReviews: boolean;
  showFaq: boolean;
  showContact: boolean;
  showFloatWhatsApp: boolean;
  showSnow: boolean;
  showSanta: boolean;
  /** Snowman + penguin running along with Santa. */
  showSantaFriends: boolean;
  /** Optional transparent PNG/WebP of a real Santa (replaces the drawn one). Empty = built-in drawing. */
  santaImageUrl: string;
  /** The big "Merry Christmas…" headline in the hero. */
  showSeasonalMessage: boolean;
  tickerPosition: TickerPosition;
  seasonMode: SeasonMode;
  showGlitch: boolean;
  assistantNotes: string;
  showLoader: boolean;
  animationSpeed: number;
  seasonalMessage: string;
  reviewVideoUrl: string;
  tickerText: string;
  catalogKicker: string;
  catalogTitle: string;
  catalogBody: string;
  benefitsKicker: string;
  benefitsTitle: string;
  benefitsBody: string;
  reviewsKicker: string;
  reviewsTitle: string;
  faqKicker: string;
  faqTitle: string;
  faqBody: string;
  contactKicker: string;
  contactTitle: string;
  contactBody: string;
  loadingMessage: string;
  whatsapp: string;
  telegram: string;
  footerNote: string;
  supportNote: string;
  maintenance: boolean;
  maintenanceUntil: string;
  maintenanceMessage: string;
  newYearModeEnabled: boolean;
  newYearStartsAt: string;
  newYearEndsAt: string;
  newYearMessage: string;
  /** Search-engine settings. Edited only through the admin SEO tab (admin.seo.*). */
  seo: SeoSettings;
  seasonSounds: SeasonSounds;
  seasonSchedule: SeasonSchedule;
  /** Date-only New Year window (YYYY-MM-DD, Sri Lanka time). */
  newYearStartDate: string;
  newYearEndDate: string;
  /** Show the countdown this many days before the start date. 0 = no pre-announcement. */
  newYearPreDays: number;
  newYearShowCountdown: boolean;
  newYearFireworks: boolean;
  newYearSoundUrl: string;
  /** Brand colour (6-digit hex). */
  brandColor: string;
  footerLinks: FooterLink[];
  sectionOrder: HomeSectionKey[];
  /** Wallet is OFF until the owner enables it. No customer money features exist yet. */
  walletEnabled: boolean;
  /** Where customers send top-up payments. Never sent to the public storefront (see getStorefront). */
  walletPayments: WalletPaymentSettings;
  touchSoundEnabled: boolean;
  clickSoundUrl: string;
  ambientSoundUrl: string;
  logoUrl: string;
  benefits: Benefit[];
};

export type ProductRecord = {
  id: string;
  slug: string;
  name: string;
  tag: string;
  description: string;
  compatibility: string;
  detail: string;
  reviewVideoUrl?: string;
  imageUrl: string;
  gallery: string[];
  packages: PackageOption[];
  featured: boolean;
  hidden: boolean;
  inStock: boolean;
  availability?: ProductAvailability;
  sort: number;
};

export type ReviewRecord = {
  id: string;
  author: string;
  productName: string;
  body: string;
  stars: number;
  hidden: boolean;
  sort: number;
};

export type FaqRecord = {
  id: string;
  question: string;
  answer: string;
  hidden: boolean;
  sort: number;
};

export type OrderStatus = "new" | "contacted" | "done";

export type OrderRecord = {
  id: string;
  productId: string;
  productName: string;
  packageLabel: string;
  price: number;
  status: OrderStatus;
  createdAt: string;
};

export type AdminRole = "owner" | "developer" | "admin" | "staff";

/** Owner and developer have full access, including admin accounts. */
export function hasFullAccess(role: AdminRole | null | undefined): boolean {
  return role === "owner" || role === "developer";
}
/** Only these roles may see the customer list and issue account-recovery credentials. Staff never can. */
export function canRecoverAccounts(role: AdminRole | null | undefined): boolean {
  return role === "owner" || role === "developer" || role === "admin";
}

export type AdminAccount = {
  id: number;
  email: string;
  name: string | null;
  role: AdminRole;
  active: boolean;
  protected: boolean;
  createdAt: string;
};

export type StorePayload = {
  /** Server-computed. The browser clock is never the authority for maintenance. */
  paused?: boolean;
  /** Server time (ms) when this payload was built, used to correct client clock drift. */
  serverNow?: number;
  settings: StoreSettings;
  products: ProductRecord[];
  reviews: ReviewRecord[];
  faqs: FaqRecord[];
};

export function isStorePaused(
  settings: Pick<StoreSettings, "maintenance" | "maintenanceUntil">,
  now = Date.now(),
) {
  if (!settings.maintenance) return false;
  if (!settings.maintenanceUntil) return true;
  const until = Date.parse(settings.maintenanceUntil);
  return !Number.isFinite(until) || until > now;
}

/** Prefer the server's verdict; fall back to a local calculation only for old payloads. */
export function storeIsPaused(payload: Pick<StorePayload, "paused" | "settings">): boolean {
  return typeof payload.paused === "boolean" ? payload.paused : isStorePaused(payload.settings);
}

export const MAX_MAINTENANCE_MINUTES = 60 * 24 * 30;

export function productAvailability(product: Pick<ProductRecord, "inStock" | "availability">): ProductAvailability {
  return product.availability ?? (product.inStock ? "online" : "offline");
}

export function isNewYearModeActive(
  settings: Pick<StoreSettings, "newYearModeEnabled" | "newYearStartsAt" | "newYearEndsAt">,
  now = Date.now(),
) {
  if (!settings.newYearModeEnabled) return false;
  const start = settings.newYearStartsAt ? Date.parse(settings.newYearStartsAt) : Number.NEGATIVE_INFINITY;
  const end = settings.newYearEndsAt ? Date.parse(settings.newYearEndsAt) : Number.POSITIVE_INFINITY;
  const startValid = Number.isFinite(start) || start === Number.NEGATIVE_INFINITY;
  const endValid = Number.isFinite(end) || end === Number.POSITIVE_INFINITY;
  return startValid && endValid && now >= start && now < end;
}

export type ProductInput = Omit<ProductRecord, "id"> & { id?: string };

export type ReviewInput = Omit<ReviewRecord, "id"> & { id?: string };

export type FaqInput = Omit<FaqRecord, "id"> & { id?: string };

export type OrderInput = {
  productId: string;
  packageId: string;
};

/** Percentage saved when a package has a higher "compare at" price. */
export function discountPercent(pkg: Pick<PackageOption, "price" | "compareAtPrice">): number {
  if (pkg.compareAtPrice == null || pkg.compareAtPrice <= pkg.price || pkg.compareAtPrice <= 0) return 0;
  return Math.round(((pkg.compareAtPrice - pkg.price) / pkg.compareAtPrice) * 100);
}
