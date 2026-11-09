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
      // KV cache namespace. The id is declared here (and mirrored in
      // wrangler.json) so the local config matches the existing remote Worker
      // deployment — the cf CLI's strict remote-vs-local configuration check
      // aborts CI builds when a deployed resource (KV namespace) is not fully
      // declared locally. Keep this id in sync with wrangler.json.
      VINEXT_KV_CACHE: bindings.kv({ id: "3c4de7653f004a34a74bc072b68d53bc" }),
      // Production runtime variable (wrangler "vars" equivalent; bindings.text
      // becomes a plain-text var). The strict remote-vs-local configuration
      // check also requires the var the Cloudflare dashboard already set on
      // the remote deployment. IMPORTANT: this MUST stay in sync with the
      // build-time inline value in .env.production.local / the dashboard
      // build env (vinext statically inlines NEXT_PUBLIC_* there — this var
      // does not provide runtime lookup in vinext).
      NEXT_PUBLIC_API_URL: bindings.text("https://spicikles.onrender.com"),
    },
  }),
});
