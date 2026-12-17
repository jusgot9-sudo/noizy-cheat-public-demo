import { TRPCError } from "@trpc/server";
import { randomBytes } from "crypto";
import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import { invokeLLM } from "../_core/llm";
import { storagePutPublic } from "../storage";
import { MAX_REVIEW_VIDEO_DATA_URL_LENGTH, parseReviewVideoDataUrl } from "../reviewVideoUpload";
import { MAX_STORE_AUDIO_DATA_URL_LENGTH, parseStoreAudioDataUrl } from "../audioUpload";
import { resolveAdmin, type AdminIdentity } from "../adminAuth";
import {
  addAdminAccount,
  adminStats,
  deleteFaq,
  deleteOrder,
  deleteProduct,
  deleteReview,
  getAdminData,
  getAllProducts,
  getFaqs,
  getOrders,
  getReviews,
  getSettings,
  listAdminAccounts,
  makeId,
  removeAdminAccount,
  reorderProducts,
  replaceStoreContent,
  saveFaq,
  saveReview,
  patchSettings,
  saveSettings,
  setOrderStatus,
  updateAdminAccount,
  createProduct,
  updateProduct,
} from "../store";
import { EmailDeliveryError, emailConfigProblems, sendCustomerEmail } from "../customerSecurity";
import { renderEmail } from "../emailTemplates";
import { addBan, listBans, removeBan } from "../bans";
import { issueRecoveryPassword, listAudit, listCustomers, signOutCustomerEverywhere, writeAudit } from "../accountRecovery";
import { SEO_LIMITS, normalizeSeo, pruneProductSeo, seoHealth, type SeoSettings } from "../../shared/seo";
import { isYmd } from "../../shared/siteTime";
import { storageGetSignedUrl } from "../storage";
import { DEFAULT_WALLET_PAYMENTS, WALLET_HARD_MAX_TOPUP_LKR, formatLkr } from "../../shared/wallet";
import { WalletError, adjustWallet, approveTopup, getCustomerEmail, getTopupReceiptKey, listTopupsAdmin, listTransactionsAdmin, rejectTopup, walletTotals } from "../wallet";
import { DEFAULT_BRAND } from "../../shared/color";
import { MAX_MAINTENANCE_MINUTES, canRecoverAccounts, hasFullAccess, isStorePaused, type AdminRole, type StoreSettings } from "../../shared/store";
import { buildSecurityOverview } from "../securityOverview";
import { getPublicOrigin } from "../publicOrigin";
import { feedConfigured, listAgents } from "../securityFeed";
import { getVisitorOverview, proxyHeadersSeenWithoutTrust } from "../visitLog";

const packageSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(40),
  price: z.number().int().min(0).max(10_000_000),
  compareAtPrice: z.number().int().min(0).max(10_000_000).optional(),
}).refine(option => option.compareAtPrice === undefined || option.compareAtPrice > option.price, {
  message: "The original price must be greater than the current price",
  path: ["compareAtPrice"],
});

const imageUrl = z.string().trim().max(1024).refine(value => {
  if (value === "") return true;
  // Internal paths must remain same-origin; protocol-relative and traversal
  // paths can otherwise escape the intended storage namespace.
  if (value.startsWith("/")) return !value.startsWith("//") && !value.includes("\\") && !/[\u0000-\u001f\u007f]/.test(value) && !value.split("/").includes("..");
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}, { message: "Use a same-site storage path or a secure HTTPS image URL" });

const reviewVideoUrl = z.string().max(2048).refine(v => v === "" || v.startsWith("https://") || /^\/manus-storage\/public\/[A-Za-z0-9/_-]+\.(?:mp4|webm)$/.test(v), {
  message: "Review videos must use HTTPS or a public MP4/WebM upload",
});

const publicAudioUrl = z.string().max(2048).refine(v => v === "" || /^\/manus-storage\/public\/sounds\/[A-Za-z0-9/_-]+\.(?:mp3|wav|ogg)$/.test(v), {
  message: "Sounds must use an uploaded public MP3, WAV or OGG file",
});

const seasonNames = ["winter", "rain", "autumn", "summer", "spring"] as const;
const seasonSoundSchema = z.object({
  ambientUrl: publicAudioUrl.optional().default(""),
  touchUrl: publicAudioUrl.optional().default(""),
  ambientOn: z.boolean().optional().default(true),
  touchOn: z.boolean().optional().default(true),
  ambientVolume: z.number().min(0).max(100).optional().default(100),
});
const seasonSoundsSchema = z
  .object({
    winter: seasonSoundSchema.prefault({}),
    rain: seasonSoundSchema.prefault({}),
    autumn: seasonSoundSchema.prefault({}),
    summer: seasonSoundSchema.prefault({}),
    spring: seasonSoundSchema.prefault({}),
  })
  .prefault({});
const seasonScheduleSchema = z
  .object({
    enabled: z.boolean().optional().default(false),
    season: z.enum(seasonNames).optional().default("winter"),
    startDate: z.string().max(10).optional().default(""),
    endDate: z.string().max(10).optional().default(""),
  })
  .prefault({});
const footerUrl = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(value => /^(https:\/\/|mailto:|tel:|\/)/i.test(value), "Links must start with https://, mailto:, tel: or /");
const footerLinksSchema = z.array(z.object({ label: z.string().trim().min(1).max(40), url: footerUrl })).max(8).optional().default([]);

