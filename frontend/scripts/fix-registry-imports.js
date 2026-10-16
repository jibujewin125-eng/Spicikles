// One-off repair: the fetch script's path rewrite had no capture group, so it
// emitted the literal token "@/$1/" instead of the resolved alias. This maps
// each broken import back to the correct project path.
const fs = require("fs");
const path = require("path");

const BROKEN = /@\/\$1\/([a-z0-9-]+)/g;
const HOOKS = new Set(["use-mobile"]);
const LIB = new Set(["utils"]);

function resolve(name) {
  if (HOOKS.has(name)) return "@/hooks/" + name;
  if (LIB.has(name)) return "@/lib/" + name;
  return "@/components/ui/" + name;
}

const uiDir = path.join(process.cwd(), "components", "ui");
let changed = 0;

for (const file of fs.readdirSync(uiDir)) {
  if (!file.endsWith(".tsx")) continue;
  const full = path.join(uiDir, file);
  const before = fs.readFileSync(full, "utf8");
  const after = before.replace(BROKEN, (_m, name) => resolve(name));
  if (after !== before) {
    fs.writeFileSync(full, after, "utf8");
    changed += 1;
    console.log("fixed " + file);
  }
}
console.log("files changed: " + changed);
