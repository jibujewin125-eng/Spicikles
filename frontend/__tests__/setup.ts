import "@testing-library/jest-dom/vitest";

/**
 * jsdom has no layout engine, so every element measures 0x0. Charts that size
 * themselves with ResponsiveContainer depend on ResizeObserver to learn their
 * real dimensions, and without a polyfill they observe nothing, stay at zero,
 * and render no SVG at all.
 *
 * The stub reports a fixed non-zero box, which is enough for a chart to draw.
 * It is deliberately crude: the point is to let chart tests assert that
 * something rendered, not to emulate layout.
 */
class StubResizeObserver implements ResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}

  observe(target: Element): void {
    // Deliver one measurement so components that size on first observation
    // settle immediately rather than waiting for a real event loop tick.
    const rect = {
      width: 800,
      height: 280,
      top: 0,
      left: 0,
      right: 800,
      bottom: 280,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRectReadOnly;

    this.callback(
      [
        {
          target,
          contentRect: rect,
          borderBoxSize: [{ blockSize: 280, inlineSize: 800 }],
          contentBoxSize: [{ blockSize: 280, inlineSize: 800 }],
          devicePixelContentBoxSize: [{ blockSize: 280, inlineSize: 800 }],
        } as unknown as ResizeObserverEntry,
      ],
      this,
    );
  }

  unobserve(): void {}
  disconnect(): void {}
}

globalThis.ResizeObserver =
  globalThis.ResizeObserver ??
  (StubResizeObserver as unknown as typeof ResizeObserver);