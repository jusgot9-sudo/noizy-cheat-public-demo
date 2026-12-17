/**
 * Wallet shared types and money helpers.
 * Money is stored as whole LKR cents (integers) everywhere; the UI works in whole rupees.
 */

export const WALLET_METHODS = ["bank_transfer", "google_pay", "paypal"] as const;
export type WalletMethod = (typeof WALLET_METHODS)[number];

export const WALLET_METHOD_LABEL: Record<WalletMethod, string> = {
  bank_transfer: "Bank account transfer",
  google_pay: "Google Pay",
  paypal: "PayPal",
};

export const TOPUP_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type TopupStatus = (typeof TOPUP_STATUSES)[number];

/** Hard safety caps, independent of what the owner configures. */
export const WALLET_HARD_MAX_TOPUP_LKR = 500_000;
export const WALLET_HARD_MAX_BALANCE_LKR = 1_000_000;
export const WALLET_MAX_PENDING_TOPUPS = 3;

export type WalletPaymentSettings = {
  minTopupLkr: number;
  maxTopupLkr: number;
  bank: { enabled: boolean; bankName: string; accountName: string; accountNumber: string; branch: string; note: string };
  googlePay: { enabled: boolean; payTo: string; accountName: string; note: string };
  paypal: { enabled: boolean; email: string; link: string; note: string };
};

export const DEFAULT_WALLET_PAYMENTS: WalletPaymentSettings = {
  minTopupLkr: 500,
  maxTopupLkr: 50_000,
  bank: { enabled: false, bankName: "", accountName: "", accountNumber: "", branch: "", note: "" },
  googlePay: { enabled: false, payTo: "", accountName: "", note: "" },
  paypal: { enabled: false, email: "", link: "", note: "" },
};

/** Fill any missing piece of a stored value (older backups have none). */
export function normalizeWalletPayments(input: Partial<WalletPaymentSettings> | null | undefined): WalletPaymentSettings {
  const d = DEFAULT_WALLET_PAYMENTS;
  return {
    minTopupLkr: input?.minTopupLkr ?? d.minTopupLkr,
    maxTopupLkr: input?.maxTopupLkr ?? d.maxTopupLkr,
    bank: { ...d.bank, ...(input?.bank || {}) },
    googlePay: { ...d.googlePay, ...(input?.googlePay || {}) },
    paypal: { ...d.paypal, ...(input?.paypal || {}) },
  };
}

/**
 * Methods customers can actually use to top up. By owner's decision the store only takes manual bank
 * transfers (a human checks the receipt before crediting) — Google Pay and PayPal are kept in the data
 * model and the admin screen for later, but are never offered to customers even if switched on.
 */
export function usableWalletMethods(payments: WalletPaymentSettings): WalletMethod[] {
  const out: WalletMethod[] = [];
  if (payments.bank.enabled && payments.bank.accountNumber.trim() && payments.bank.accountName.trim()) out.push("bank_transfer");
  return out;
}

export const lkrToCents = (lkr: number) => Math.round(lkr * 100);
export const centsToLkr = (cents: number) => cents / 100;
export function formatLkr(cents: number): string {
  const lkr = cents / 100;
  return `LKR ${lkr.toLocaleString("en-LK", { minimumFractionDigits: Number.isInteger(lkr) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** Effective top-up bounds: owner limits, clamped by the hard cap. */
export function topupBounds(payments: WalletPaymentSettings) {
  const min = Math.max(1, Math.floor(payments.minTopupLkr));
  const max = Math.min(WALLET_HARD_MAX_TOPUP_LKR, Math.max(min, Math.floor(payments.maxTopupLkr)));
  return { min, max };
}

export function validateTopupAmount(amountLkr: number, payments: WalletPaymentSettings): string | null {
  if (!Number.isInteger(amountLkr)) return "Enter a whole number of rupees.";
  const { min, max } = topupBounds(payments);
  if (amountLkr < min) return `The minimum top-up is ${formatLkr(lkrToCents(min))}.`;
  if (amountLkr > max) return `The maximum top-up is ${formatLkr(lkrToCents(max))}.`;
  return null;
}

/**
 * Normalised key used to stop the same bank/PayPal/GPay reference being claimed twice
 * (even by different customers). Empty reference → no key.
 */
export function topupReferenceKey(method: WalletMethod, reference: string): string | null {
  const clean = reference.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length < 4) return null;
  return `${method}:${clean}`.slice(0, 120);
}
