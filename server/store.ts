import { DEFAULT_WALLET_PAYMENTS, normalizeWalletPayments } from "../shared/wallet";
import { and, asc, count, desc, eq } from "drizzle-orm";
import { randomBytes } from "crypto";
import { getDb } from "./db";
import {
  admins,
  faqs,
  orders,
  products,
  reviews,
  storeSettings,
  type AdminRow,
  type FaqRow,
  type OrderRow,
  type ProductRow,
  type ReviewRow,
} from "../drizzle/schema";
import type {
  AdminAccount,
  AdminRole,
  FaqInput,
  FaqRecord,
  OrderRecord,
  OrderStatus,
  ProductInput,
  ProductRecord,
  ReviewInput,
  ReviewRecord,
  StorePayload,
  StoreSettings,
} from "../shared/store";
import { isStorePaused, productAvailability } from "../shared/store";
import { DEFAULT_SEO, normalizeSeo } from "../shared/seo";
import { DEFAULT_BRAND } from "../shared/color";
import { HOME_SECTION_KEYS, type SeasonSounds } from "../shared/store";

export const DEFAULT_SEASON_SOUNDS: SeasonSounds = {
  winter: { ambientUrl: "", touchUrl: "", ambientOn: true, touchOn: true, ambientVolume: 100 },
  rain: { ambientUrl: "", touchUrl: "", ambientOn: true, touchOn: true, ambientVolume: 100 },
  autumn: { ambientUrl: "", touchUrl: "", ambientOn: true, touchOn: true, ambientVolume: 100 },
  summer: { ambientUrl: "", touchUrl: "", ambientOn: true, touchOn: true, ambientVolume: 100 },
  spring: { ambientUrl: "", touchUrl: "", ambientOn: true, touchOn: true, ambientVolume: 100 },
};

const IMG = {
  // Use the brand/product images bundled in client/public/assets so a fresh
  // Manus project does not depend on storage objects from a different project.
  logo: "/assets/noizy-logo.jpg",
  xreg: "/assets/products/x-reg.jpg",
  vyrtx: "/assets/products/drip-wire.jpg",
  phantom: "/assets/products/phantom.jpg",
  drip: "/assets/products/drip-wire.jpg",
  razzx: "/assets/products/razzx-mod.jpg",
  aimhacm: "/assets/products/aimhacm.jpg",
  migul: "/assets/products/aimhacm.jpg",
  fluorite: "/assets/products/fluorite-magic.jpg",
  legend: "/assets/products/legend-wire.jpg",
  likes: "/assets/products/fluorite-magic.jpg",
  guild: "/assets/products/legend-wire.jpg",
  esign: "/assets/products/esign-gbox.jpg",
  airlift: "/assets/products/esign-gbox.jpg",
};

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: "NOIZY CHEAT",
  tagline: "Mobile panels, clear prices, friendly support",
  heroKicker: "SRI LANKA · MOBILE PANEL STORE",
  heroTitle: "NOIZY CHEAT",
  heroAccent: "CHOOSE A PANEL · PICK A PLAN · MESSAGE US",
  heroBody:
    "Browse available panels for iOS and Android, compare plan durations and prices in Sri Lankan rupees, then message our team on WhatsApp. We’ll help you with the next steps.",
  announcement: "",
  announcementOn: false,
  walletComingSoon: false,
  showTicker: true,
  showHero: true,
  showHeroStats: true,
  showCatalog: true,
  showFreePanels: true,
  freePanelsKicker: "> Free downloads",
  freePanelsTitle: "Free panels",
  freePanelsBody: "Explore the free options below. Open a panel to see its details and download instructions.",
  freePanels: [],
  showBenefits: true,
  showReviews: true,
  showFaq: true,
  showContact: true,
  showFloatWhatsApp: true,
  showSnow: true,
  showSanta: true,
  showSantaFriends: true,
  santaImageUrl: "",
  showSeasonalMessage: true,
  tickerPosition: "top",
  seasonMode: "auto",
  showGlitch: true,
  assistantNotes: "",
  showLoader: true,
  animationSpeed: 0.65,
  seasonalMessage: "Merry Christmas from NOIZY CHEAT",
  reviewVideoUrl: "",
  tickerText: "CLEAR LKR PRICING // WHATSAPP ORDERS",
  catalogKicker: "> Live catalog",
  catalogTitle: "Choose your panel",
  catalogBody: "Compare the available plans and their prices in Sri Lankan rupees. Select a panel to review compatibility and send an order enquiry on WhatsApp.",
  benefitsKicker: "> Why NOIZY",
  benefitsTitle: "Built for Sri Lankan gamers",
  benefitsBody: "See the listed availability and the full price before you enquire. Our support team can help with plan and device questions.",
  reviewsKicker: "> Buyer feedback",
  reviewsTitle: "What buyers say",
  faqKicker: "> FAQ",
  faqTitle: "Questions, answered",
  faqBody: "Need help choosing a device or plan? Message our team and tell us what you need. We can reply in Sinhala, Tamil or English.",
  contactKicker: "> Contact",
  contactTitle: "Need a hand?",
  contactBody: "Ask us about device compatibility, plan duration or current availability. We’ll answer your questions before you decide.",
  loadingMessage: "Loading the store…",
  whatsapp: "94767327969",
  telegram: "bhnoizy5",
  footerNote: "NOIZY CHEAT — Sri Lanka trusted mobile panel seller",
  supportNote:
    "Choose a plan to prepare your WhatsApp enquiry. Our team will confirm availability and explain the next steps before you pay.",
  maintenance: false,
  maintenanceUntil: "",
  maintenanceMessage: "We’re making a few updates. Please check back soon, or contact support if you need help.",
  newYearModeEnabled: false,
  newYearStartsAt: "",
  newYearEndsAt: "",
  newYearMessage: "සුභ අලුත් අවුරුද්දක් වේවා!",
  seo: DEFAULT_SEO,
  seasonSounds: DEFAULT_SEASON_SOUNDS,
  seasonSchedule: { enabled: false, season: "winter", startDate: "", endDate: "" },
  newYearStartDate: "",
  newYearEndDate: "",
  newYearPreDays: 0,
  newYearShowCountdown: true,
  newYearFireworks: true,
  newYearSoundUrl: "",
  brandColor: DEFAULT_BRAND,
  footerLinks: [],
  sectionOrder: [...HOME_SECTION_KEYS],
  walletEnabled: false,
  walletPayments: DEFAULT_WALLET_PAYMENTS,
  touchSoundEnabled: true,
  clickSoundUrl: "",
  ambientSoundUrl: "",
  logoUrl: IMG.logo,
  benefits: [
    {
      id: "benefit-instant",
      title: "Instant WhatsApp delivery",
      body: "Tap buy, send the prefilled message, and our team replies with your panel details — usually within minutes.",
      sort: 1,
    },
    {
      id: "benefit-pricing",
      title: "Clear LKR pricing",
      body: "Every duration has a fixed price in Sri Lankan rupees. No hidden fees and no dollar conversions at checkout.",
      sort: 2,
    },
    {
      id: "benefit-tested",
      title: "Tested before every drop",
      body: "Panels are checked on real devices before they go live. If something is down, it shows unavailable — never sold broken.",
      sort: 3,
    },
  ],
};

