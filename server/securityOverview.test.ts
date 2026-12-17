import { describe, expect, it } from "vitest";
import { buildSecurityOverview } from "./securityOverview";

describe("buildSecurityOverview", () => {
  it("reports configured integrations as booleans without returning secret values", () => {
    const summary = buildSecurityOverview({
      TURNSTILE_SECRET_KEY: "turnstile-secret-value",
      GOOGLE_CLIENT_ID: "client-id-value",
      GOOGLE_CLIENT_SECRET: "oauth-secret-value",
      RESEND_API_KEY: "re_test_secret_value",
      CUSTOMER_EMAIL_FROM: "NOIZY <support@example.com>",
      PUBLIC_ORIGIN: "https://example.com",
    });

    expect(summary.integrations.map(item => item.configured)).toEqual([true, true, true]);
    expect(JSON.stringify(summary)).not.toContain("secret-value");
    expect(JSON.stringify(summary)).not.toContain("client-id-value");
  });

  it("does not claim persistent attack monitoring or archive tools are connected", () => {
    const summary = buildSecurityOverview({});
    expect(summary.monitoring.persistedAttackEvents).toBe(false);
    expect(summary.monitoring.archiveProjectsConnected).toBe(0);
    expect(summary.protectionLayers.find(layer => layer.id === "rate-limits")?.state).toBe("limited");
    expect(summary.protectionLayers.find(layer => layer.id === "attack-log")?.state).toBe("not_configured");
  });
});
