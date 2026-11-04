import { z } from "zod";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { adbShell } from "../adb.js";
import { validatePackageName } from "./utils.js";

// --- Activity cache manifest ---
// Cached activity enumerations live in manifests/activities.json, keyed by
// package name. Each entry records the device serial it was collected from.

interface ActivityEntry {
  packageName: string;
  serial: string | null;
  activities: string[];
  intentFilters: Record<string, IntentFilter>;
  launcherActivity: string | null;
  collectedAt: string;
}

const MANIFEST_DIR = join(
  dirname(dirname(dirname(new URL(import.meta.url).pathname))),
  "manifests",
);
const MANIFEST_PATH = join(MANIFEST_DIR, "activities.json");

function readManifest(): Record<string, ActivityEntry> {
  if (!existsSync(MANIFEST_PATH)) return {};
  try {
    return JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  } catch {
    return {};
  }
}

function writeManifest(manifest: Record<string, ActivityEntry>): void {
  mkdirSync(MANIFEST_DIR, { recursive: true });
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");
}

// --- Parsing helpers ---

// Normalize a component like "com.example/.MainActivity" or
// "com.example.MainActivity" to a fully-qualified class name.
function normalizeActivity(packageName: string, raw: string): string {
  const cls = raw.trim();
  // "pkg/.Cls" form — expand relative to the package.
  if (cls.startsWith(`${packageName}/.`)) {
    return `${packageName}${cls.slice(packageName.length + 1)}`;
  }
  if (cls.startsWith(".")) return `${packageName}${cls}`;
  if (cls.includes("/")) {
    // "pkg/Cls" or "other.pkg/Cls" — expand a bare class against the component's package.
    const [pkg, short] = cls.split("/", 2);
    if (!short.includes(".")) return `${pkg}.${short}`;
    return short;
  }
  if (cls.includes(".")) return cls;
  return `${packageName}.${cls}`;
}

// Extract declared activities from `dumpsys package <pkg>` output.
// Two real formats exist:
//  - Android ≤15 style: "Activity #N: <component>" lines
//  - Android 16 style: Activity Resolver Table entries
//    "<hash> <pkg>/<cls> filter <hash>"
export function parseActivitiesFromDumpsys(
  packageName: string,
  output: string,
): string[] {
  const activities = new Set<string>();
  let inActivityTable = false;
  for (const line of output.split("\n")) {
    // Top-level sections start at column 0. Scope resolver-table matching to
    // the Activity Resolver Table so receivers/providers don't leak in.
    if (/^\S/.test(line)) {
      inActivityTable = line.startsWith("Activity Resolver Table:");
      continue;
    }
    // Legacy "Activity #N:" style
    const legacy = line.match(/Activity\s+#\d+\s*:\s*(\S+)/);
    if (legacy) {
      const cleaned = legacy[1].replace(/\s*\(.*\)$/, "");
      activities.add(normalizeActivity(packageName, cleaned));
      continue;
    }
    if (!inActivityTable) continue;
    // Resolver-table style: "<hex> pkg/cls filter <hex>"
    const resolver = line.match(/^\s*[0-9a-f]{6,10}\s+([\w.]+)\/([\w.$]+)\s+filter\b/);
    if (resolver) {
      const [, pkg, cls] = resolver;
      activities.add(normalizeActivity(pkg, cls.startsWith(".") ? `.${cls.slice(1)}` : cls));
    }
  }
  return [...activities].sort();
}

// Extract the launcher activity via `cmd package resolve-activity --brief`.
export function parseLauncherActivity(output: string): string | null {
  const lines = output
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  // Last non-empty line is typically "pkg/cls".
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].includes("/")) return lines[i];
  }
  return null;
}

export interface IntentFilter {
  actions: string[];
  categories: string[];
}

// Extract per-activity intent filters from the Activity Resolver Table.
// Each resolver entry line is followed by indented Action:/Category: lines.
// Returns a map keyed by the normalized activity class name.
export function parseIntentFilters(
  packageName: string,
  output: string,
): Record<string, IntentFilter> {
  const filters: Record<string, IntentFilter> = {};
  let inActivityTable = false;
  let current: { key: string; filter: IntentFilter } | null = null;

  const commit = (): void => {
    if (current && (current.filter.actions.length > 0 || current.filter.categories.length > 0)) {
      const existing = filters[current.key];
      if (existing) {
        existing.actions = [...new Set([...existing.actions, ...current.filter.actions])].sort();
        existing.categories = [...new Set([...existing.categories, ...current.filter.categories])].sort();
      } else {
        filters[current.key] = current.filter;
      }
    }
  };

  for (const line of output.split("\n")) {
    if (/^\S/.test(line)) {
      commit();
      current = null;
      inActivityTable = line.startsWith("Activity Resolver Table:");
      continue;
    }
    const resolver = line.match(/^\s*[0-9a-f]{6,10}\s+([\w.]+)\/([\w.$]+)\s+filter\b/);
    if (resolver && inActivityTable) {
      commit();
      const [, pkg, cls] = resolver;
      const normalized = normalizeActivity(pkg, cls.startsWith(".") ? `.${cls.slice(1)}` : cls);
      current = { key: normalized, filter: { actions: [], categories: [] } };
      continue;
    }
    if (!current) continue;
    const action = line.match(/Action:\s*"([^"]+)"/);
    if (action) current.filter.actions.push(action[1]);
    const category = line.match(/Category:\s*"([^"]+)"/);
    if (category) current.filter.categories.push(category[1]);
  }
  commit();

  return filters;
}

