import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";

import { BrandLogo } from "@/components/ui/BrandLogo";
import SpiciklesLogo, {
  CANVAS_BOX,
  ICON_BOX,
  LOCKUP_BOX,
  WORDMARK_BOX,
} from "@/components/SpiciklesLogo";

/**
 * The `Spicikles` name a screen reader announces must come from the artwork
 * svg itself (`role="img"` + `aria-label` + `<title>`), because the brand is
 * a single vector object now — there is no live-text wordmark to read.
 */
function accessibleSvg(container: HTMLElement): SVGSVGElement {
  const svg = container.querySelector("svg[aria-label='Spicikles']") as SVGSVGElement | null;
  expect(svg, "brand svg with aria-label 'Spicikles'").toBeTruthy();
  return svg as SVGSVGElement;
}

describe("BrandLogo (brand master adapter)", () => {
  it("renders the artwork svg with the accessible brand name", () => {
    const { container } = render(<BrandLogo />);
    const svg = accessibleSvg(container);
    expect((svg.querySelector("title")?.textContent ?? "").trim()).toBe("Spicikles");
  });

  it("carries no raster <img> — the brand is inline vector", () => {
    // The old logo was a PNG + live text; the master embeds everything.
    const { container } = render(<BrandLogo />);
    expect(container.querySelector("img")).toBeNull();
  });

  it("full variant uses the lockup crop", () => {
    const { container } = render(<BrandLogo variant="full" />);
    expect(accessibleSvg(container).getAttribute("viewBox")).toBe(LOCKUP_BOX);
  });

  it("symbol variant uses the icon crop (square slots)", () => {
    const { container } = render(<BrandLogo variant="symbol" />);
    expect(accessibleSvg(container).getAttribute("viewBox")).toBe(ICON_BOX);
  });

  it("wordmark variant uses the wordmark crop", () => {
    const { container } = render(<BrandLogo variant="wordmark" />);
    expect(accessibleSvg(container).getAttribute("viewBox")).toBe(WORDMARK_BOX);
  });

  it("size drives the artwork height", () => {
    const small = render(<BrandLogo size={24} />).container;
    const large = render(<BrandLogo size={48} />).container;
    // jsdom has no SVGAnimatedLength — assert the attribute the master binds.
    expect(accessibleSvg(small).getAttribute("height")).toBe("24");
    expect(accessibleSvg(large).getAttribute("height")).toBe("48");
    expect(small.querySelector("svg")?.getAttribute("width")).toBeNull();
  });

  it("keeps the className pass-through for call-site layout", () => {
    const { container } = render(<BrandLogo className="hidden sm:flex" />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("hidden");
    expect(wrapper.className).toContain("sm:flex");
  });

  it("marks the wrapper with the theme plate hook", () => {
    // globals.css keys the light-theme black plate on .spicikles-brand.
    const { container } = render(<BrandLogo />);
    expect((container.firstElementChild as HTMLElement).className).toContain("spicikles-brand");
  });
});

describe("SpiciklesLogo master (asset-level)", () => {
  it("cropping only changes the frame — the artwork element count is constant", () => {
    // One master, three windows: same content, different viewBox.
    const lockup = render(<SpiciklesLogo />).container;
    const icon = render(<SpiciklesLogo crop="icon" />).container;
    const wordmark = render(<SpiciklesLogo crop="wordmark" />).container;
    const count = (c: HTMLElement) =>
      (c.querySelector("svg") as SVGSVGElement).querySelectorAll("path, image").length;
    expect(count(lockup)).toBe(count(icon));
    expect(count(icon)).toBe(count(wordmark));
  });

  it("withBackground renders the full black canvas", () => {
    const { container } = render(<SpiciklesLogo withBackground />);
    const svg = container.querySelector("svg") as SVGSVGElement;
    expect(svg.getAttribute("viewBox")).toBe(CANVAS_BOX);
    const rect = svg.querySelector("rect[fill='#000000']");
    expect(rect).toBeTruthy();
  });

  it("keeps the brand palette exact", () => {
    // Colors sampled by the brand QA pass from the master: cream wordmark,
    // golden leaf. If this goes red, someone recolored the artwork.
    const { container } = render(<SpiciklesLogo crop="wordmark" />);
    const bg = container.innerHTML;
    expect(bg).toContain("#F8F6F0");
    expect(bg).toContain("#F6B13E");
  });
});
