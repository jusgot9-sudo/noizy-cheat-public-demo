import { describe, expect, it } from "vitest";
import { passwordStrength } from "../shared/password";
import { passwordHash, verifyPassword } from "./customerSecurity";

describe("password strength", () => {
  it("blocks low passwords", () => {
    for (const p of ["", "abc", "12345", "123456", "password", "aaaaaa", "abcdef", "kasunk", "Kasun1234"])
      expect(passwordStrength(p).allowed, p).toBe(false);
  });
  it("accepts balanced and good passwords with at least 10 characters", () => {
    expect(passwordStrength("kasun12345").level).toBe("balanced");
    expect(passwordStrength("kasunkasun").allowed).toBe(true);
    expect(passwordStrength("Kasun@123456").level).toBe("good");
  });
  it("keeps the server hashing minimum at 10 and rejects weaker passwords", async () => {
    await expect(passwordHash("Kasun1234")).rejects.toThrow(/between 10 and 256/);
    expect(passwordStrength("Kasun12345").allowed).toBe(true);
    const a = await passwordHash("Kasun12345");
    expect(await verifyPassword("Kasun12345", a.salt, a.hash)).toBe(true);
    await expect(passwordHash("1234567890")).rejects.toThrow(/weak/i);
    await expect(passwordHash("ab1")).rejects.toThrow();
  });
});