const productSchema = z.object({
  id: z.string().max(64).optional(),
  slug: z.string().trim().min(1).max(140).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use a lowercase URL-safe slug"),
  name: z.string().min(1).max(140),
  tag: z.string().min(1).max(60),
  description: z.string().min(1).max(2000),
  compatibility: z.string().max(140),
  detail: z.string().max(4000),
  reviewVideoUrl: reviewVideoUrl.optional().default(""),
  imageUrl,
  gallery: z.array(imageUrl).max(6),
  packages: z.array(packageSchema).min(1).max(30),
  featured: z.boolean(),
  hidden: z.boolean(),
  inStock: z.boolean(),
  availability: z.enum(["online", "maintenance", "offline"]).optional().default("online"),
  sort: z.number().int().min(0).max(9999),
}).superRefine((product, ctx) => {
  const packageIds = product.packages.map(option => option.id);
  if (new Set(packageIds).size !== packageIds.length) {
    ctx.addIssue({ code: "custom", message: "Package IDs must be unique within a panel", path: ["packages"] });
  }
});

const productRecordSchema = productSchema.safeExtend({ id: z.string().min(1).max(64) });

const benefitSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(140),
  body: z.string().min(1).max(1000),
  sort: z.number().int().min(0).max(9999),
});

const freePanelSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1, "Give the free panel a name").max(80),
  version: z.string().trim().max(24).default(""),
  platform: z.enum(["android", "ios", "both"]).default("android"),
  description: z.string().trim().max(400).default(""),
  size: z.string().trim().max(24).default(""),
  imageUrl: z.string().trim().max(500).default(""),
  downloadUrl: z
    .string()
    .trim()
    .max(600)
    .refine(value => value === "" || /^https:\/\//i.test(value) || value.startsWith("/"), "Download link must start with https://"),
  hidden: z.boolean().default(false),
  sort: z.number().int().min(0).max(9999).default(0),
});

