import { describe, expect, it } from "vitest";
import { getPageLabel, isIdentifierSegment } from "@/lib/pageLabels";

const BID_ID = "a4f6f98a9659462d91f86a06b7d66820";
const UUID = "a4f6f98a-9659-462d-91f8-6a06b7d66820";

describe("getPageLabel", () => {
  it("never returns an identifier segment", () => {
    expect(getPageLabel(`/en/product/${BID_ID}`, "en")).toBe("Listing");
    expect(getPageLabel(`/en/product/${UUID}`, "en")).toBe("Listing");
    expect(getPageLabel(`/en/messages/inbox/${UUID}`, "en")).toBe("Conversation");
    expect(getPageLabel(`/en/traders/${UUID}`, "en")).toBe("Trader");
  });

  it("labels known routes", () => {
    expect(getPageLabel("/en/calculator", "en")).toBe("Profit Analyzer");
    expect(getPageLabel("/en/marketplace", "en")).toBe("Marketplace");
    expect(getPageLabel("/en/settings", "en")).toBe("Settings");
    expect(getPageLabel("/en/find-farmers", "en")).toBe("Find farmers");
  });

  it("humanises unknown word-like routes and hides everything else", () => {
    expect(getPageLabel("/en/some-new-page", "en")).toBe("Some New Page");
    expect(getPageLabel("/en/a1b2c3d4e5f6a7b8c9d0", "en")).toBe("");
    expect(getPageLabel("/en", "en")).toBe("");
    expect(getPageLabel("/", "en")).toBe("");
  });

  it("works without a locale prefix", () => {
    expect(getPageLabel(`/product/${BID_ID}`)).toBe("Listing");
    expect(getPageLabel("/legal/privacy")).toBe("Privacy");
  });

  it("identifies opaque segments", () => {
    expect(isIdentifierSegment(BID_ID)).toBe(true);
    expect(isIdentifierSegment(UUID)).toBe(true);
    expect(isIdentifierSegment("marketplace")).toBe(false);
    expect(isIdentifierSegment("find-farmers")).toBe(false);
  });
});