const seedProducts: ProductRecord[] = [
  {
    id: "product-x-reg",
    slug: "x-reg",
    name: "X reg",
    tag: "VPN PANEL",
    description: "Stealth-focused VPN panel for iOS and Android with anti-detection tuning.",
    compatibility: "iOS • Android",
    detail:
      "Pick a duration, send the WhatsApp order, and support sends your panel key with setup steps. X reg works best on the latest iOS and Android builds.",
    imageUrl: IMG.xreg,
    gallery: [],
    packages: [
      { id: "x-reg-pkg-1", label: "1h", price: 140 },
      { id: "x-reg-pkg-2", label: "3h", price: 350 },
      { id: "x-reg-pkg-3", label: "6h", price: 490 },
      { id: "x-reg-pkg-4", label: "12h", price: 670 },
      { id: "x-reg-pkg-5", label: "1d", price: 890 },
      { id: "x-reg-pkg-6", label: "7d", price: 1900 },
      { id: "x-reg-pkg-7", label: "30d", price: 3300 },
    ],
    featured: true,
    hidden: false,
    inStock: true,
    sort: 1,
  },
  {
    id: "product-vyrtx-wire",
    slug: "vyrtx-wire",
    name: "Vyrtx Wire",
    tag: "VPN PANEL",
    description: "Low-latency wire panel with a clean menu and quick key delivery.",
    compatibility: "iOS • Android",
    detail:
      "A reliable everyday wire panel. Message support with your duration and they will confirm today's availability before payment.",
    imageUrl: IMG.vyrtx,
    gallery: [],
    packages: [
      { id: "vyrtx-wire-pkg-1", label: "1h", price: 140 },
      { id: "vyrtx-wire-pkg-2", label: "3h", price: 350 },
      { id: "vyrtx-wire-pkg-3", label: "6h", price: 490 },
      { id: "vyrtx-wire-pkg-4", label: "12h", price: 670 },
      { id: "vyrtx-wire-pkg-5", label: "1d", price: 890 },
      { id: "vyrtx-wire-pkg-6", label: "7d", price: 1900 },
      { id: "vyrtx-wire-pkg-7", label: "30d", price: 3300 },
    ],
    featured: true,
    hidden: false,
    inStock: true,
    sort: 2,
  },
  {
    id: "product-phantom",
    slug: "phantom",
    name: "Phantom",
    tag: "VPN PANEL",
    description: "Balanced performance panel with stable aim and ESP modules for long sessions.",
    compatibility: "iOS • Android",
    detail:
      "Phantom is tuned for stability over long sessions. Choose your duration and order on WhatsApp; support will send the loader and key.",
    imageUrl: IMG.phantom,
    gallery: [],
    packages: [
      { id: "phantom-pkg-1", label: "1h", price: 140 },
      { id: "phantom-pkg-2", label: "3h", price: 350 },
      { id: "phantom-pkg-3", label: "6h", price: 490 },
      { id: "phantom-pkg-4", label: "12h", price: 670 },
      { id: "phantom-pkg-5", label: "1d", price: 890 },
      { id: "phantom-pkg-6", label: "7d", price: 1900 },
      { id: "phantom-pkg-7", label: "30d", price: 3300 },
    ],
    featured: true,
    hidden: false,
    inStock: true,
    sort: 3,
  },
  {
    id: "product-drip-wire",
    slug: "drip-wire",
    name: "Drip Wire",
    tag: "VPN PANEL",
    description: "Budget-friendly wire panel with short-duration keys for testing.",
    compatibility: "iOS • Android",
    detail:
      "Start with a 3h key if you want to test before buying longer. Drip Wire is a solid low-cost option with the same WhatsApp support.",
    imageUrl: IMG.drip,
    gallery: [],
    packages: [
      { id: "drip-wire-pkg-1", label: "3h", price: 250 },
      { id: "drip-wire-pkg-2", label: "6h", price: 450 },
      { id: "drip-wire-pkg-3", label: "12h", price: 500 },
      { id: "drip-wire-pkg-4", label: "1d", price: 600 },
      { id: "drip-wire-pkg-5", label: "7d", price: 1400 },
      { id: "drip-wire-pkg-6", label: "30d", price: 2300 },
    ],
    featured: true,
    hidden: false,
    inStock: true,
    sort: 4,
  },
  {
    id: "product-razzx-mod",
    slug: "razzx-mod",
    name: "Razzx Mod",
    tag: "VPN PANEL",
    description: "All-round mod menu with a simple key system and flexible durations.",
    compatibility: "iOS • Android",
    detail:
      "Razzx Mod uses short keys from 1 hour up to 10 days. Message us with your device model and we will confirm the right build.",
    imageUrl: IMG.razzx,
    gallery: [],
    packages: [
      { id: "razzx-mod-pkg-1", label: "1h", price: 100 },
      { id: "razzx-mod-pkg-2", label: "3h", price: 150 },
      { id: "razzx-mod-pkg-3", label: "6h", price: 200 },
      { id: "razzx-mod-pkg-4", label: "12h", price: 400 },
      { id: "razzx-mod-pkg-5", label: "1D key", price: 700 },
      { id: "razzx-mod-pkg-6", label: "3D key", price: 990 },
      { id: "razzx-mod-pkg-7", label: "7D key", price: 1500 },
      { id: "razzx-mod-pkg-8", label: "10D key", price: 2300 },
    ],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 5,
  },
  {
    id: "product-aimhacm",
    slug: "aimhacm",
    name: "Aimhacm",
    tag: "VPN PANEL",
    description: "Aim and ESP focused panel for players who want a light, fast menu.",
    compatibility: "iOS • Android",
    detail:
      "Aimhacm keeps the menu light so the game stays smooth. Ask support for the recommended settings after your first install.",
    imageUrl: IMG.aimhacm,
    gallery: [],
    packages: [
      { id: "aimhacm-pkg-1", label: "1h", price: 100 },
      { id: "aimhacm-pkg-2", label: "3h", price: 150 },
      { id: "aimhacm-pkg-3", label: "6h", price: 200 },
      { id: "aimhacm-pkg-4", label: "12h", price: 400 },
      { id: "aimhacm-pkg-5", label: "1D key", price: 700 },
      { id: "aimhacm-pkg-6", label: "3D key", price: 990 },
      { id: "aimhacm-pkg-7", label: "7D key", price: 1500 },
      { id: "aimhacm-pkg-8", label: "10D key", price: 2300 },
    ],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 6,
  },
  {
    id: "product-migul-pro",
    slug: "migul-pro",
    name: "Migul Pro",
    tag: "MENU IPA",
    description: "Premium iOS menu IPA with a polished overlay and daily to monthly keys.",
    compatibility: "iOS",
    detail:
      "Migul Pro is installed as an IPA. Support walks you through signing and installation after purchase.",
    imageUrl: IMG.migul,
    gallery: [],
    packages: [
      { id: "migul-pro-pkg-1", label: "1D", price: 850 },
      { id: "migul-pro-pkg-2", label: "7D", price: 2000 },
      { id: "migul-pro-pkg-3", label: "30D", price: 3800 },
    ],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 7,
  },
  {
    id: "product-fluorite-magic",
    slug: "fluorite-magic",
    name: "Fluorite Magic",
    tag: "MENU IPA",
    description: "High-end iOS menu with a deep feature set and stable updates.",
    compatibility: "iOS",
    detail:
      "A premium iOS menu for players who want the full feature set. Message us before ordering if you are on the newest iOS version.",
    imageUrl: IMG.fluorite,
    gallery: [],
    packages: [
      { id: "fluorite-magic-pkg-1", label: "1D", price: 1600 },
      { id: "fluorite-magic-pkg-2", label: "7D", price: 3300 },
      { id: "fluorite-magic-pkg-3", label: "30D", price: 6550 },
    ],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 8,
  },
  {
    id: "product-legend-wire",
    slug: "legend-wire",
    name: "Legend Wire",
    tag: "VPN PANEL",
    description: "Long-running wire panel with generous durations and consistent stock.",
    compatibility: "iOS • Android",
    detail:
      "Legend Wire offers 1 hour through 30 days, including a 15-day option. Support confirms the current build before payment.",
    imageUrl: IMG.legend,
    gallery: [],
    packages: [
      { id: "legend-wire-pkg-1", label: "1H", price: 150 },
      { id: "legend-wire-pkg-2", label: "3H", price: 190 },
      { id: "legend-wire-pkg-3", label: "6H", price: 220 },
      { id: "legend-wire-pkg-4", label: "12H", price: 330 },
      { id: "legend-wire-pkg-5", label: "1D", price: 470 },
      { id: "legend-wire-pkg-6", label: "3D", price: 850 },
      { id: "legend-wire-pkg-7", label: "7D", price: 1350 },
      { id: "legend-wire-pkg-8", label: "15D", price: 2350 },
      { id: "legend-wire-pkg-9", label: "30D", price: 3000 },
    ],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 9,
  },
  {
    id: "product-profile-like-packages",
    slug: "profile-like-packages",
    name: "Profile Like Packages",
    tag: "SOCIAL SERVICE",
    description: "Boost your profile with fast-delivered likes. Choose a pack, then send your profile link.",
    compatibility: "Social",
    detail:
      "After ordering, send your profile link on WhatsApp. Likes are delivered in batches; larger packs can take a little longer.",
    imageUrl: IMG.likes,
    gallery: [],
    packages: [
      { id: "profile-like-packages-pkg-1", label: "200 LIKE", price: 200 },
      { id: "profile-like-packages-pkg-2", label: "1400 LIKE", price: 850 },
      { id: "profile-like-packages-pkg-3", label: "2800 LIKE", price: 1600 },
      { id: "profile-like-packages-pkg-4", label: "6000 LIKE", price: 2500 },
      { id: "profile-like-packages-pkg-5", label: "12000 LIKE", price: 3500 },
    ],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 10,
  },
  {
    id: "product-guild-glory-bots",
    slug: "guild-glory-bots",
    name: "Guild Glory Bots",
    tag: "SOCIAL SERVICE",
    description: "Guild glory bot packages for team events. Pick a bot count and message us for scheduling.",
    compatibility: "Gaming",
    detail:
      "Bots are scheduled after payment confirmation. Share your guild details and preferred time on WhatsApp.",
    imageUrl: IMG.guild,
    gallery: [],
    packages: [
      { id: "guild-glory-bots-pkg-1", label: "4 bots", price: 700 },
      { id: "guild-glory-bots-pkg-2", label: "8 bots", price: 1400 },
      { id: "guild-glory-bots-pkg-3", label: "12 bots", price: 1700 },
      { id: "guild-glory-bots-pkg-4", label: "16 bots", price: 2300 },
    ],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 11,
  },
  {
    id: "product-esign-gbox",
    slug: "esign-gbox",
    name: "Esign / Gbox",
    tag: "G BOX / ESIGN",
    description: "Signing and sideloading service for iOS with one-year coverage and guided setup.",
    compatibility: "iOS",
    detail:
      "One-year Esign / Gbox coverage. Support helps you install the signing profile and answers setup questions on WhatsApp.",
    imageUrl: IMG.esign,
    gallery: [],
    packages: [{ id: "esign-gbox-pkg-1", label: "1 Year", price: 1700 }],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 12,
  },
  {
    id: "product-airlift-external",
    slug: "airlift-external",
    name: "AirLift External",
    tag: "EXTERNAL IPA",
    description: "External iOS panel with ESP and aim tools, no jailbreak needed.",
    compatibility: "iOS",
    detail:
      "AirLift is an external IPA for iOS. Support sends the install link and setup steps after your order is confirmed.",
    imageUrl: IMG.airlift,
    gallery: [],
    packages: [
      { id: "airlift-external-pkg-1", label: "1H", price: 190 },
      { id: "airlift-external-pkg-2", label: "6H", price: 300 },
      { id: "airlift-external-pkg-3", label: "12H", price: 550 },
      { id: "airlift-external-pkg-4", label: "1D", price: 700 },
      { id: "airlift-external-pkg-5", label: "7D", price: 1500 },
      { id: "airlift-external-pkg-6", label: "30D", price: 2800 },
    ],
    featured: false,
    hidden: false,
    inStock: true,
    sort: 13,
  },
];

