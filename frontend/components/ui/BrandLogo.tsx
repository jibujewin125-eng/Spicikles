'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';

interface BrandLogoProps {
  variant?: 'full' | 'symbol' | 'wordmark';
  className?: string;
  size?: number;
}

/**
 * The Spicikles mark is a faceted leaf pair with an amber seed. It is a raster
 * asset (`public/images/spicikles-symbol.png`, 512x512, transparent) because the
 * facets are shaded — it cannot be reduced to a flat SVG without losing them.
 *
 * The wordmark is live text rather than artwork. The only raster source for it
 * is a JPEG with a baked-in black background and cream lettering, which is
 * invisible on the light theme; live text also stays crisp at the 28px sidebar
 * size and follows the theme. Fraunces is the closest loaded face.
 */
const MARK = '/images/spicikles-symbol.png';

/* Dot colour sampled from the logo artwork (spicikles_logo.json, shape group
   "Dot Orange", fill 0.9595/0.6953/0.251 -> 245,177,64). Only the second "i"
   carries it; the first "i" dot is cream #F9F7F0 in the source artwork. */
const SEED = '#F5B140';

/* Proportions read off the artwork, expressed against the "i" x-height:
     dot edge  30.4 units  /  94.9-unit stem  = 0.320
   The artwork dot is marginally taller than wide (30.4 vs 27.9); it is kept
   square here because at 3-5px that difference is not resolvable. */
const DOT_OVER_X = 0.32;

interface DotMetrics {
  size: number;
  /** Offset from the top of the stem's line box to the top of the dot. */
  top: number;
}

/**
 * Measure the real x-height and baseline for the rendered face instead of
 * assuming them. The dot is aligned to where the face's *own* "i" dot sits —
 * that is the only reference guaranteed to match the surrounding letters.
 *
 * `ı` (U+0131) tops out exactly at the x-height, so its
 * `actualBoundingBoxAscent` *is* the x-height and sets the dot edge; a dotted
 * "i" gives the dot's resting height. `fontBoundingBox*` locates the baseline
 * inside a line-height:1 box.
 */
function measureDot(fontSize: number, displayFont: string): DotMetrics | null {
  if (typeof document === 'undefined') return null;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;

  ctx.font = `${fontSize}px ${displayFont}`;
  const xHeight = ctx.measureText('ı').actualBoundingBoxAscent;
  if (!xHeight) return null;

  const box = ctx.measureText('x');
  const ascent = box.fontBoundingBoxAscent || fontSize * 0.8;
  const descent = box.fontBoundingBoxDescent || fontSize * 0.2;

  // line-height:1 centres the (ascent + descent) em box in a 1em line box.
  const baselineFromTop = (fontSize - (ascent + descent)) / 2 + ascent;
  const dotTop = baselineFromTop - ctx.measureText('i').actualBoundingBoxAscent;

  return { size: xHeight * DOT_OVER_X, top: dotTop };
}

export function BrandLogo({
  variant = 'full',
  className = '',
  size = 32,
}: BrandLogoProps) {
  const wordmarkFontSize = size * 0.95;
  const [metrics, setMetrics] = useState<DotMetrics | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      const wordmark = document.querySelector('.font-display') as HTMLElement | null;
      const displayFont = wordmark
        ? getComputedStyle(wordmark).fontFamily
        : getComputedStyle(document.body).fontFamily;
      setMetrics(measureDot(wordmarkFontSize, displayFont));
    };

    run();
    // Fraunces is fetched by next/font and swaps in after first paint, so an
    // early measurement reads the fallback face. Re-measure once fonts settle
    // and again after a frame, because next/font applies the family late.
    document.fonts?.ready.then(() => {
      run();
      requestAnimationFrame(run);
    }).catch(() => {});
    const t = setTimeout(run, 400);

    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [wordmarkFontSize]);

  const symbol =
    variant === 'wordmark' ? null : (
      <Image
        src={MARK}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className="shrink-0"
        style={{ width: size, height: size }}
      />
    );

  const wordmark =
    variant === 'symbol' ? null : (
      <span
        className="font-display font-semibold tracking-tight text-foreground"
        style={{ fontSize: wordmarkFontSize, lineHeight: 1 }}
      >
        {/* Dotless "ı" (U+0131) plus a positioned square: the amber accent is
            the dot only, never the stem. The sr-only "i" keeps the accessible
            name reading "Spicikles" while the painted "ı" carries the accent. */}
        Spic<span className="sr-only">i</span>
        <span className="relative inline-block" aria-hidden="true">
          ı
          <span
            className="absolute left-1/2 -translate-x-1/2"
            style={{
              backgroundColor: SEED,
              width: `${(metrics?.size ?? wordmarkFontSize * 0.16).toFixed(2)}px`,
              height: `${(metrics?.size ?? wordmarkFontSize * 0.16).toFixed(2)}px`,
              top: `${(metrics?.top ?? 0).toFixed(2)}px`,
            }}
          />
        </span>
        kles
      </span>
    );

  if (variant === 'symbol') {
    return <span className={`inline-flex items-center justify-center ${className}`}>{symbol}</span>;
  }

  if (variant === 'wordmark') {
    return <span className={`inline-flex items-center justify-center ${className}`}>{wordmark}</span>;
  }

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {symbol}
      {wordmark}
    </span>
  );
}
