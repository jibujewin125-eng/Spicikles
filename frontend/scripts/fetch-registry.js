// Downloads shadcn registry items (Tailwind v3 / new-york revision) into the
// frontend so we get the upstream source without running the CLI's npm install,
// which fails on this project's pre-existing react-leaflet peer conflict.
const fs = require("fs");
const path = require("path");

const ROOT = process.cwd();
const ITEMS = process.argv.slice(2);

const seenDeps = new Set();

function targetFor(registryPath) {
  if (registryPath.startsWith("ui/")) return path.join("components", registryPath);
  if (registryPath.startsWith("hooks/")) return registryPath;
  if (registryPath.startsWith("lib/")) return registryPath;
  return registryPath;
}

(async () => {
  for (const item of ITEMS) {
    const url = `https://ui.shadcn.com/r/styles/new-york/${item}.json`;
    const res = await fetch(url);
    if (!res.ok) {
      console.log(`FAIL ${item}: HTTP ${res.status}`);
      continue;
    }
    const json = await res.json();
    for (const dep of json.dependencies || []) seenDeps.add(dep);

    for (const file of json.files || []) {
      const rel = targetFor(file.path);
      const abs = path.join(ROOT, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      // The project's components.json points the utils alias at
      // @/components/ui/utils, but every existing component imports @/lib/utils.
      // Normalise to the convention actually in use.
      const content = file.content
        .replace(/@\/components\/ui\/utils/g, "@/lib/utils")
        // Resolve registry aliases to real project paths. Note the capture group:
        // without it the replacement inserts the literal "$1".
        .replace(/@\/registry\/new-york\/([a-z]+)\//g, (_m, kind) => {
          if (kind === "hooks") return "@/hooks/";
          if (kind === "lib") return "@/lib/";
          return "@/components/ui/";
        });
      if (content.includes("@/$1/")) {
        console.log(`  WARNING ${rel}: unresolved $1 alias remains`);
      }
      fs.writeFileSync(abs, content, "utf8");
      console.log(`WROTE ${rel} (${content.length} bytes)`);
    }
    if (json.registryDependencies?.length) {
      console.log(`  registry deps: ${json.registryDependencies.join(", ")}`);
    }
  }
  if (seenDeps.size) console.log(`\nNPM DEPS NEEDED: ${[...seenDeps].join(" ")}`);
})();