const shortText = (max: number) => z.string().trim().max(max).optional().default("");
const walletPaymentsSchema = z.object({
  minTopupLkr: z.number().int().min(1).max(500_000),
  maxTopupLkr: z.number().int().min(1).max(500_000),
  bank: z.object({ enabled: z.boolean(), bankName: shortText(80), accountName: shortText(80), accountNumber: shortText(40), branch: shortText(80), note: shortText(300) }),
  googlePay: z.object({ enabled: z.boolean(), payTo: shortText(80), accountName: shortText(80), note: shortText(300) }),
  paypal: z.object({
    enabled: z.boolean(),
    email: z.string().trim().max(120).refine(value => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Enter a valid PayPal email").optional().default(""),
    link: z.string().trim().max(200).refine(value => value === "" || /^https:\/\/(www\.)?paypal\.(me|com)\//i.test(value), "PayPal link must start with https://paypal.me/").optional().default(""),
    note: shortText(300),
  }),
}).refine(value => value.maxTopupLkr >= value.minTopupLkr, { message: "Maximum top-up must be at least the minimum", path: ["maxTopupLkr"] });

const settingsBase = z.object({
  showFreePanels: z.boolean().optional().default(true),
  freePanelsKicker: z.string().max(120).optional().default("> Free downloads"),
  freePanelsTitle: z.string().max(140).optional().default("Free panels"),
  freePanelsBody: z.string().max(500).optional().default("Try our free panels first. Tap download and follow the install steps."),
  freePanels: z.array(freePanelSchema).max(40).optional().default([]),
  storeName: z.string().min(1).max(80),
  tagline: z.string().max(140),
  heroKicker: z.string().max(120),
  heroTitle: z.string().max(80),
  heroAccent: z.string().max(120),
  heroBody: z.string().max(1000),
  announcement: z.string().max(300),
  announcementOn: z.boolean(),
  walletComingSoon: z.boolean().optional().default(false),
  showTicker: z.boolean().optional().default(true),
  showHero: z.boolean().optional().default(true),
  showHeroStats: z.boolean().optional().default(true),
  showCatalog: z.boolean().optional().default(true),
  showBenefits: z.boolean().optional().default(true),
  showReviews: z.boolean().optional().default(true),
  showFaq: z.boolean().optional().default(true),
  showContact: z.boolean().optional().default(true),
  showFloatWhatsApp: z.boolean().optional().default(true),
  showSnow: z.boolean().optional().default(true),
  showSanta: z.boolean().optional().default(true),
  showSantaFriends: z.boolean().optional().default(true),
  santaImageUrl: imageUrl.optional().default(""),
  showSeasonalMessage: z.boolean().optional().default(true),
  tickerPosition: z.enum(["top", "belowHeader", "belowHero", "aboveFooter", "bottom"]).optional().default("top"),
  seasonMode: z.enum(["auto", "winter", "rain", "autumn", "summer", "spring", "off"]).optional().default("auto"),
  showGlitch: z.boolean().optional().default(true),
  assistantNotes: z.string().max(2000).optional().default(""),
  showLoader: z.boolean().optional().default(true),
  animationSpeed: z.number().min(0.35).max(1.5).optional().default(0.65),
  seasonalMessage: z.string().max(140).optional().default("Merry Christmas from NOIZY CHEAT"),
  reviewVideoUrl: reviewVideoUrl.optional().default(""),
  tickerText: z.string().max(180).optional().default("CLEAR LKR PRICING // WHATSAPP ORDERS"),
  catalogKicker: z.string().max(120).optional().default("> Live catalog"),
  catalogTitle: z.string().max(140).optional().default("Choose your panel"),
  catalogBody: z.string().max(500).optional().default("Every duration has a fixed LKR price. Pick one, tap buy, and finish the order on WhatsApp."),
  benefitsKicker: z.string().max(120).optional().default("> Why NOIZY"),
  benefitsTitle: z.string().max(140).optional().default("Built for Sri Lankan gamers"),
  benefitsBody: z.string().max(500).optional().default("No fake screenshots, no dollar prices. Real stock, rupee pricing and a human on WhatsApp."),
  reviewsKicker: z.string().max(120).optional().default("> Buyer feedback"),
  reviewsTitle: z.string().max(140).optional().default("What buyers say"),
  faqKicker: z.string().max(120).optional().default("> FAQ"),
  faqTitle: z.string().max(140).optional().default("Questions, answered"),
  faqBody: z.string().max(500).optional().default("Still unsure about a device or duration? Send us a message — we reply in Sinhala, Tamil or English."),
  contactKicker: z.string().max(120).optional().default("> Contact"),
  contactTitle: z.string().max(140).optional().default("Need a hand?"),
  contactBody: z.string().max(500).optional().default("Ask about a duration, your device, or whether a panel is open today. We confirm availability before you pay."),
  loadingMessage: z.string().max(140).optional().default("Loading the store…"),
  whatsapp: z.string().regex(/^\d{9,15}$/, "Use digits only, e.g. 94767327969"),
  telegram: z.string().max(64),
  footerNote: z.string().max(200),
  supportNote: z.string().max(500),
  maintenance: z.boolean(),
  maintenanceUntil: z.string().max(40).optional().default(""),
  maintenanceMessage: z.string().max(300),
  newYearModeEnabled: z.boolean().optional().default(false),
  newYearStartsAt: z.string().max(40).optional().default(""),
  newYearEndsAt: z.string().max(40).optional().default(""),
  newYearMessage: z.string().max(300).optional().default("සුභ අලුත් අවුරුද්දක් වේවා!"),
  touchSoundEnabled: z.boolean().optional().default(true),
  clickSoundUrl: publicAudioUrl.optional().default(""),
  ambientSoundUrl: publicAudioUrl.optional().default(""),
  seasonSounds: seasonSoundsSchema,
  seasonSchedule: seasonScheduleSchema,
  newYearStartDate: z.string().max(10).optional().default(""),
  newYearEndDate: z.string().max(10).optional().default(""),
  newYearPreDays: z.number().int().min(0).max(60).optional().default(0),
  newYearShowCountdown: z.boolean().optional().default(true),
  newYearFireworks: z.boolean().optional().default(true),
  newYearSoundUrl: publicAudioUrl.optional().default(""),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Enter a 6-digit colour, for example #a855f7").optional().default("#a855f7"),
  footerLinks: footerLinksSchema,
  sectionOrder: z.array(z.enum(["hero", "catalog", "freePanels", "benefits", "reviews", "faq", "contact"])).max(7).optional().default([]),
  walletEnabled: z.boolean().optional().default(false),
  walletPayments: walletPaymentsSchema.optional(),
  logoUrl: imageUrl,
  benefits: z.array(benefitSchema).max(12),
});

const settingsSchema = settingsBase.superRefine((settings, ctx) => {
  const dateFields: Array<[string, string]> = [
    ["maintenanceUntil", settings.maintenanceUntil],
    ["newYearStartsAt", settings.newYearStartsAt],
    ["newYearEndsAt", settings.newYearEndsAt],
  ];
  for (const [field, value] of dateFields) {
    if (value && !Number.isFinite(Date.parse(value))) {
      ctx.addIssue({ code: "custom", message: "Enter a valid date and time", path: [field] });
    }
  }
  if (settings.newYearModeEnabled && (!isYmd(settings.newYearStartDate) || !isYmd(settings.newYearEndDate))) {
    ctx.addIssue({ code: "custom", message: "New Year needs a start and end date (YYYY-MM-DD)", path: ["newYearStartDate"] });
  }
  if (isYmd(settings.newYearStartDate) && isYmd(settings.newYearEndDate) && settings.newYearEndDate < settings.newYearStartDate) {
    ctx.addIssue({ code: "custom", message: "New Year end date must be on or after the start date", path: ["newYearEndDate"] });
  }
  const schedule = settings.seasonSchedule;
  if (schedule?.enabled && !isYmd(schedule.startDate)) {
    ctx.addIssue({ code: "custom", message: "Season schedule needs a start date (YYYY-MM-DD)", path: ["seasonSchedule"] });
  }
  if (schedule?.startDate && schedule.endDate && isYmd(schedule.startDate) && isYmd(schedule.endDate) && schedule.endDate < schedule.startDate) {
    ctx.addIssue({ code: "custom", message: "Season end date must be on or after the start date", path: ["seasonSchedule"] });
  }
  if (settings.newYearStartsAt && settings.newYearEndsAt && Date.parse(settings.newYearEndsAt) <= Date.parse(settings.newYearStartsAt)) {
    ctx.addIssue({ code: "custom", message: "End time must be later than start time", path: ["newYearEndsAt"] });
  }
  const benefitIds = settings.benefits.map(item => item.id);
  if (new Set(benefitIds).size !== benefitIds.length) {
    ctx.addIssue({ code: "custom", message: "Benefit IDs must be unique", path: ["benefits"] });
  }
});

// Partial updates: only the keys the admin actually changed are sent, and the server
// merges them into the CURRENT stored settings. A stale browser copy can never
// overwrite switches that were changed elsewhere.
const settingsPatchSchema = z
  .record(z.string(), z.unknown())
  .refine(value => Object.keys(value).length > 0 && Object.keys(value).length <= 80, "Nothing to update");

function validateMerged(current: StoreSettings, patch: Record<string, unknown>) {
  const shape = settingsBase.shape as Record<string, z.ZodTypeAny>;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const field = shape[key];
    if (!field) throw new TRPCError({ code: "BAD_REQUEST", message: `Unknown setting: ${key}` });
    const parsed = field.safeParse(value);
    if (!parsed.success) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `${key}: ${parsed.error.issues[0]?.message ?? "invalid value"}` });
    }
    clean[key] = parsed.data;
  }
  const result = settingsSchema.safeParse({ ...current, ...clean });
  if (!result.success) {
    throw new TRPCError({ code: "BAD_REQUEST", message: result.error.issues[0]?.message ?? "Invalid settings" });
  }
  return clean as Partial<StoreSettings>;
}