// Do not publish fabricated customer testimonials on fresh installations.
const seedReviews: ReviewRecord[] = [];

const seedFaqs: FaqRecord[] = [
  {
    id: "faq-order",
    question: "How do I order a panel?",
    answer:
      "Pick a panel, choose the duration you want, then tap Buy. WhatsApp opens with your panel, duration and price already filled in. Send it and our team confirms stock and payment.",
    hidden: false,
    sort: 1,
  },
  {
    id: "faq-delivery",
    question: "How fast is delivery?",
    answer:
      "Most orders are delivered on WhatsApp within a few minutes during working hours. If a panel is temporarily unavailable, we tell you before you pay.",
    hidden: false,
    sort: 2,
  },
  {
    id: "faq-devices",
    question: "Which devices are supported?",
    answer:
      "Each panel card shows the supported devices. VPN panels generally support iOS and Android; menu IPAs and external packages are iOS-focused. Ask on WhatsApp if you are unsure.",
    hidden: false,
    sort: 3,
  },
  {
    id: "faq-language",
    question: "Do you support Sinhala?",
    answer:
      "Yes — message us in Sinhala, Tamil or English. We reply in the language you use.",
    hidden: false,
    sort: 4,
  },
  {
    id: "faq-support",
    question: "What if the panel stops working?",
    answer:
      "Message the same WhatsApp number with your order details. If it is a panel issue, we replace or extend it based on the duration you bought.",
    hidden: false,
    sort: 5,
  },
];

