import { describe, expect, it } from "vitest";
import { normalizeSectionOrder } from "./store";
import { HOME_SECTION_KEYS } from "../shared/store";

describe("normalizeSectionOrder", () => {
  it("keeps the admin's order and appends anything missing", () => {
    expect(normalizeSectionOrder(["faq", "hero"])).toEqual(["faq", "hero", "catalog", "freePanels", "benefits", "reviews", "contact"]);
  });
  it("drops unknown and duplicate keys, and handles old settings with no order", () => {
    expect(normalizeSectionOrder(["hero", "hero", "bogus", "contact"])).toEqual(["hero", "contact", "catalog", "freePanels", "benefits", "reviews", "faq"]);
    expect(normalizeSectionOrder(undefined)).toEqual([...HOME_SECTION_KEYS]);
  });
});
