import { describe, expect, it } from "vitest";
import {
  DEFAULT_WALLET_PAYMENTS,
  formatLkr,
  lkrToCents,
  normalizeWalletPayments,
  topupBounds,
  topupReferenceKey,
  usableWalletMethods,
  validateTopupAmount,
} from "../shared/wallet";

describe("wallet money helpers", () => {
  it("stores whole rupees as integer cents and formats them back", () => {
    expect(lkrToCents(2500)).toBe(250000);
    expect(Number.isInteger(lkrToCents(19.99))).toBe(true);
    expect(formatLkr(250000)).toBe("LKR 2,500");
  });
  it("normalizes old settings that have no wallet payments", () => {
    expect(normalizeWalletPayments(undefined)).toEqual(DEFAULT_WALLET_PAYMENTS);
    const partial = normalizeWalletPayments({ bank: { enabled: true, bankName: "BOC", accountName: "N", accountNumber: "1", branch: "", note: "" } } as any);
    expect(partial.paypal.enabled).toBe(false);
    expect(partial.bank.bankName).toBe("BOC");
  });
});

describe("usableWalletMethods", () => {
  it("lists a method only when it is on AND has the details customers need", () => {
    const base = normalizeWalletPayments(undefined);
    expect(usableWalletMethods(base)).toEqual([]);
    expect(usableWalletMethods({ ...base, bank: { ...base.bank, enabled: true } })).toEqual([]);
    const ready = {
      ...base,
      bank: { ...base.bank, enabled: true, accountName: "NOIZY", accountNumber: "123" },
      googlePay: { ...base.googlePay, enabled: true, payTo: "0770000000" },
      paypal: { ...base.paypal, enabled: true, link: "https://paypal.me/noizy" },
    };
    expect(usableWalletMethods(ready)).toEqual(["bank_transfer", "google_pay", "paypal"]);
    expect(usableWalletMethods({ ...ready, googlePay: { ...ready.googlePay, enabled: false } })).toEqual(["bank_transfer", "paypal"]);
  });
});

describe("top-up amount rules", () => {
  const payments = { ...DEFAULT_WALLET_PAYMENTS, minTopupLkr: 500, maxTopupLkr: 50_000 };
  it("accepts whole amounts inside the limits and rejects the rest", () => {
    expect(validateTopupAmount(500, payments)).toBeNull();
    expect(validateTopupAmount(50_000, payments)).toBeNull();
    expect(validateTopupAmount(499, payments)).toMatch(/minimum/);
    expect(validateTopupAmount(50_001, payments)).toMatch(/maximum/);
    expect(validateTopupAmount(1000.5, payments)).toMatch(/whole/);
  });
  it("never lets the owner raise the maximum above the hard cap", () => {
    expect(topupBounds({ ...payments, maxTopupLkr: 99_999_999 }).max).toBe(500_000);
  });
});

describe("topupReferenceKey", () => {
  it("normalises case and punctuation so one payment cannot be claimed twice", () => {
    expect(topupReferenceKey("bank_transfer", "ab-12 34")).toBe(topupReferenceKey("bank_transfer", "AB1234"));
  });
  it("keeps methods apart and ignores references that are too short", () => {
    expect(topupReferenceKey("paypal", "AB1234")).not.toBe(topupReferenceKey("google_pay", "AB1234"));
    expect(topupReferenceKey("paypal", "x")).toBeNull();
  });
});
