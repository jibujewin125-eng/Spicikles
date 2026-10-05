'use client';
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
const SEED = '#FAA526';

export function BrandLogo({ variant = 'full', className = '', size = 32 }: BrandLogoProps) {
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
        style={{ fontSize: size * 0.95, lineHeight: 1 }}
      >
        Spic<span style={{ color: SEED }}>i</span>kles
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