export function makeId(prefix: string): string {
  return `${prefix}-${randomBytes(5).toString("hex")}`;
}

function productToRecord(row: ProductRow): ProductRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tag: row.tag,
    description: row.description,
    compatibility: row.compatibility,
    detail: row.detail ?? "",
    reviewVideoUrl: row.reviewVideoUrl ?? "",
    imageUrl: row.imageUrl,
    gallery: Array.isArray(row.gallery) ? row.gallery : [],
    packages: Array.isArray(row.packages) ? row.packages : [],
    featured: row.featured,
    hidden: row.hidden,
    inStock: row.inStock,
    availability: row.availability === "online" || row.availability === "maintenance" || row.availability === "offline" ? row.availability : row.inStock ? "online" : "offline",
    sort: row.sort,
  };
}

function reviewToRecord(row: ReviewRow): ReviewRecord {
  return {
    id: row.id,
    author: row.author,
    productName: row.productName,
    body: row.body,
    stars: row.stars,
    hidden: row.hidden,
    sort: row.sort,
  };
}

function faqToRecord(row: FaqRow): FaqRecord {
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    hidden: row.hidden,
    sort: row.sort,
  };
}

function orderToRecord(row: OrderRow): OrderRecord {
  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    packageLabel: row.packageLabel,
    price: row.price,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Keep every known section exactly once; unknown or missing keys are appended in default order. */
export function normalizeSectionOrder(input: unknown): StoreSettings["sectionOrder"] {
  const known = new Set<string>(HOME_SECTION_KEYS);
  const seen = new Set<string>();
  const out: StoreSettings["sectionOrder"] = [];
  for (const key of Array.isArray(input) ? input : []) {
    if (known.has(key) && !seen.has(key)) {
      seen.add(key);
      out.push(key as (typeof HOME_SECTION_KEYS)[number]);
    }
  }
  for (const key of HOME_SECTION_KEYS) if (!seen.has(key)) out.push(key);
  return out;
}

export async function getSettings(): Promise<StoreSettings> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; store settings cannot be loaded");
  const rows = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);
  if (!rows.length) return DEFAULT_SETTINGS;

  const stored = rows[0].data || ({} as Partial<StoreSettings>);
  const settings: StoreSettings = {
    ...DEFAULT_SETTINGS,
    ...stored,
    seo: normalizeSeo(stored.seo),
    seasonSounds: { ...DEFAULT_SEASON_SOUNDS, ...(stored.seasonSounds || {}) },
    seasonSchedule: { ...DEFAULT_SETTINGS.seasonSchedule, ...(stored.seasonSchedule || {}) },
    footerLinks: stored.footerLinks ?? [],
    sectionOrder: normalizeSectionOrder(stored.sectionOrder),
    walletPayments: normalizeWalletPayments(stored.walletPayments),
  };
  // Remove the old seeded announcement once, while preserving the admin
  // controls so the owner can publish a new message whenever needed.
  if (settings.announcement === "Fresh stock just landed — X reg, Phantom and Drip Wire are live.") {
    settings.announcement = "";
    settings.announcementOn = false;
  }
  // Server time is the authority: once the reopen time has passed, the store is open
  // and the stale flag is cleared in what we return (and persisted on the next save).
  if (settings.maintenance && settings.maintenanceUntil) {
    const until = Date.parse(settings.maintenanceUntil);
    if (Number.isFinite(until) && until <= Date.now()) {
      settings.maintenance = false;
      settings.maintenanceUntil = "";
    }
  }
  return settings;
}

