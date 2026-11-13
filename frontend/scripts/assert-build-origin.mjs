/**
 * Build-time guard: refuse to publish a Worker that points at a loopback
 * backend.
 *
 * The failure this prevents
 * -------------------------
 * A production build whose `/api` rewrite or Content-Security-Policy names
 * `http://localhost:8000` is published happily and then answers EVERY API
 * call with HTTP 403: the Cloudflare edge refuses a request aimed at a
 * loopback address (Error 1003, "direct IP access not allowed"). The page
 * shell and static assets still load, so the app reads as "randomly broken"
 * rather than "misconfigured" — and nothing in the dashboard says why.
 *
 * The environment variable is not enough of a check
 * -----------------------------------------------
 * `NEXT_PUBLIC_API_URL` being set does not prove the published bundle
 * contains it: vinext/rolldown inlines `process.env.NEXT_PUBLIC_*` at
 * build time, and next.config.mjs used to read the variable at module
 * scope — before the bundler had loaded any .env file — so the CSP got the
 * fallback while the rewrite (read later) got the real value. The check
 * therefore looks at the ARTIFACT: the bytes that will actually be served.
 *
 * What it checks
 * --------------
 *   1. no built file mentions a loopback backend origin
 *   2. the built Content-Security-Policy allows the expected origin
 *   3. the built /api and /uploads rewrites target the expected origin
 *   4. the repository's own declarations (next.config.mjs, lib/socket.ts,
 *      wrangler.json, cloudflare.config.ts) all name the same origin
 *
 * Missing evidence is a FAILURE, never a silent pass: a guard that cannot
 * find what it is looking for has not proved anything.
 *
 * Escape hatch: set SKIP_ORIGIN_ASSERTION=1 for an intentional local build
 * that must target a loopback backend (never for a deployment).
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { PRODUCTION_BACKEND_URL } from "../lib/backend-origin.js";

const HERE = dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = resolve(HERE, "..");

/** Origins that must never reach a published bundle. */
const LOOPBACK_PATTERNS = [
  /localhost:8000/,
  /127\.0\.0\.1:8000/,
  /0\.0\.0\.0:8000/,
  /\[::1\]:8000/,
];

/** Where the vinext/cloudflare build writes its output. */
const BUILD_OUTPUT_DIR = join(
  PROJECT_ROOT,
  ".cloudflare",
  "output",
  "v0",
  "workers",
  "default",
);

/**
 * Every file under a directory, recursively.
 *
 * @param {string} dir
 * @returns {string[]}
 */
function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

/**
 * The origin a build would publish, given the environment it runs in.
 *
 * Mirrors the resolution order of next.config.mjs: a real environment
 * variable wins, then .env.production.local, .env.local, .env.production,
 * .env, then the shared constant.
 *
 * @returns {{origin: string, source: string}}
 */
export function resolveBuildOrigin(env = process.env) {
  if (env.NEXT_PUBLIC_API_URL) {
    return { origin: env.NEXT_PUBLIC_API_URL, source: "environment" };
  }
  for (const file of [".env.production.local", ".env.local", ".env.production", ".env"]) {
    const path = join(PROJECT_ROOT, file);
    if (!existsSync(path)) continue;
    const match = readFileSync(path, "utf8").match(/^NEXT_PUBLIC_API_URL=(.*)$/m);
    if (match) {
      return { origin: match[1].trim(), source: file };
    }
  }
  return { origin: PRODUCTION_BACKEND_URL, source: "lib/backend-origin.js" };
}

/**
 * Check the built artifact.
 *
 * @param {{expected?: string, root?: string, files?: string[]}} [options]
 * @returns {{ok: boolean, problems: string[], checked: number}}
 */
