import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  ...nextVitals,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Build/deploy artifacts and test output (never lint these; they are
    // regenerated and can be deleted mid-scan by a concurrent build).
    "dist/**",
    ".cloudflare/**",
    ".vinext/**",
    ".wrangler/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
