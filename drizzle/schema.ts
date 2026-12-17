import {
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import type {
  Benefit,
  FaqRecord,
  PackageOption,
  ProductRecord,
  ReviewRecord,
  StoreSettings,
} from "../shared/store";

/**
 * Core user table backing the Manus OAuth flow.
 * Admin permissions are resolved from `admins` below (plus the project owner).
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** Approved admin accounts, matched by the Manus sign-in email. */
export const admins = mysqlTable("admins", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: varchar("name", { length: 120 }),
  role: mysqlEnum("role", ["owner", "developer", "admin", "staff"]).default("staff").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type AdminRow = typeof admins.$inferSelect;

/** Append-only record of sensitive admin actions (account recovery etc.). Never stores secrets. */
export const adminAuditLog = mysqlTable("admin_audit_log", {
  id: int("id").autoincrement().primaryKey(),
  actorEmail: varchar("actorEmail", { length: 320 }).notNull(),
  actorRole: varchar("actorRole", { length: 20 }).notNull(),
  action: varchar("action", { length: 64 }).notNull(),
  target: varchar("target", { length: 320 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

/** Customer identities and sessions are isolated from platform/admin users. */
export const customerAccounts = mysqlTable("customer_accounts", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: varchar("name", { length: 120 }),
  age: int("age"),
  passwordSalt: varchar("passwordSalt", { length: 64 }),
  passwordHash: varchar("passwordHash", { length: 128 }),
  emailVerifiedAt: timestamp("emailVerifiedAt"),
  profileCompletedAt: timestamp("profileCompletedAt"),
  googleSub: varchar("googleSub", { length: 255 }).unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type CustomerAccount = typeof customerAccounts.$inferSelect;
export const customerSessions = mysqlTable("customer_sessions", {
  id: int("id").autoincrement().primaryKey(), customerId: int("customerId").notNull(),
  tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(), csrfHash: varchar("csrfHash", { length: 64 }).notNull(),
  expiresAt: timestamp("expiresAt").notNull(), createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const customerEmailCodes = mysqlTable("customer_email_codes", {
  id: int("id").autoincrement().primaryKey(), customerId: int("customerId").notNull(),
  purpose: mysqlEnum("purpose", ["verify", "delete"]).notNull(), codeHash: varchar("codeHash", { length: 64 }).notNull(),
  attempts: int("attempts").default(0).notNull(), expiresAt: timestamp("expiresAt").notNull(), createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const customerTickets = mysqlTable("customer_tickets", {
  id: int("id").autoincrement().primaryKey(), customerId: int("customerId").notNull(), subject: varchar("subject", { length: 180 }).notNull(),
  status: mysqlEnum("status", ["open", "closed"]).default("open").notNull(), createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export const customerTicketMessages = mysqlTable("customer_ticket_messages", {
  id: int("id").autoincrement().primaryKey(), ticketId: int("ticketId").notNull(),
  senderType: mysqlEnum("senderType", ["customer", "admin"]).notNull(), senderId: int("senderId").notNull(),
  body: text("body").notNull(), createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const customerTicketAttachments = mysqlTable("customer_ticket_attachments", {
  id: int("id").autoincrement().primaryKey(), messageId: int("messageId").notNull(), objectKey: varchar("objectKey", { length: 512 }).notNull(),
  filename: varchar("filename", { length: 180 }).notNull(), mimeType: varchar("mimeType", { length: 100 }).notNull(),
  byteSize: int("byteSize").notNull(), createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export const customerTicketReads = mysqlTable("customer_ticket_reads", {
  id: int("id").autoincrement().primaryKey(), ticketId: int("ticketId").notNull(),
  readerType: mysqlEnum("readerType", ["customer", "admin"]).notNull(), readerId: int("readerId").notNull(),
  lastReadAt: timestamp("lastReadAt").defaultNow().notNull(),
});

export const products = mysqlTable("products", {
  id: varchar("id", { length: 64 }).primaryKey(),
  slug: varchar("slug", { length: 140 }).notNull(),
  name: varchar("name", { length: 140 }).notNull(),
  tag: varchar("tag", { length: 60 }).notNull(),
  description: text("description").notNull(),
  compatibility: varchar("compatibility", { length: 140 }).default("").notNull(),
  detail: text("detail"),
  reviewVideoUrl: varchar("reviewVideoUrl", { length: 2048 }).default("").notNull(),
  imageUrl: varchar("imageUrl", { length: 1024 }).default("").notNull(),
  gallery: json("gallery").$type<string[]>().notNull(),
  packages: json("packages").$type<PackageOption[]>().notNull(),
  featured: boolean("featured").default(false).notNull(),
  hidden: boolean("hidden").default(false).notNull(),
  inStock: boolean("inStock").default(true).notNull(),
  availability: varchar("availability", { length: 16 }).default("online").notNull(),
  sort: int("sort").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ProductRow = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;
export type { ProductRecord };

/** Single-row JSON document with every editable storefront setting. */
export const storeSettings = mysqlTable("store_settings", {
  id: int("id").primaryKey(),
  data: json("data").$type<StoreSettings>().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type { Benefit, StoreSettings };

export const reviews = mysqlTable("reviews", {
  id: varchar("id", { length: 64 }).primaryKey(),
  author: varchar("author", { length: 80 }).notNull(),
  productName: varchar("productName", { length: 140 }).notNull(),
  body: text("body").notNull(),
  stars: int("stars").default(5).notNull(),
  hidden: boolean("hidden").default(false).notNull(),
  sort: int("sort").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ReviewRow = typeof reviews.$inferSelect;
export type { ReviewRecord };

export const faqs = mysqlTable("faqs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  hidden: boolean("hidden").default(false).notNull(),
  sort: int("sort").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type FaqRow = typeof faqs.$inferSelect;
export type { FaqRecord };

export const orders = mysqlTable("orders", {
  id: varchar("id", { length: 64 }).primaryKey(),
  productId: varchar("productId", { length: 64 }).notNull(),
  productName: varchar("productName", { length: 140 }).notNull(),
  packageLabel: varchar("packageLabel", { length: 80 }).notNull(),
  price: int("price").default(0).notNull(),
  status: mysqlEnum("status", ["new", "contacted", "done"]).default("new").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type OrderRow = typeof orders.$inferSelect;

/** Blocked IP addresses and e-mail addresses. Enforced server-side on every request / sign-in. */
export const accessBans = mysqlTable("access_bans", {
  id: int("id").autoincrement().primaryKey(),
  kind: mysqlEnum("kind", ["ip", "email"]).notNull(),
  value: varchar("value", { length: 320 }).notNull(),
  reason: varchar("reason", { length: 240 }),
  createdBy: varchar("createdBy", { length: 320 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  expiresAt: timestamp("expiresAt"),
});

/** One row per page load of the website (real client IP as seen by the server). Pruned after 90 days. */
export const siteVisits = mysqlTable(
  "site_visits",
  {
    id: int("id").autoincrement().primaryKey(),
    ip: varchar("ip", { length: 45 }).notNull(),
    path: varchar("path", { length: 300 }).notNull(),
    userAgent: varchar("userAgent", { length: 300 }),
    referrer: varchar("referrer", { length: 300 }),
    country: varchar("country", { length: 8 }),
    isBot: boolean("isBot").notNull().default(false),
    visitedAt: timestamp("visitedAt").defaultNow().notNull(),
  },
  table => ({
    visitedAtIdx: index("site_visits_visitedAt_idx").on(table.visitedAt),
    ipIdx: index("site_visits_ip_idx").on(table.ip),
  })
);

/** Which enforcement kits (node, nextjs, php, csharp, cpp) last pulled the IP ban feed, so the admin panel shows real status. */
export const securityAgents = mysqlTable("security_agents", {
  platform: varchar("platform", { length: 16 }).primaryKey(),
  pulls: int("pulls").notNull().default(0),
  lastIp: varchar("lastIp", { length: 45 }),
  lastSeenAt: timestamp("lastSeenAt").defaultNow().notNull(),
});

/**
 * Customer wallet. Amounts are integer cents of LKR to avoid floating-point money.
 * Balances only change inside a database transaction (see server/wallet.ts).
 */
export const walletAccounts = mysqlTable("wallet_accounts", {
  customerId: int("customerId").primaryKey(),
  balanceCents: int("balanceCents").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const walletTransactions = mysqlTable("wallet_transactions", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  kind: mysqlEnum("kind", ["credit", "debit"]).notNull(),
  amountCents: int("amountCents").notNull(),
  reference: varchar("reference", { length: 120 }).default("").notNull(),
  /** Set when this credit came from an approved top-up. UNIQUE: a top-up can credit only once. */
  topupId: int("topupId"),
  balanceAfterCents: int("balanceAfterCents").default(0).notNull(),
  actor: varchar("actor", { length: 320 }).default("").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  topupUnique: uniqueIndex("wallet_transactions_topupId_unique").on(table.topupId),
  customerIdx: index("wallet_transactions_customer_idx").on(table.customerId, table.id),
}));

export const walletTopups = mysqlTable("wallet_topups", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  method: mysqlEnum("method", ["bank_transfer", "google_pay", "paypal"]).notNull(),
  amountCents: int("amountCents").notNull(),
  /** What the customer typed: bank reference, GPay transaction id, PayPal transaction id. */
  reference: varchar("reference", { length: 120 }).default("").notNull(),
  /** Normalised reference, UNIQUE, so the same payment cannot be claimed twice. */
  referenceKey: varchar("referenceKey", { length: 120 }),
  note: varchar("note", { length: 300 }).default("").notNull(),
  receiptKey: varchar("receiptKey", { length: 300 }),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "cancelled"]).default("pending").notNull(),
  reviewedBy: varchar("reviewedBy", { length: 320 }),
  reviewNote: varchar("reviewNote", { length: 300 }),
  reviewedAt: timestamp("reviewedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
}, table => ({
  referenceUnique: uniqueIndex("wallet_topups_referenceKey_unique").on(table.referenceKey),
  statusIdx: index("wallet_topups_status_idx").on(table.status, table.id),
  customerIdx: index("wallet_topups_customer_idx").on(table.customerId, table.id),
}));