const reviewSchema = z.object({
  id: z.string().max(64).optional(),
  author: z.string().min(1).max(80),
  productName: z.string().min(1).max(140),
  body: z.string().min(1).max(2000),
  stars: z.number().int().min(1).max(5),
  hidden: z.boolean(),
  sort: z.number().int().min(0).max(9999),
});

const faqSchema = z.object({
  id: z.string().max(64).optional(),
  question: z.string().min(1).max(500),
  answer: z.string().min(1).max(3000),
  hidden: z.boolean(),
  sort: z.number().int().min(0).max(9999),
});

const orderStatusSchema = z.enum(["new", "contacted", "done"]);
const roleSchema = z.enum(["owner", "developer", "admin", "staff"]);
const aiCopyInputSchema = z.object({
  productId: z.string().min(1).max(64),
  language: z.enum(["english", "sinhala", "tamil", "mixed"]),
  tone: z.enum(["clean", "bold", "friendly"]),
  brief: z.string().max(500).optional().default(""),
});
const generatedCopySchema = z.object({
  shortDescription: z.string().min(1).max(500),
  detail: z.string().min(1).max(1600),
  whatsappMessage: z.string().min(1).max(500),
});

const adminProcedure = publicProcedure.use(async ({ ctx, next }) => {
  const admin = await resolveAdmin(ctx.user);
  if (!admin) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required" });
  }
  return next({ ctx: { ...ctx, admin } });
});

const managerProcedure = adminProcedure.use(({ ctx, next }) => {
  if (ctx.admin.role === "staff") {
    throw new TRPCError({ code: "FORBIDDEN", message: "This section is available to owners and admins only" });
  }
  return next({ ctx });
});

