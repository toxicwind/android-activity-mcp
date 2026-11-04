// Extract all declared activity names from an aapt2 xmltree dump.
// Usage: bun scripts/extract-declared-activities.ts <manifest.txt> <pkg>
// Merges into manifests/activities.json as `declaredActivities`.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const treePath = process.argv[2];
const pkg = process.argv[3];
if (!treePath || !pkg) {
  console.error("usage: bun scripts/extract-declared-activities.ts <aapt2-xmltree.txt> <package>");
  process.exit(1);
}

const tree = readFileSync(treePath, "utf8");
const names = new Set<string>();
let inActivity = false;
for (const line of tree.split("\n")) {
  if (/^\s*E: activity /.test(line)) {
    inActivity = true;
    continue;
  }
  if (/^\s*E: /.test(line)) {
    inActivity = false;
    continue;
  }
  if (!inActivity) continue;
  const m = line.match(/A: .*android:name\(0x[0-9a-f]+\)=([^ ]*)/);
  if (m) {
    const raw = m[1].replace(/^"|"$/g, "");
    if (!raw || raw.startsWith("@") || raw.startsWith("?")) continue;
    const cls = raw.startsWith(".") ? `${pkg}${raw}` : raw.includes(".") ? raw : `${pkg}.${raw}`;
    names.add(cls);
  }
}

const manifestPath = join(import.meta.dir, "..", "manifests", "activities.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest[pkg] = {
  ...manifest[pkg],
  declaredActivities: [...names].sort(),
  declaredCount: names.size,
};
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`${pkg}: ${names.size} declared activities`);
