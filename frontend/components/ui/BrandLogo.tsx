'use client';

import SpiciklesLogo from "@/components/SpiciklesLogo";

interface BrandLogoProps {
  variant?: 'full' | 'symbol' | 'wordmark';
  className?: string;
  size?: number;
}

/**
 * Adapter between the historical BrandLogo API (consumed by Header, Sidebar,
 * Footer and the auth pages) and the brand master,
 * `components/SpiciklesLogo.tsx`.
 *
 * The master is the artwork itself — an inline vector with the raster leaf
 * pair embedded — so all rendering is pixel-exact by construction. `variant`
 * selects one of the master's own crop windows; it adds no visual treatment
 * of its own:
 *
 *   full     -> lockup crop (mark + wordmark, the tight master frame)
 *   symbol   -> icon crop (the leaf pair alone, for the square slots)
 *   wordmark -> wordmark crop (the lettering alone)
 *
 * The artwork's cream wordmark (#F8F6F0) and golden leaf (#F6B13E) are fixed
 * brand colors authored for a black canvas, so — unlike the old live-text
 * wordmark — they cannot follow the theme. On the app's dark surfaces the
 * artwork floats directly on its native dark background; in the light theme
 * the `.spicikles-brand` plate rule in `app/globals.css` restores its own
 * black canvas (the same call the master's header design makes with a black
 * bar) so the brand never loses contrast.
 */
export function BrandLogo({
  variant = 'full',
  className = '',
  size = 32,
}: BrandLogoProps) {
  const crop =
    variant === 'symbol' ? 'icon' : variant === 'wordmark' ? 'wordmark' : 'lockup';
  return (
    <span className={`spicikles-brand inline-flex items-center justify-center ${className}`}>
      <SpiciklesLogo height={size} crop={crop} />
    </span>
  );
}