export function checkBuildArtifact({
  expected = PRODUCTION_BACKEND_URL,
  root = BUILD_OUTPUT_DIR,
  files,
} = {}) {
  const problems = [];

  const candidates = files ?? (existsSync(root) ? walk(root).filter((f) => f.endsWith(".js")) : []);
  if (candidates.length === 0) {
    return {
      ok: false,
      problems: [`no JavaScript in ${root} — nothing was proven`],
      checked: 0,
    };
  }

  let cspFound = false;
  let rewriteFound = false;

  for (const file of candidates) {
    const content = readFileSync(file, "utf8");
    const rel = file.slice(root.length).replace(/\\/g, "/");

    for (const pattern of LOOPBACK_PATTERNS) {
      if (pattern.test(content)) {
        problems.push(
          `${rel} mentions a loopback backend origin (${pattern.source}) — ` +
            "the Cloudflare edge refuses such requests with Error 1003",
        );
      }
    }

    // The built Content-Security-Policy must allow the real backend.
    // The directive value contains single quotes ('self'), so the match runs
    // to the next directive separator rather than to the next quote.
    const csp = content.match(/connect-src[^;]{0,400}/);
    if (csp) {
      cspFound = true;
      if (!csp[0].includes(expected)) {
        problems.push(
          `the built CSP does not allow ${expected} — it says: ${csp[0].slice(0, 160)}`,
        );
      }
    }

    // The built rewrites must target the real backend.
    for (const destination of content.matchAll(/destination:\s*[`"']?([^`"'\s,}]+)/g)) {
      const target = destination[1];
      if (!target.startsWith("http")) continue;
      rewriteFound = true;
      if (!target.startsWith(expected)) {
        problems.push(`the built rewrite targets ${target} instead of ${expected}`);
      }
    }
  }

  if (!cspFound) {
    problems.push("no Content-Security-Policy found in the built output — the check could not prove anything");
  }
  if (!rewriteFound) {
    problems.push("no rewrite destination found in the built output — the check could not prove anything");
  }

  return { ok: problems.length === 0, problems, checked: candidates.length };
}

/**
 * Hosts that are obviously NOT the backend origin: the Supabase project,
 * the font CDN, the JSON schema, the dev server, the Worker itself.
 */
const NON_BACKEND_HOSTS = [
  /\.supabase\.co$/i,
  /fonts\.gstatic\.com$/i,
  /unpkg\.com$/i,
  /\.workers\.dev$/i,
  /localhost:6174\b/,
  /127\.0\.0\.1:6174\b/,
];

/**
 * Check that every declaration in the repository names the same origin.
 *
 * A file that IMPORTS the shared constant is delegating to the single
 * source of truth and is accepted; a file that names an origin must name
 * the expected one.
 *
 * @param {{expected?: string}} [options]
 * @returns {{ok: boolean, problems: string[]}}
 */
export function checkDeclarations({ expected = PRODUCTION_BACKEND_URL } = {}) {
  const problems = [];

  const declarations = [
    ["next.config.mjs", join(PROJECT_ROOT, "next.config.mjs")],
    ["lib/socket.ts", join(PROJECT_ROOT, "lib", "socket.ts")],
    ["lib/backend-origin.js", join(PROJECT_ROOT, "lib", "backend-origin.js")],
    ["wrangler.json", join(PROJECT_ROOT, "wrangler.json")],
    ["cloudflare.config.ts", join(PROJECT_ROOT, "cloudflare.config.ts")],
  ];

  for (const [name, path] of declarations) {
    if (!existsSync(path)) {
      problems.push(`${name} is missing`);
      continue;
    }
    const content = readFileSync(path, "utf8");

    // A file that imports the shared constant inherits the right origin.
    const delegates = /from\s+["'][^"']*backend-origin(\.js)?["']/.test(content);
    if (delegates && name !== "lib/backend-origin.js") {
      continue;
    }

    const origins = new Set(content.match(/https?:\/\/[A-Za-z0-9._:-]+/g) ?? []);
    const backendOrigins = [...origins].filter(
      (o) => !NON_BACKEND_HOSTS.some((pattern) => pattern.test(o)),
    );
    for (const origin of backendOrigins) {
      if (origin !== expected) {
        problems.push(`${name} names the backend ${origin}, not ${expected}`);
      }
    }
    if (backendOrigins.length === 0) {
      problems.push(`${name} names no backend origin at all`);
    }
  }

  return { ok: problems.length === 0, problems };
}

/**
 * Vite plugin that fails the build when a loopback origin reaches the
 * output. `vinext-cloudflare deploy` runs the build in-process and does not
 * catch build errors, so a failure here aborts the deploy BEFORE anything is
 * uploaded.
 *
 * The whole output directory is what gets published, so the whole directory
 * is what is checked — including files left over from an earlier build,
 * because those would be published too.
 *
 * This in-build check looks for the loopback origin only. The completeness
 * checks (the CSP and the rewrite must be present and correct) need the
 * finished SSR bundle, which the Cloudflare plugin writes AFTER the last
 * environment's closeBundle — so they run in scripts/assert-build-origin.mjs
 * once the build is complete, not here.
 *
 * @param {{expected?: string}} [options]
 */
export function assertBackendOriginPlugin({ expected = PRODUCTION_BACKEND_URL } = {}) {
  return {
    name: "spicikles:assert-backend-origin",
    apply: "build",

    closeBundle() {
      if (process.env.SKIP_ORIGIN_ASSERTION === "1") {
        console.log("[assert-backend-origin] skipped (SKIP_ORIGIN_ASSERTION=1)");
        return;
      }

      const files = existsSync(BUILD_OUTPUT_DIR)
        ? walk(BUILD_OUTPUT_DIR).filter((f) => f.endsWith(".js"))
        : [];

      if (files.length === 0) return; // nothing written yet; a later hook sees more

      const problems = [];
      for (const file of files) {
        const content = readFileSync(file, "utf8");
        for (const pattern of LOOPBACK_PATTERNS) {
          if (pattern.test(content)) {
            problems.push(
              `${file.slice(BUILD_OUTPUT_DIR.length).replace(/\\/g, "/")} mentions a ` +
                `loopback backend origin (${pattern.source}) — the Cloudflare edge ` +
                "refuses such requests with Error 1003",
            );
          }
        }
      }

      if (problems.length > 0) {
        throw new Error(
          "the built bundle would publish a wrong backend origin:\n  - " +
            problems.join("\n  - ") +
            "\n(refusing to publish)",
        );
      }

      console.log(
        `[assert-backend-origin] ${files.length} built file(s) carry no loopback backend origin`,
      );
    },
  };
}

/**
 * Command-line entry: the strict check, run after a build.
 *
 * @returns {number} process exit code
 */
export function main() {
  if (process.env.SKIP_ORIGIN_ASSERTION === "1") {
    console.log("[assert-build-origin] skipped (SKIP_ORIGIN_ASSERTION=1)");
    return 0;
  }

  const { origin, source } = resolveBuildOrigin();
  console.log(`[assert-build-origin] build origin: ${origin} (from ${source})`);

  for (const pattern of LOOPBACK_PATTERNS) {
    if (pattern.test(origin)) {
      console.error(
        `[assert-build-origin] REFUSING: the build would publish the loopback origin ${origin}`,
      );
      return 1;
    }
  }

  const declarations = checkDeclarations({ expected: origin });
  if (!declarations.ok) {
    console.error("[assert-build-origin] the repository's declarations disagree:");
    for (const problem of declarations.problems) console.error(`  - ${problem}`);
    return 1;
  }

  const artifact = checkBuildArtifact({ expected: origin });
  if (!artifact.ok) {
    console.error("[assert-build-origin] the built bundle is not publishable:");
    for (const problem of artifact.problems) console.error(`  - ${problem}`);
    return 1;
  }

  console.log(
    `[assert-build-origin] OK — ${artifact.checked} built file(s) point at ${origin}`,
  );
  return 0;
}

// Run when invoked directly, not when imported.
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exit(main());
}
