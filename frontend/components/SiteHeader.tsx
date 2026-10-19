import Link from "next/link";
import SpiciklesLogo from "@/components/SpiciklesLogo";

/**
 * Top-left brand header, Claude-site style: logo pinned left with generous
 * padding, vertically centered, links back to home. Black bar to match the
 * logo's native background.
 *
 * Logo height: 44px on mobile, 56px from `md` up (aspect ratio stays exact).
 * Make it bigger/smaller by changing the two h-[..] values below.
 */
export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 flex h-20 w-full items-center bg-black px-5 md:h-24 md:px-10">
      <Link href="/" aria-label="Spicikles home" className="flex items-center">
        <SpiciklesLogo className="h-[44px] w-auto md:h-[56px]" />
      </Link>
      {/* right-side nav / buttons go here */}
    </header>
  );
}
