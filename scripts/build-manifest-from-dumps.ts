// One-shot: parse captured dumpsys files into manifests/activities.json.
// Usage: bun scripts/build-manifest-from-dumps.ts /tmp/kilo <serial>
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import {
  parseActivitiesFromDumpsys,
  parseIntentFilters,
  parseLauncherActivity,
} from "../src/tools/activities.js";

const dumpDir = process.argv[2] ?? "/tmp/kilo";
const serial = process.argv[3] ?? "10.0.0.77:35093";
const packages = [
  "moe.shizuku.privileged.api",
  "top.niunaijun.blackdexa64",
  "com.mobilerun.portal",
  "org.mozilla.fenix",
  "org.mozilla.fennec_fdroid",
];

const manifestPath = join(import.meta.dir, "..", "manifests", "activities.json");
const manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, "utf8"))
  : {};

for (const pkg of packages) {
  const dump = readFileSync(join(dumpDir, `dumpsys-${pkg}.txt`), "utf8");
  const activities = parseActivitiesFromDumpsys(pkg, dump);
  const intentFilters = parseIntentFilters(pkg, dump);
  // resolve-activity --brief output is appended at the end of the dump file
  const tail = dump.split("\n").slice(-5).join("\n");
  manifest[pkg] = {
    packageName: pkg,
    serial,
    activities,
    intentFilters,
    launcherActivity: parseLauncherActivity(tail),
    collectedAt: new Date().toISOString(),
  };
  console.log(`${pkg}: ${activities.length} activities, ${Object.keys(intentFilters).length} with filters`);
}

mkdirSync(join(import.meta.dir, "..", "manifests"), { recursive: true });
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`wrote ${manifestPath}`);
