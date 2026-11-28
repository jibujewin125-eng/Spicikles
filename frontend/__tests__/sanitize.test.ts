import { describe, expect, it } from "vitest";
import { sanitize, sanitizeUrl } from "@/lib/sanitize";

describe("sanitize", () => {
  it("escapes HTML special characters", () => {
    expect(sanitize('<script>alert("x")</script>')).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
  });

  it("does not double-encode already escaped entities", () => {
    expect(sanitize("&amp; &lt; &#x27;")).toBe("&amp; &lt; &#x27;");
  });

  it("handles empty input", () => {
    expect(sanitize(null)).toBe("");
    expect(sanitize(undefined)).toBe("");
  });
});

describe("sanitizeUrl", () => {
  it("resolves relative upload paths against the configured backend origin", () => {
    const url = sanitizeUrl("/uploads/avatars/user.jpg");
    expect(url).toMatch(/^https?:\/\//);
    expect(url).toMatch(/\/uploads\/avatars\/user\.jpg$/);
  });

  it("passes through absolute https and data URLs", () => {
    expect(sanitizeUrl("https://example.com/a.png")).toBe("https://example.com/a.png");
    expect(sanitizeUrl("data:image/png;base64,AAA")).toBe("data:image/png;base64,AAA");
  });

  it("rejects javascript and protocol-relative URLs", () => {
    expect(sanitizeUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeUrl("//evil.example/a.png")).toBe("");
  });
});
