import { describe, expect, it } from "vitest";
import { isBotUserAgent, isDuplicateVisit, shouldLogVisit } from "./visitLog";

const req = (path: string, accept = "text/html,application/xhtml+xml", method = "GET") => ({ method, path, headers: { accept } });

describe("visit logging rules", () => {
  it("logs page loads only", () => {
    expect(shouldLogVisit(req("/"))).toBe(true);
    expect(shouldLogVisit(req("/product/phantom"))).toBe(true);
    expect(shouldLogVisit(req("/api/trpc/store.get"))).toBe(false);
    expect(shouldLogVisit(req("/assets/index-abc.js", "*/*"))).toBe(false);
    expect(shouldLogVisit(req("/favicon.ico"))).toBe(false);
    expect(shouldLogVisit(req("/", "text/html", "POST"))).toBe(false);
    expect(shouldLogVisit(req("/", "application/json"))).toBe(false);
  });
  it("recognises bots and empty user agents", () => {
    expect(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBotUserAgent("")).toBe(true);
    expect(isBotUserAgent("Mozilla/5.0 (Linux; Android 14) Chrome/126 Mobile Safari/537.36")).toBe(false);
  });
  it("collapses repeat loads of the same page by the same IP inside 5 minutes", () => {
    const t = 5_000_000;
    expect(isDuplicateVisit("203.0.113.9", "/x", t)).toBe(false);
    expect(isDuplicateVisit("203.0.113.9", "/x", t + 60_000)).toBe(true);
    expect(isDuplicateVisit("203.0.113.10", "/x", t + 60_000)).toBe(false);
    expect(isDuplicateVisit("203.0.113.9", "/x", t + 301_000)).toBe(false);
  });
});