/** Merge a partial change into the CURRENT server settings (never a stale client copy). */
export async function patchSettings(patch: Partial<StoreSettings>): Promise<StoreSettings> {
  const current = await getSettings();
  const merged = { ...current, ...patch } as StoreSettings;
  return saveSettings(merged);
}

export async function saveSettings(data: StoreSettings): Promise<StoreSettings> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  // SEO is only changed through admin.seo.*; never let a general settings save overwrite it.
  if (!data.seo) data = { ...data, seo: (await getSettings()).seo };
  const existing = await db.select({ id: storeSettings.id }).from(storeSettings).limit(1);
  if (existing.length) {
    await db.update(storeSettings).set({ data }).where(eq(storeSettings.id, 1));
  } else {
    await db.insert(storeSettings).values({ id: 1, data });
  }
  return data;
}

export async function getStorefront(): Promise<StorePayload> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; storefront data cannot be loaded");
  const [settings, productRows, reviewRows, faqRows] = await Promise.all([
    getSettings(),
    db.select().from(products).where(eq(products.hidden, false)).orderBy(asc(products.sort), asc(products.name)),
    db.select().from(reviews).where(eq(reviews.hidden, false)).orderBy(asc(reviews.sort)),
    db.select().from(faqs).where(eq(faqs.hidden, false)).orderBy(asc(faqs.sort)),
  ]);
  const paused = isStorePaused(settings);
  const publicSettings: StoreSettings = {
    ...settings,
    freePanels: paused ? [] : settings.freePanels.filter(panel => !panel.hidden && panel.downloadUrl),
    // Bank and payment details are only shown to signed-in customers through customer.wallet.methods.
    walletPayments: DEFAULT_WALLET_PAYMENTS,
  };
  return {
    paused,
    serverNow: Date.now(),
    settings: publicSettings,
    // While paused, the server withholds catalog content instead of trusting the browser to hide it.
    products: paused ? [] : productRows.map(productToRecord),
    reviews: paused ? [] : reviewRows.map(reviewToRecord),
    faqs: paused ? [] : faqRows.map(faqToRecord),
  };
}

