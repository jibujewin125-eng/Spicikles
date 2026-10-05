"use client";

import { useCallback, useRef, type ComponentProps } from "react";
import { Lottie } from "lottie-react";

type LottieHandle = NonNullable<
  Extract<NonNullable<ComponentProps<typeof Lottie>["lottieRef"]>, { current: unknown }>["current"]
>;

export function LeafLoader() {
  const handleRef = useRef<LottieHandle | null>(null);

  const startAnimation = useCallback(() => {
    handleRef.current?.play();
  }, []);

  return (
    <div data-slot="leaf-loader" aria-hidden="true" className="h-[72px] w-[72px] sm:h-24 sm:w-24">
      <Lottie
        lottieRef={handleRef}
        src="/animations/leaf_cube_loader.json"
        autoplay={false}
        loop
        subscriptions={{ ready: startAnimation }}
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}
