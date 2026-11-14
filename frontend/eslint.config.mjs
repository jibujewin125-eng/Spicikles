import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

import reactHooks from "eslint-plugin-react-hooks";

export default defineConfig([
  ...nextVitals,
  // The react-hooks v6+ preset that ships with eslint-config-next 16
  // turns its compiler-era rules into errors. 26 existing sites predated
  // those rules; they have since been migrated (the React-19-idiomatic
  // rewrite of 2026-11), so the rules stay at their preset severity and
  // `npm run lint -- --max-warnings 0` in CI now fails the build on a
  // new one.
  {
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/set-state-in-effect": "error",
      "react-hooks/refs": "error",
    },
  },
  // Playwright fixture workers legitimately call use(<value>) — that is the
  // fixture API, not a React component. rules-of-hooks does not apply here.
  {
    files: ["e2e/fixtures/**"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "off",
    },
  },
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