/**
 * A single product's public page data, available EVEN WHILE THE STORE IS PAUSED. Maintenance mode hides
 * the home page and catalog (so nobody browses in), but a direct product link someone already has
 * (shared, bookmarked, from an ad) still opens and can still be ordered — only browsing is blocked.
 */
export async function getProductForPage(slug: string): Promise<ProductRecord | null> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; product data cannot be loaded");
  const rows = await db.select().from(products).where(eq(products.hidden, false));
  const match = rows.find(r => r.slug === slug || r.id === slug);
  return match ? productToRecord(match) : null;
}

/** Minimal product directory (slug + name only) shown on the maintenance screen so a direct product
 * page is still reachable even though the full catalog stays hidden. */
export async function getProductLinks(): Promise<{ slug: string; name: string }[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; product data cannot be loaded");
  const rows = await db
    .select({ slug: products.slug, name: products.name, sort: products.sort })
    .from(products)
    .where(eq(products.hidden, false))
    .orderBy(asc(products.sort), asc(products.name));
  return rows.map(r => ({ slug: r.slug, name: r.name }));
}

export async function getAllProducts(): Promise<ProductRecord[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; store data cannot be loaded");
  const rows = await db.select().from(products).orderBy(asc(products.sort), asc(products.name));
  return rows.map(productToRecord);
}

export async function getAdminData(): Promise<StorePayload> {
  const [settings, productList, reviewList, faqList] = await Promise.all([
    getSettings(),
    getAllProducts(),
    getReviews(),
    getFaqs(),
  ]);
  return { settings, products: productList, reviews: reviewList, faqs: faqList };
}

/** Replace every editable storefront record from a validated backup. */
export async function replaceStoreContent(payload: StorePayload): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.transaction(async tx => {
    await tx.delete(products);
    await tx.delete(reviews);
    await tx.delete(faqs);
    await tx.delete(storeSettings);
    await tx.insert(storeSettings).values({ id: 1, data: payload.settings });
    if (payload.products.length) {
      await tx.insert(products).values(
        payload.products.map((p, index) => ({
          id: p.id || makeId("panel"),
          slug: p.slug,
          name: p.name,
          tag: p.tag,
          description: p.description,
          compatibility: p.compatibility,
          detail: p.detail,
          reviewVideoUrl: p.reviewVideoUrl || "",
          imageUrl: p.imageUrl,
          gallery: p.gallery,
          packages: p.packages,
          featured: p.featured,
          hidden: p.hidden,
          inStock: p.inStock,
          availability: p.availability || (p.inStock ? "online" : "offline"),
          sort: p.sort || index + 1,
        }))
      );
    }
    if (payload.reviews.length) {
      await tx.insert(reviews).values(
        payload.reviews.map((r, index) => ({
          id: r.id || makeId("review"),
          author: r.author,
          productName: r.productName,
          body: r.body,
          stars: r.stars,
          hidden: r.hidden,
          sort: r.sort || index + 1,
        }))
      );
    }
    if (payload.faqs.length) {
      await tx.insert(faqs).values(
        payload.faqs.map((f, index) => ({
          id: f.id || makeId("faq"),
          question: f.question,
          answer: f.answer,
          hidden: f.hidden,
          sort: f.sort || index + 1,
        }))
      );
    }
  });
}

export async function getProduct(id: string): Promise<ProductRecord | null> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; account or product data cannot be loaded");
  const rows = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return rows.length ? productToRecord(rows[0]) : null;
}

export async function createProduct(input: ProductInput): Promise<ProductRecord> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const id = input.id || makeId("panel");
  const sortRow = await db.select({ n: count() }).from(products);
  const sort = input.sort > 0 ? input.sort : Number(sortRow[0]?.n ?? 0) + 1;
  await db.insert(products).values({
    id,
    slug: input.slug,
    name: input.name,
    tag: input.tag,
    description: input.description,
    compatibility: input.compatibility,
    detail: input.detail,
    reviewVideoUrl: input.reviewVideoUrl || "",
    imageUrl: input.imageUrl,
    gallery: input.gallery,
    packages: input.packages,
    featured: input.featured,
    hidden: input.hidden,
    inStock: input.inStock,
    availability: input.availability || (input.inStock ? "online" : "offline"),
    sort,
  });
  return { ...input, id, sort };
}

