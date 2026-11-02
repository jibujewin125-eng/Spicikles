// Single source of Next.js-compatible configuration for the vinext runtime.
// next.config.js remains the authoritative app config; passing `nextConfig`
// here overrides it and causes config drift, so it is intentionally omitted.
//
// Image handling: `imagesOptimizer()` would require a Cloudflare Images
// binding (paid service). Per project cost policy we serve next/image
// unoptimized (free path) instead.
import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { kvDataAdapter } from "@vinext/cloudflare/cache/kv-data-adapter";
import { workersCacheCdnAdapter } from "@vinext/cloudflare/cache/workers-cache-cdn-adapter";

export default defineConfig({
  plugins: [
    vinext({
      cache: {
        data: kvDataAdapter(),
        cdn: workersCacheCdnAdapter(),
      },
    }),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