const ownerProcedure = adminProcedure.use(({ ctx, next }) => {
  if (!hasFullAccess(ctx.admin.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Only the owner or developer can manage accounts" });
  }
  return next({ ctx });
});

// Customer account recovery: owner, developer and admin only. Staff and customers are rejected server-side.
const recoveryProcedure = adminProcedure.use(({ ctx, next }) => {
  if (!canRecoverAccounts(ctx.admin.role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Account recovery is limited to owner, developer and admin" });
  }
  return next({ ctx });
});

const recoveryAttempts = new Map<string, number[]>();
function limitRecovery(email: string) {
  const now = Date.now();
  const recent = (recoveryAttempts.get(email) || []).filter(t => t > now - 10 * 60_000);
  if (recent.length >= 10) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many recovery actions. Wait a few minutes." });
  recent.push(now);
  recoveryAttempts.set(email, recent);
}

const writerProcedure = adminProcedure.use(({ ctx, next }) => {
  if (ctx.admin.role === "staff") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Your account has view-only access" });
  }
  return next({ ctx });
});

const seoImageSchema = z
  .string()
  .max(1024)
  .refine(value => value === "" || /^https:\/\//i.test(value) || value.startsWith("/"), "Image must be an uploaded file or an https link");

const seoGlobalSchema = z.object({
  titleTemplate: z.string().min(1).max(SEO_LIMITS.templateMax).refine(value => value.trim().length > 0, "Title template cannot be blank"),
  homeTitle: z.string().min(1).max(SEO_LIMITS.title).refine(value => value.trim().length > 0, "Home title cannot be blank"),
  defaultDescription: z.string().max(SEO_LIMITS.description),
  ogImageUrl: seoImageSchema,
  noindexSite: z.boolean(),
  googleVerification: z.string().max(SEO_LIMITS.verificationMax).regex(/^[A-Za-z0-9_-]*$/, "Paste only the content value from Google"),
  analyticsId: z.string().max(SEO_LIMITS.analyticsMax).regex(/^(G-[A-Z0-9]+)?$/i, "Use a measurement ID like G-XXXXXXX"),
});

const seoProductSchema = z.object({
  productId: z.string().min(1).max(64),
  seo: z.object({
    title: z.string().max(SEO_LIMITS.title),
    description: z.string().max(SEO_LIMITS.description),
    image: seoImageSchema,
    noindex: z.boolean(),
  }),
});

const seoBackupSchema = seoGlobalSchema.partial().extend({
  products: z.record(z.string().min(1).max(64), seoProductSchema.shape.seo).optional(),
}).optional();

async function walletAdminCall<T>(run: () => Promise<T>): Promise<T> {
  try {
    if (!(await getSettings()).walletEnabled) throw new WalletError("The wallet is disabled", "SERVICE_UNAVAILABLE");
    return await run();
  } catch (error) {
    if (error instanceof WalletError) throw new TRPCError({ code: error.code, message: error.message });
    throw error;
  }
}

export const adminRouter = router({
  status: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.user) {
      return { signedIn: false, approved: false, email: "", role: null as AdminRole | null, name: "" };
    }
    const admin: AdminIdentity | null = await resolveAdmin(ctx.user);
    return {
      signedIn: true,
      approved: Boolean(admin),
      email: ctx.user.email || "",
      name: ctx.user.name || "",
      role: admin?.role ?? null,
    };
  }),

  security: router({
    status: recoveryProcedure.query(() => buildSecurityOverview(process.env, { proxyHeadersSeenWithoutTrust: proxyHeadersSeenWithoutTrust() })),
    enforcement: recoveryProcedure.query(async () => ({
      feedConfigured: feedConfigured(),
      feedUrl: `${getPublicOrigin()}/api/security/ban-feed.txt`,
      agents: await listAgents().catch(() => []),
    })),
    visitors: recoveryProcedure
      .input(z.object({
        hours: z.number().int().min(1).max(24 * 90).default(24),
        search: z.string().max(45).optional(),
        includeBots: z.boolean().default(false),
        limit: z.number().int().min(1).max(500).default(100),
      }))
      .query(({ input }) => getVisitorOverview(input)),
  }),

  overview: adminProcedure.query(async () => {
    const [stats, orders, settings] = await Promise.all([adminStats(), getOrders(), getSettings()]);
    return {
      stats,
      recentOrders: orders.slice(0, 6),
      maintenance: isStorePaused(settings),
      storeName: settings.storeName,
    };
  }),

  products: router({
    list: managerProcedure.query(() => getAllProducts()),
    create: writerProcedure.input(productSchema).mutation(({ input }) => createProduct(input)),
    update: writerProcedure
      .input(productRecordSchema)
      .mutation(({ input }) => updateProduct(input)),
    remove: writerProcedure.input(z.object({ id: z.string().min(1).max(64) })).mutation(async ({ input }) => {
      await deleteProduct(input.id);
      return { ok: true };
    }),
    reorder: writerProcedure
      .input(z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(200) }))
      .mutation(async ({ input }) => {
        await reorderProducts(input.ids);
        return { ok: true };
      }),
  }),

  ai: router({
    generateProductCopy: writerProcedure.input(aiCopyInputSchema).mutation(async ({ input }) => {
      const product = (await getAllProducts()).find(item => item.id === input.productId);
      if (!product) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Panel not found" });
      }

      const language = {
        english: "English",
        sinhala: "Sinhala script",
        tamil: "Tamil script",
        mixed: "simple English with short Sinhala-friendly phrases",
      }[input.language];
      const packages = product.packages.map(pkg => `${pkg.label}: LKR ${pkg.price}`).join(" | ");

      try {
        const response = await invokeLLM({
          model: "gpt-6-luna",
          reasoning: { effort: "low" },
          max_completion_tokens: 700,
          messages: [
            {
              role: "system",
              content:
                "You write accurate storefront copy for NOIZY CHEAT, a Sri Lankan mobile-panel seller. Never invent features, guarantees, devices, prices, durations, results, or claims. Use only the supplied facts. Keep the copy direct, trustworthy, and easy to paste into a product page. Return only the requested JSON object.",
            },
            {
              role: "user",
              content: [
                `Write product copy in ${language}. Tone: ${input.tone}.`,
                `Panel name: ${product.name}`,
                `Category: ${product.tag}`,
                `Compatibility: ${product.compatibility || "Not specified"}`,
                `Available options and prices: ${packages}`,
                `Current short description: ${product.description || "None"}`,
                `Current details: ${product.detail || "None"}`,
                `Extra admin direction: ${input.brief.trim() || "None"}`,
                "The short description should be 1–2 sentences. Details should be a compact paragraph with an honest availability/pricing reminder. WhatsApp message should be a short buyer inquiry that includes the panel name and does not promise stock.",
              ].join("\n"),
            },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "noizy_product_copy",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  shortDescription: { type: "string" },
                  detail: { type: "string" },
                  whatsappMessage: { type: "string" },
                },
                required: ["shortDescription", "detail", "whatsappMessage"],
                additionalProperties: false,
              },
            },
          },
        });

        const content = response.choices?.[0]?.message?.content;
        const text = typeof content === "string"
          ? content
          : Array.isArray(content)
            ? content.filter(part => part.type === "text").map(part => part.text).join("\n")
            : "";
        if (!text.trim()) throw new Error("The AI returned no copy");

        const parsed = generatedCopySchema.safeParse(JSON.parse(text));
        if (!parsed.success) throw new Error("The AI returned invalid copy");
        return { productId: product.id, ...parsed.data };
      } catch (error) {
        console.error("AI product copy generation failed", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "AI copy generation failed. Check the AI allowance and try again.",
        });
      }
    }),
  }),

  seo: router({
    get: managerProcedure.query(async () => {
      const [settings, products] = await Promise.all([getSettings(), getAllProducts()]);
      return {
        seo: normalizeSeo(settings.seo),
        products: products.map(p => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          description: p.description,
          compatibility: p.compatibility,
          imageUrl: p.imageUrl,
          hidden: p.hidden,
        })),
        issues: seoHealth(products, settings.seo),
      };
    }),
    saveGlobal: writerProcedure.input(seoGlobalSchema).mutation(async ({ input }) => {
      const settings = await getSettings();
      await saveSettings({ ...settings, seo: { ...normalizeSeo(settings.seo), ...input } });
      return { ok: true };
    }),
    saveProduct: writerProcedure.input(seoProductSchema).mutation(async ({ input }) => {
      const products = await getAllProducts();
      if (!products.some(p => p.id === input.productId)) throw new TRPCError({ code: "NOT_FOUND", message: "Panel not found" });
      const settings = await getSettings();
      const seo = normalizeSeo(settings.seo);
      seo.products = pruneProductSeo({ ...seo, products: { ...seo.products, [input.productId]: input.seo } }, products.map(p => p.id));
      await saveSettings({ ...settings, seo });
      return { ok: true };
    }),
  }),
  wallet: router({
    overview: managerProcedure.query(async () => ({ ...(await walletAdminCall(walletTotals)) })),
    topups: managerProcedure
      .input(z.object({ status: z.enum(["pending", "approved", "rejected", "cancelled", "all"]).default("pending") }))
      .query(({ input }) => walletAdminCall(() => listTopupsAdmin(input.status, 100))),
    transactions: managerProcedure.query(() => walletAdminCall(() => listTransactionsAdmin(60))),
    receiptUrl: managerProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
      const key = await walletAdminCall(() => getTopupReceiptKey(input.id));
      if (!key) throw new TRPCError({ code: "NOT_FOUND", message: "No receipt was attached" });
      return { url: await storageGetSignedUrl(key, 300) };
    }),
    approve: writerProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const result = await walletAdminCall(() => approveTopup(input.id, ctx.admin.email));
      await writeAudit(ctx.admin, "wallet.topup.approve", `topup:${input.id}`);
      const email = await getCustomerEmail(result.customerId).catch(() => null);
      if (email) {
        await sendCustomerEmail(email, "Your NOIZY wallet was topped up", `Your top-up of ${formatLkr(result.amountCents)} was approved. New balance: ${formatLkr(result.balanceCents)}.`).catch(() => undefined);
      }
      return { success: true, balanceCents: result.balanceCents };
    }),
    reject: writerProcedure
      .input(z.object({ id: z.number().int().positive(), reason: z.string().trim().min(3, "Write a short reason").max(300) }))
      .mutation(async ({ ctx, input }) => {
        await walletAdminCall(() => rejectTopup(input.id, ctx.admin.email, input.reason));
        await writeAudit(ctx.admin, "wallet.topup.reject", `topup:${input.id}`);
        return { success: true };
      }),
    /** Manual credit/debit (refund, correction, paying for an order from the wallet). Owner/developer only. */
    adjust: ownerProcedure
      .input(
        z.object({
          customerId: z.number().int().positive(),
          kind: z.enum(["credit", "debit"]),
          amountLkr: z.number().int().positive().max(WALLET_HARD_MAX_TOPUP_LKR),
          reason: z.string().trim().min(3, "Write a short reason").max(120),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const result = await walletAdminCall(() => adjustWallet({ ...input, actorEmail: ctx.admin.email }));
        await writeAudit(ctx.admin, `wallet.${input.kind}`, `customer:${input.customerId} LKR ${input.amountLkr}`);
        return { success: true, balanceCents: result.balanceCents };
      }),
    findCustomer: managerProcedure
      .input(z.object({ search: z.string().trim().min(2).max(120) }))
      .query(async ({ input }) => (await listCustomers(input.search, 8)).map(c => ({ id: c.id, email: c.email, name: c.name || "" }))),
  }),
  settings: router({
    get: managerProcedure.query(() => getSettings()),
    update: writerProcedure.input(settingsSchema).mutation(async ({ input }) => {
      const current = await getSettings();
      return saveSettings({ ...input, walletPayments: input.walletPayments ?? current.walletPayments, seo: current.seo });
    }),
    patch: writerProcedure.input(settingsPatchSchema).mutation(async ({ input }) => {
      const current = await getSettings();
      const safe = validateMerged(current, input);
      return patchSettings(safe);
    }),
  }),

  maintenance: router({
    get: adminProcedure.query(async () => {
      const settings = await getSettings();
      return {
        enabled: isStorePaused(settings),
        until: settings.maintenanceUntil,
        message: settings.maintenanceMessage,
        serverNow: Date.now(),
      };
    }),
    // enabled + minutes: timer starts now (server clock). enabled without minutes: stays on until turned off.
    set: writerProcedure
      .input(
        z.object({
          enabled: z.boolean(),
          minutes: z.number().int().min(1).max(MAX_MAINTENANCE_MINUTES).optional(),
          message: z.string().trim().min(1).max(300).optional(),
        }),
      )
      .mutation(async ({ input }) => {
        const patch: Partial<StoreSettings> = input.enabled
          ? {
              maintenance: true,
              maintenanceUntil: input.minutes ? new Date(Date.now() + input.minutes * 60_000).toISOString() : "",
            }
          : { maintenance: false, maintenanceUntil: "" };
        if (input.message) patch.maintenanceMessage = input.message;
        const saved = await patchSettings(patch);
        return {
          enabled: isStorePaused(saved),
          until: saved.maintenanceUntil,
          message: saved.maintenanceMessage,
          serverNow: Date.now(),
        };
      }),
  }),

  reviews: router({
    list: managerProcedure.query(() => getReviews()),
    save: writerProcedure.input(reviewSchema).mutation(({ input }) => saveReview(input)),
    remove: writerProcedure.input(z.object({ id: z.string().min(1).max(64) })).mutation(async ({ input }) => {
      await deleteReview(input.id);
      return { ok: true };
    }),
  }),

  faqs: router({
    list: managerProcedure.query(() => getFaqs()),
    save: writerProcedure.input(faqSchema).mutation(({ input }) => saveFaq(input)),
    remove: writerProcedure.input(z.object({ id: z.string().min(1).max(64) })).mutation(async ({ input }) => {
      await deleteFaq(input.id);
      return { ok: true };
    }),
  }),

  orders: router({
    list: adminProcedure.query(() => getOrders()),
    setStatus: adminProcedure
      .input(z.object({ id: z.string().min(1).max(64), status: orderStatusSchema }))
      .mutation(async ({ input }) => {
        await setOrderStatus(input.id, input.status);
        return { ok: true };
      }),
    remove: writerProcedure.input(z.object({ id: z.string().min(1).max(64) })).mutation(async ({ input }) => {
      await deleteOrder(input.id);
      return { ok: true };
    }),
  }),

  customers: router({
    list: recoveryProcedure
      .input(z.object({ search: z.string().max(120).optional().default("") }))
      .query(({ input }) => listCustomers(input.search)),
    issueRecoveryPassword: recoveryProcedure
      .input(z.object({ customerId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        limitRecovery(ctx.admin.email.toLowerCase());
        const result = await issueRecoveryPassword(input.customerId);
        if (!result) throw new TRPCError({ code: "NOT_FOUND", message: "Customer not found" });
        await writeAudit(ctx.admin, "customer.recovery_password_issued", result.email);
        return result;
      }),
    signOutEverywhere: recoveryProcedure
      .input(z.object({ customerId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        limitRecovery(ctx.admin.email.toLowerCase());
        await signOutCustomerEverywhere(input.customerId);
        await writeAudit(ctx.admin, "customer.signed_out_everywhere", String(input.customerId));
        return { ok: true };
      }),
    audit: recoveryProcedure.query(() => listAudit(50)),
    emailStatus: recoveryProcedure.query(() => ({
      apiKeySet: Boolean(process.env.RESEND_API_KEY),
      fromSet: Boolean(process.env.CUSTOMER_EMAIL_FROM),
      fromDomain: (process.env.CUSTOMER_EMAIL_FROM || "").split("@").pop()?.replace(/[>\s]/g, "") || null,
      publicOrigin: process.env.PUBLIC_ORIGIN || process.env.SITE_URL || null,
      /** Plain-language setup problems found by a static check of the settings (no secrets). */
      problems: emailConfigProblems(),
    })),
    sendTestEmail: recoveryProcedure.mutation(async ({ ctx }) => {
      limitRecovery(ctx.admin.email.toLowerCase());
      try {
        const { html, text } = renderEmail({
          preheader: "E-mail delivery is working.",
          heading: "Test e-mail",
          paragraphs: ["If you can read this, customer e-mail delivery works: verification links, password resets and support notices will reach your customers."],
        });
        await sendCustomerEmail(ctx.admin.email, "NOIZY CHEAT test email", text, html);
        await writeAudit(ctx.admin, "email.test_sent", ctx.admin.email);
        return { ok: true as const };
      } catch (error) {
        // Admins get the real, plain-language reason; customers only ever see a generic message.
        const hint = error instanceof EmailDeliveryError ? `${error.hint}${error.detail ? ` (Resend said: ${error.detail.slice(0, 160)})` : ""}` : "Sending failed. Check the server log line starting with [Email] NOT SENT.";
        throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: hint });
      }
    }),
  }),

  bans: router({
    list: recoveryProcedure.query(() => listBans()),
    add: recoveryProcedure
      .input(z.object({
        kind: z.enum(["ip", "email"]),
        value: z.string().min(3).max(320),
        reason: z.string().max(240).optional(),
        hours: z.number().int().min(1).max(24 * 365).nullable().optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        limitRecovery(ctx.admin.email.toLowerCase());
        const callerIp = (ctx.req.ip || ctx.req.socket.remoteAddress || "").replace("::ffff:", "");
        if (input.kind === "ip" && callerIp && input.value.trim().replace("::ffff:", "") === callerIp) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot ban your own IP address" });
        }
        if (input.kind === "email" && input.value.trim().toLowerCase() === ctx.admin.email.toLowerCase()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot ban your own e-mail address" });
        }
        try {
          const value = await addBan({ ...input, createdBy: ctx.admin.email });
          await writeAudit(ctx.admin, `ban.${input.kind}_added`, value);
          return { ok: true, value };
        } catch (error) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error instanceof Error ? error.message : "Could not add ban" });
        }
      }),
    remove: recoveryProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await removeBan(input.id);
        await writeAudit(ctx.admin, "ban.removed", String(input.id));
        return { ok: true };
      }),
  }),

  accounts: router({
    list: ownerProcedure.query(async ({ ctx }) => {
      const rows = await listAdminAccounts();
      const ownerEmail = ctx.admin.email.toLowerCase();
      const matchingOwner = rows.find(row => row.email.toLowerCase() === ownerEmail);
      if (matchingOwner) {
        matchingOwner.role = "owner";
        matchingOwner.active = true;
        matchingOwner.protected = true;
      } else if (ownerEmail) {
        rows.unshift({
          id: 0,
          email: ownerEmail,
          name: ctx.admin.name,
          role: "owner",
          active: true,
          protected: true,
          createdAt: new Date().toISOString(),
        });
      }
      return rows;
    }),
    add: ownerProcedure
      .input(z.object({ email: z.string().email().max(320), role: roleSchema, name: z.string().max(120).optional() }))
      .mutation(async ({ ctx, input }) => {
        if ((input.role === "owner" || input.role === "developer") && ctx.admin.role !== "owner") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only the owner can grant owner or developer access" });
        }
        if (input.email.trim().toLowerCase() === ctx.admin.email.toLowerCase()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot replace or reassign your own owner account" });
        }
        await addAdminAccount(input.email, input.role, input.name);
        return { ok: true };
      }),
    update: ownerProcedure
      .input(z.object({ email: z.string().email().max(320), role: roleSchema.optional(), active: z.boolean().optional() }))
      .mutation(async ({ ctx, input }) => {
        if (input.role && (input.role === "owner" || input.role === "developer") && ctx.admin.role !== "owner") {
          throw new TRPCError({ code: "FORBIDDEN", message: "Only the owner can grant owner or developer access" });
        }
        if (input.email.trim().toLowerCase() === ctx.admin.email.toLowerCase()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot change your own owner account" });
        }
        await updateAdminAccount(input.email, { role: input.role, active: input.active });
        return { ok: true };
      }),
    remove: ownerProcedure
      .input(z.object({ email: z.string().email().max(320) }))
      .mutation(async ({ ctx, input }) => {
        if (input.email.trim().toLowerCase() === ctx.admin.email.toLowerCase()) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "You cannot remove your own owner account" });
        }
        await removeAdminAccount(input.email);
        return { ok: true };
      }),
  }),

  upload: writerProcedure
    .input(z.object({ data: z.string().min(32).max(3_500_000) }))
    .mutation(async ({ input }) => {
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(input.data);
      if (!match) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Only JPG, PNG or WebP images are allowed" });
      }
      const mime = match[1];
      const encoded = match[2];
      if (encoded.length % 4 === 1) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid image data" });
      const buffer = Buffer.from(encoded, "base64");
      if (buffer.length > 2_000_000) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Image is too large (max 2 MB)" });
      }
      const validSignature = mime === "image/jpeg"
        ? buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
        : mime === "image/png"
          ? buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
      if (!validSignature) throw new TRPCError({ code: "BAD_REQUEST", message: "The image contents do not match the selected file type" });
      const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      const key = `uploads/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
      const { url } = await storagePutPublic(key, buffer, mime);
      return { url };
    }),

  uploadReviewVideo: writerProcedure
    .input(z.object({ data: z.string().min(32).max(MAX_REVIEW_VIDEO_DATA_URL_LENGTH) }))
    .mutation(async ({ input }) => {
      const video = parseReviewVideoDataUrl(input.data);
      if (!video) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a valid MP4 or WebM video no larger than 24 MB" });
      }
      const key = `reviews/${Date.now()}-${randomBytes(12).toString("hex")}.${video.ext}`;
      const { url } = await storagePutPublic(key, video.buffer, video.mime);
      return { url };
    }),

  uploadStoreAudio: writerProcedure
    .input(z.object({ data: z.string().min(32).max(MAX_STORE_AUDIO_DATA_URL_LENGTH) }))
    .mutation(async ({ input }) => {
      const audio = parseStoreAudioDataUrl(input.data);
      if (!audio) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a valid MP3, WAV or OGG audio file no larger than 5 MB" });
      }
      const key = `sounds/${Date.now()}-${randomBytes(12).toString("hex")}.${audio.ext}`;
      const { url } = await storagePutPublic(key, audio.buffer, audio.mime);
      return { url };
    }),

  backup: router({
    export: managerProcedure.query(async () => {
      const store = await getAdminData();
      return { noizyBackup: 2, exportedAt: new Date().toISOString(), store: { ...store, seo: store.settings.seo } };
    }),
    import: ownerProcedure
      .input(
        z.object({
          noizyBackup: z.literal(2),
          store: z.object({
            settings: settingsSchema,
            seo: seoBackupSchema,
            products: z.array(productRecordSchema).max(200),
            reviews: z.array(reviewSchema.extend({ id: z.string().min(1).max(64) })).max(200),
            faqs: z.array(faqSchema.extend({ id: z.string().min(1).max(64) })).max(200),
          }).superRefine((store, ctx) => {
            const checkUnique = (values: string[], path: string, label: string) => {
              if (new Set(values).size !== values.length) {
                ctx.addIssue({ code: "custom", message: `${label} must be unique in the backup`, path: [path] });
              }
            };
            checkUnique(store.products.map(item => item.id), "products", "Panel IDs");
            checkUnique(store.products.map(item => item.slug), "products", "Panel slugs");
            checkUnique(store.reviews.map(item => item.id), "reviews", "Review IDs");
            checkUnique(store.faqs.map(item => item.id), "faqs", "FAQ IDs");
          }),
        })
      )
      .mutation(async ({ input }) => {
        const { seo, ...rest } = input.store;
        // Backups made before SEO existed have no seo block; they get the defaults.
        const restoredSeo = normalizeSeo({ ...seo, products: seo?.products ?? {} } as Partial<SeoSettings>);
        await replaceStoreContent({ ...rest, settings: { ...rest.settings, walletEnabled: rest.settings.walletEnabled ?? false, walletPayments: rest.settings.walletPayments ?? DEFAULT_WALLET_PAYMENTS, seo: restoredSeo } });
        return { ok: true };
      }),
  }),
});

export function newId(prefix: string) {
  return makeId(prefix);
}
