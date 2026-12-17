import { afterEach, describe, expect, it, vi } from "vitest";
import { EmailDeliveryError, emailConfigProblems, releaseEmailCooldown, sendCustomerEmail, takeEmailCooldown } from "./customerSecurity";
import { deleteAccountContent, renderEmail, verifyEmailContent } from "./emailTemplates";

describe("emailConfigProblems", () => {
  it("is empty for a verified own-domain sender", () => {
    expect(emailConfigProblems({ RESEND_API_KEY: "re_abc", CUSTOMER_EMAIL_FROM: "NOIZY CHEAT <support@noizycheat.store>", PUBLIC_ORIGIN: "https://noizycheat.store" } as any)).toEqual([]);
  });
  it("explains a missing key and sender in plain language", () => {
    const problems = emailConfigProblems({} as any);
    expect(problems.some(p => p.startsWith("RESEND_API_KEY is not set"))).toBe(true);
    expect(problems.some(p => p.startsWith("CUSTOMER_EMAIL_FROM is not set"))).toBe(true);
  });
  it("flags free-mail senders such as Gmail", () => {
    const problems = emailConfigProblems({ RESEND_API_KEY: "re_abc", CUSTOMER_EMAIL_FROM: "Shop <someone@gmail.com>", PUBLIC_ORIGIN: "https://x.lk" } as any);
    expect(problems.join(" ")).toMatch(/gmail\.com/);
  });
  it("flags the resend.dev test sender", () => {
    expect(emailConfigProblems({ RESEND_API_KEY: "re_abc", CUSTOMER_EMAIL_FROM: "onboarding@resend.dev", PUBLIC_ORIGIN: "https://x.lk" } as any).join(" ")).toMatch(/resend\.dev/);
  });
});

describe("sendCustomerEmail", () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  const env = () => { process.env.RESEND_API_KEY = "re_test"; process.env.CUSTOMER_EMAIL_FROM = "A <a@own.lk>"; };

  it("reports not_configured without calling the network", async () => {
    delete process.env.RESEND_API_KEY; delete process.env.CUSTOMER_EMAIL_FROM;
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendCustomerEmail("a@b.co", "s", "t")).rejects.toMatchObject({ reason: "not_configured" });
  });
  it("classifies an unverified sender domain and does not retry it", async () => {
    env(); vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(new Response("The own.lk domain is not verified.", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(sendCustomerEmail("a@b.co", "s", "t")).rejects.toMatchObject({ reason: "domain_not_verified" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("retries a temporary provider error and then succeeds, reusing one idempotency key", async () => {
    env(); vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("oops", { status: 503 }))
      .mockResolvedValueOnce(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(sendCustomerEmail("a@b.co", "s", "t")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const keys = fetchMock.mock.calls.map(call => (call[1] as any).headers["idempotency-key"]);
    expect(keys[0]).toBe(keys[1]);
  });
  it("errors keep the generic public message", () => {
    expect(new EmailDeliveryError("network", "x").message).toMatch(/unavailable/);
  });
});

describe("cooldown release", () => {
  it("lets a person retry at once after OUR send failure", () => {
    const t0 = 9_000_000;
    expect(takeEmailCooldown("rel", "q@w.co", 60, t0)).toBe(0);
    releaseEmailCooldown("rel", "Q@w.co");
    expect(takeEmailCooldown("rel", "q@w.co", 60, t0 + 1000)).toBe(0);
  });
});

describe("email templates", () => {
  it("escapes HTML and keeps a plain-text twin with the link", () => {
    const { html, text } = renderEmail(verifyEmailContent("https://x.lk/account?verify=a&b=<script>"));
    expect(html).not.toContain("<script>");
    expect(text).toContain("https://x.lk/account?verify=a&b=<script>");
  });
  it("shows the deletion code in both versions", () => {
    const { html, text } = renderEmail(deleteAccountContent("123456"));
    expect(html).toContain("123456");
    expect(text).toContain("Code: 123456");
  });
});