export async function updateProduct(input: ProductInput & { id: string }): Promise<ProductRecord> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db
    .update(products)
    .set({
      slug: input.slug,
      name: input.name,
      tag: input.tag,
      description: input.description,
      compatibility: input.compatibility,
      detail: input.detail,
      reviewVideoUrl: input.reviewVideoUrl || "",
      imageUrl: input.imageUrl,
      gallery: input.gallery,
      packages: input.packages,
      featured: input.featured,
      hidden: input.hidden,
      inStock: input.inStock,
      availability: input.availability || (input.inStock ? "online" : "offline"),
      sort: input.sort,
    })
    .where(eq(products.id, input.id));
  return input;
}

export async function deleteProduct(id: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(products).where(eq(products.id, id));
}

export async function reorderProducts(ids: string[]): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (new Set(ids).size !== ids.length) throw new Error("The panel order contains duplicate IDs");
  const current = await db.select({ id: products.id }).from(products);
  const currentIds = new Set(current.map(row => row.id));
  if (ids.length !== current.length || ids.some(id => !currentIds.has(id))) {
    throw new Error("The panel list changed. Refresh the page and try again.");
  }
  await db.transaction(async tx => {
    for (let i = 0; i < ids.length; i++) {
      await tx.update(products).set({ sort: i + 1 }).where(eq(products.id, ids[i]));
    }
  });
}

export async function getReviews(): Promise<ReviewRecord[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; store data cannot be loaded");
  const rows = await db.select().from(reviews).orderBy(asc(reviews.sort));
  return rows.map(reviewToRecord);
}

export async function saveReview(input: ReviewInput): Promise<ReviewRecord> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (input.id) {
    await db
      .update(reviews)
      .set({
        author: input.author,
        productName: input.productName,
        body: input.body,
        stars: input.stars,
        hidden: input.hidden,
        sort: input.sort,
      })
      .where(eq(reviews.id, input.id));
    return { ...input, id: input.id };
  }
  const id = makeId("review");
  const row = await db.select({ n: count() }).from(reviews);
  const sort = input.sort > 0 ? input.sort : Number(row[0]?.n ?? 0) + 1;
  await db.insert(reviews).values({
    id,
    author: input.author,
    productName: input.productName,
    body: input.body,
    stars: input.stars,
    hidden: input.hidden,
    sort,
  });
  return { ...input, id, sort };
}

export async function deleteReview(id: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(reviews).where(eq(reviews.id, id));
}

export async function getFaqs(): Promise<FaqRecord[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; store data cannot be loaded");
  const rows = await db.select().from(faqs).orderBy(asc(faqs.sort));
  return rows.map(faqToRecord);
}

export async function saveFaq(input: FaqInput): Promise<FaqRecord> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (input.id) {
    await db
      .update(faqs)
      .set({ question: input.question, answer: input.answer, hidden: input.hidden, sort: input.sort })
      .where(eq(faqs.id, input.id));
    return { ...input, id: input.id };
  }
  const id = makeId("faq");
  const row = await db.select({ n: count() }).from(faqs);
  const sort = input.sort > 0 ? input.sort : Number(row[0]?.n ?? 0) + 1;
  await db.insert(faqs).values({ id, question: input.question, answer: input.answer, hidden: input.hidden, sort });
  return { ...input, id, sort };
}

export async function deleteFaq(id: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(faqs).where(eq(faqs.id, id));
}

export async function createOrder(input: { productId: string; packageId: string }): Promise<OrderRecord> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const product = await getProduct(input.productId);
  if (!product || product.hidden) throw new Error("This panel is no longer available");
  if (productAvailability(product) !== "online") throw new Error("This panel is not available to order right now");
  const pkg = product.packages.find(p => p.id === input.packageId);
  if (!pkg) throw new Error("The selected option is no longer available. Refresh the page and choose again.");
  const id = makeId("order");
  await db.insert(orders).values({
    id,
    productId: product.id,
    productName: product.name,
    packageLabel: pkg.label,
    price: Math.max(0, Math.round(pkg.price)),
    status: "new",
  });
  return {
    id,
    productId: product.id,
    productName: product.name,
    packageLabel: pkg.label,
    price: pkg.price,
    status: "new",
    createdAt: new Date().toISOString(),
  };
}

export async function getOrders(): Promise<OrderRecord[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; store data cannot be loaded");
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(500);
  return rows.map(orderToRecord);
}

export async function setOrderStatus(id: string, status: OrderStatus): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(orders).set({ status }).where(eq(orders.id, id));
}

export async function deleteOrder(id: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.delete(orders).where(eq(orders.id, id));
}

export async function countNewOrders(): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; order counts cannot be loaded");
  const rows = await db.select({ n: count() }).from(orders).where(eq(orders.status, "new"));
  return Number(rows[0]?.n ?? 0);
}

export async function getAdminAccountByEmail(email: string): Promise<AdminRow | null> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; account or product data cannot be loaded");
  const rows = await db.select().from(admins).where(eq(admins.email, email.toLowerCase())).limit(1);
  return rows.length ? rows[0] : null;
}

