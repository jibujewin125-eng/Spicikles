import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- test stub only
  default: ({ alt, ...props }: any) => <img alt={alt} {...props} />,
}));

import { BrandLogo } from "@/components/ui/BrandLogo";

/**
 * The painted "i" is a dotless U+0131 plus a positioned amber square, so the
 * raw textContent is "Spiciıkles". The name a screen reader announces is the
 * text with aria-hidden subtrees removed, which must be the real spelling.
 */
function accessibleName(container: HTMLElement): string {
  const clone = container.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove());
  return clone.textContent ?? "";
}

function dotEl(container: HTMLElement): HTMLElement {
  return container.querySelector('[aria-hidden="true"] > span[style]') as HTMLElement;
}

/** Direct text nodes of an element, ignoring nested element children. */
function ownText(el: Element): string {
  return Array.from(el.childNodes)
    .filter((n) => n.nodeType === 3)
    .map((n) => n.textContent ?? "")
    .join("");
}

describe("BrandLogo", () => {
  it("reads as 'Spicikles' — no dropped letters", () => {
    const { container } = render(<BrandLogo />);
    expect(accessibleName(container).replace(/\s+/g, "")).toBe("Spicikles");
  });

  it("keeps the 'c' before the accented i", () => {
    const { container } = render(<BrandLogo />);
    // The regression this guards: "Sp" + dotless i + "kles" spelled "Spikles".
    expect(accessibleName(container)).toContain("Spic");
  });

  it("paints a dotless stem and keeps the real 'i' for screen readers", () => {
    const { container } = render(<BrandLogo />);
    const wordmark = container.querySelector(".font-display")!;

    // The only ASCII "i" in the tree must be the visually-hidden one.
    expect(wordmark.querySelector(".sr-only")?.textContent).toBe("i");

    // The painted stem is dotless U+0131, with the accent as a sibling element.
    const painted = wordmark.querySelector('[aria-hidden="true"]')!;
    expect(ownText(painted)).toBe("ı");
  });

  it("renders the accent as a square, not a circle", () => {
    const { container } = render(<BrandLogo />);
    const dot = container.querySelector('[aria-hidden="true"] > span[style]');
    expect(dot).toBeTruthy();
    expect(dot?.className).not.toContain("rounded-full");
    // Square: width and height must match.
    const width = (dot as HTMLElement).style.width;
    const height = (dot as HTMLElement).style.height;
    expect(width).toBe(height);
  });

  it("scales the accent with the requested size", () => {
    const small = render(<BrandLogo size={24} />).container;
    const large = render(<BrandLogo size={48} />).container;
    const px = (c: HTMLElement) => parseFloat(dotEl(c).style.width);
    expect(px(large)).toBeGreaterThan(px(small));
  });

  it("uses the dot colour sampled from the logo artwork", () => {
    // spicikles_logo.json -> group "Dot Orange" fill [0.9595, 0.6953, 0.251]
    const { container } = render(<BrandLogo />);
    const dotEl = container.querySelector('[aria-hidden="true"] > span[style]') as HTMLElement;
    // jsdom normalises hex to rgb(); compare the channels.
    expect(dotEl.style.backgroundColor).toBe("rgb(245, 177, 64)");
  });

  it("sizes the accent to ~0.16em, matching the artwork proportion", () => {
    // Artwork: dot 30.4 tall vs a 94.9-unit "i" stem = 0.32 x x-height.
    const { container } = render(<BrandLogo size={32} />);
    const dotEl = container.querySelector('[aria-hidden="true"] > span[style]') as HTMLElement;
    const fontSize = 32 * 0.95;
    expect(parseFloat(dotEl.style.width) / fontSize).toBeCloseTo(0.16, 2);
  });

  it("keeps the dot centred over the stem", () => {
    const { container } = render(<BrandLogo />);
    // Scope to the wordmark: the symbol <Image> is also aria-hidden.
    const wordmark = container.querySelector(".font-display")!;
    const stem = wordmark.querySelector('[aria-hidden="true"]') as HTMLElement;
    const dotEl = stem.querySelector("span[style]") as HTMLElement;
    expect(stem.className).toContain("relative");
    expect(dotEl.className).toContain("left-1/2");
    expect(dotEl.className).toContain("-translate-x-1/2");
  });

  it("wordmark variant omits the symbol image", () => {
    const { container } = render(<BrandLogo variant="wordmark" />);
    expect(container.querySelector("img")).toBeNull();
    expect(accessibleName(container).replace(/\s+/g, "")).toBe("Spicikles");
  });

  it("symbol variant omits the wordmark", () => {
    const { container } = render(<BrandLogo variant="symbol" />);
    expect(container.querySelector("img")).toBeTruthy();
    expect(container.querySelector(".font-display")).toBeNull();
  });
});
