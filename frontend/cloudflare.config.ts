// Typed Cloudflare Worker configuration for the Spicikles frontend.
// Consumed by the `cf` CLI (cf dev / cf deploy) and the Cloudflare Vite plugin.
//
// compatibilityDate is pinned to the newest date supported by the workerd
// runtime shipped with the installed `cf` CLI; a newer date fails with:
//   "This Worker requires compatibility date X,
//    but the newest date supported by this server binary is Y."
import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersCacheConfig } from "@vinext/cloudflare/cache/config";

const cache = await createWorkersCacheConfig();

export default defineConfig({
  worker: defineWorker({
    ...cache,
    name: "spicikles-frontend",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-10-30",
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...cache.env,
      ASSETS: bindings.assets(),
      VINEXT_KV_CACHE: bindings.kv(),
      // NOTE: the backend URL (NEXT_PUBLIC_API_URL) is intentionally NOT a
      // Worker binding here. vinext/rolldown statically inlines
      // process.env.NEXT_PUBLIC_* at build time (worker bundle + client
      // bundle), so the source of truth is frontend/.env.production.local
      // (see frontend/DEPLOYMENT.md → "Connecting the backend"). A text
      // binding would be dead weight and a drift trap on tunnel rotation.
    },
  }),
});