async function getPrimaryOwnerEmail(): Promise<string | null> {
  const configured = (process.env.PRIMARY_OWNER_EMAIL || "").trim().toLowerCase();
  if (configured) return configured;
  const db = await getDb();
  if (!db) throw new Error("Database is not available; account or product data cannot be loaded");
  // Backward-compatible fallback for databases created before PRIMARY_OWNER_EMAIL
  // was introduced: protect the oldest existing owner, not every owner account.
  const [firstOwner] = await db
    .select({ email: admins.email })
    .from(admins)
    .where(eq(admins.role, "owner"))
    .orderBy(asc(admins.id))
    .limit(1);
  return firstOwner?.email.toLowerCase() ?? null;
}

export async function listAdminAccounts(): Promise<AdminAccount[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; store data cannot be loaded");
  const [rows, primaryOwnerEmail] = await Promise.all([
    db.select().from(admins).orderBy(asc(admins.id)),
    getPrimaryOwnerEmail(),
  ]);
  return rows.map(row => ({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as AdminRole,
    active: row.active,
    protected: Boolean(primaryOwnerEmail && row.email.toLowerCase() === primaryOwnerEmail),
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function addAdminAccount(email: string, role: AdminRole, name?: string | null): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const normalized = email.toLowerCase();
  const existing = await getAdminAccountByEmail(normalized);
  const primaryOwnerEmail = await getPrimaryOwnerEmail();
  if (existing) {
    if (primaryOwnerEmail && normalized === primaryOwnerEmail) {
      throw new Error("The primary owner account cannot be changed");
    }
    await db.update(admins).set({ role, name: name ?? existing.name, active: true }).where(eq(admins.id, existing.id));
    return;
  }
  await db.insert(admins).values({ email: normalized, role, name: name ?? null, active: true });
}

export async function updateAdminAccount(
  email: string,
  patch: { role?: AdminRole; active?: boolean }
): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const row = await getAdminAccountByEmail(email);
  if (!row) throw new Error("Account not found");
  const primaryOwnerEmail = await getPrimaryOwnerEmail();
  if (primaryOwnerEmail && row.email.toLowerCase() === primaryOwnerEmail) {
    throw new Error("The primary owner account cannot be changed");
  }
  await db.update(admins).set(patch).where(eq(admins.id, row.id));
}

export async function removeAdminAccount(email: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const row = await getAdminAccountByEmail(email);
  if (!row) return;
  const primaryOwnerEmail = await getPrimaryOwnerEmail();
  if (primaryOwnerEmail && row.email.toLowerCase() === primaryOwnerEmail) {
    throw new Error("The primary owner account cannot be removed");
  }
  await db.delete(admins).where(eq(admins.id, row.id));
}

/** Idempotent first-run seed. Safe to call on every boot. */
export async function ensureSeed(): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; initial store setup cannot run");

  const settingsRows = await db.select({ id: storeSettings.id }).from(storeSettings).limit(1);
  if (!settingsRows.length) {
    await db.insert(storeSettings).values({ id: 1, data: DEFAULT_SETTINGS });
  }

  const productCount = await db.select({ n: count() }).from(products);
  if (Number(productCount[0]?.n ?? 0) === 0) {
    await db.insert(products).values(
      seedProducts.map(p => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        tag: p.tag,
        description: p.description,
        compatibility: p.compatibility,
        detail: p.detail,
        imageUrl: p.imageUrl,
        gallery: p.gallery,
        packages: p.packages,
        featured: p.featured,
        hidden: p.hidden,
        inStock: p.inStock,
        sort: p.sort,
      }))
    );
  }

  const reviewCount = await db.select({ n: count() }).from(reviews);
  if (seedReviews.length && Number(reviewCount[0]?.n ?? 0) === 0) {
    await db.insert(reviews).values(seedReviews);
  }

  const faqCount = await db.select({ n: count() }).from(faqs);
  if (Number(faqCount[0]?.n ?? 0) === 0) {
    await db.insert(faqs).values(seedFaqs);
  }

  // Bootstrap exactly one primary owner on a fresh database. Existing access
  // decisions are authoritative: a disabled account must stay disabled and a
  // role changed by the owner must never be overwritten during a server restart.
  // No hard-coded production owner: a fresh database receives an owner only
  // when the deployment explicitly configures PRIMARY_OWNER_EMAIL.
  const primaryOwnerEmail = (process.env.PRIMARY_OWNER_EMAIL || "")
    .trim()
    .toLowerCase();
  if (primaryOwnerEmail) {
    const existingOwner = await getAdminAccountByEmail(primaryOwnerEmail);
    if (!existingOwner) {
      await db.insert(admins).values({
        email: primaryOwnerEmail,
        name: process.env.PRIMARY_OWNER_NAME?.trim().slice(0, 120) || "Store Owner",
        role: "owner",
        active: true,
      });
    }
  }
}

export async function adminStats() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available; admin statistics cannot be loaded");
  const [totalRow, liveRow, hiddenRow] = await Promise.all([
    db.select({ n: count() }).from(products),
    db.select({ n: count() }).from(products).where(and(eq(products.hidden, false))),
    db.select({ n: count() }).from(products).where(eq(products.hidden, true)),
  ]);
  return {
    total: Number(totalRow[0]?.n ?? 0),
    live: Number(liveRow[0]?.n ?? 0),
    hidden: Number(hiddenRow[0]?.n ?? 0),
    newOrders: await countNewOrders(),
  };
}
