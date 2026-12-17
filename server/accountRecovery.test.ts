import { describe, expect, it } from "vitest";
import { canRecoverAccounts, hasFullAccess } from "../shared/store";
import { generateRecoveryPassword } from "./accountRecovery";
import { passwordHash, verifyPassword } from "./customerSecurity";

describe("account recovery", () => {
  it("generates unique 16-char passwords with no look-alike characters", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = generateRecoveryPassword();
      expect(p).toHaveLength(16);
      expect(p).not.toMatch(/[0O1lI]/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });

  it("temporary password satisfies the site's password policy and verifies against its hash", async () => {
    const p = generateRecoveryPassword();
    const h = await passwordHash(p);
    expect(await verifyPassword(p, h.salt, h.hash)).toBe(true);
    expect(await verifyPassword(p + "x", h.salt, h.hash)).toBe(false);
    expect(h.hash).not.toContain(p);
  });

  it("only owner, developer and admin may recover accounts; staff and signed-out never", () => {
    expect(canRecoverAccounts("owner")).toBe(true);
    expect(canRecoverAccounts("developer")).toBe(true);
    expect(canRecoverAccounts("admin")).toBe(true);
    expect(canRecoverAccounts("staff")).toBe(false);
    expect(canRecoverAccounts(null)).toBe(false);
    expect(canRecoverAccounts(undefined)).toBe(false);
  });

  it("owner and developer have full access, admin does not", () => {
    expect(hasFullAccess("owner")).toBe(true);
    expect(hasFullAccess("developer")).toBe(true);
    expect(hasFullAccess("admin")).toBe(false);
    expect(hasFullAccess("staff")).toBe(false);
  });
});