// --- Schemas ---

export const listActivitiesSchema = z.object({
  packageName: z
    .string()
    .describe("Package name to enumerate activities for. Example: 'org.mozilla.fenix'"),
  refresh: z
    .boolean()
    .optional()
    .default(true)
    .describe("Re-enumerate from the device (default true). false = serve cached manifest only."),
  serial: z
    .string()
    .optional()
    .describe("Device serial (default: auto)"),
});

export const startActivitySchema = z.object({
  packageName: z.string().describe("Package name. Example: 'org.mozilla.fenix'"),
  activity: z
    .string()
    .describe(
      "Activity class name. Accepts fully-qualified ('org.mozilla.fenix.HomeActivity') or relative ('.HomeActivity').",
    ),
  action: z.string().optional().describe("Optional intent action (e.g. android.intent.action.VIEW)"),
  extras: z
    .string()
    .optional()
    .describe("Extras flags, e.g. '--es key val --ei count 5'. Supports --es/--ei/--ez/--ef."),
  serial: z.string().optional().describe("Device serial (default: auto)"),
});

export const refreshActivityManifestSchema = z.object({
  packages: z
    .array(z.string())
    .optional()
    .describe("Packages to refresh. Omit to refresh all cached packages."),
  serial: z.string().optional().describe("Device serial (default: auto)"),
});

export const getActivityManifestSchema = z.object({
  packageName: z.string().optional().describe("Single package to read from cache. Omit for all."),
});

// --- Handlers ---

export async function listActivities(
  params: z.infer<typeof listActivitiesSchema>,
) {
  validatePackageName(params.packageName);
  const opts = params.serial ? { serial: params.serial } : undefined;

  const manifest = readManifest();
  const cached = manifest[params.packageName];

  if (!params.refresh && cached) {
    return { ...cached, cached: true, count: cached.activities.length };
  }

  const dump = await adbShell(`dumpsys package ${params.packageName}`, opts);
  const activities = parseActivitiesFromDumpsys(params.packageName, dump);
  const intentFilters = parseIntentFilters(params.packageName, dump);

  let launcherActivity: string | null = null;
  try {
    const resolved = await adbShell(
      `cmd package resolve-activity --brief ${params.packageName}`,
      opts,
    );
    launcherActivity = parseLauncherActivity(resolved);
  } catch {
    // launcher resolution is best-effort
  }

  const entry: ActivityEntry = {
    packageName: params.packageName,
    serial: params.serial ?? null,
    activities,
    intentFilters,
    launcherActivity,
    collectedAt: new Date().toISOString(),
  };

  manifest[params.packageName] = entry;
  writeManifest(manifest);

  return { ...entry, cached: false, count: activities.length };
}

export async function startActivity(
  params: z.infer<typeof startActivitySchema>,
) {
  const opts = params.serial ? { serial: params.serial } : undefined;
  validatePackageName(params.packageName);

  const cls = params.activity.includes(".")
    ? params.activity.startsWith(".")
      ? `${params.packageName}${params.activity}`
      : params.activity
    : `${params.packageName}.${params.activity}`;
  const component = `${params.packageName}/${cls}`;

  let cmd = `am start -n ${component}`;
  if (params.action) cmd += ` -a ${params.action}`;
  if (params.extras) cmd += ` ${params.extras}`;

  const output = await adbShell(cmd, opts);
  return { result: output, component };
}

export async function refreshActivityManifest(
  params: z.infer<typeof refreshActivityManifestSchema>,
) {
  const manifest = readManifest();
  const targets = params.packages ?? Object.keys(manifest);
  if (targets.length === 0) {
    return { refreshed: [], message: "No packages to refresh (empty manifest)." };
  }

  const results: Array<Record<string, unknown>> = [];
  for (const pkg of targets) {
    try {
      const r = await listActivities({
        packageName: pkg,
        refresh: true,
        serial: params.serial,
      });
      results.push({ packageName: pkg, count: r.count, cached: false });
    } catch (err) {
      results.push({
        packageName: pkg,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { refreshed: results, manifestPath: MANIFEST_PATH };
}

export async function getActivityManifest(
  params: z.infer<typeof getActivityManifestSchema>,
) {
  const manifest = readManifest();
  if (params.packageName) {
    const entry = manifest[params.packageName];
    if (!entry) {
      return {
        found: false,
        packageName: params.packageName,
        message: "Not in cache. Run list-activities (refresh) first.",
      };
    }
    return { found: true, ...entry };
  }
  return { manifestPath: MANIFEST_PATH, packages: manifest };
}
