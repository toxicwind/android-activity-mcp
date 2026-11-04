import { describe, expect, it } from "vitest";
import {
  parseActivitiesFromDumpsys,
  parseLauncherActivity,
  parseIntentFilters,
} from "../src/tools/activities.js";

const SAMPLE_DUMPSYS = `
Activity Resolver Table:
  Full MIME Type Actions:
  Schemes:

  Non-Data Actions:
      com.example.ACTION_A: 1

Receiver Resolver Table:

Activities:
  Activity #0: com.example.app/.MainActivity
  Activity #1: com.example.app/.SettingsActivity
  Activity #2: com.example.app/com.example.app.DeepActivity (2 filters)
  Activity #3: com.other.pkg.ForeignActivity
`;

describe("parseActivitiesFromDumpsys", () => {
  it("extracts declared activities and normalizes leading dots", () => {
    const acts = parseActivitiesFromDumpsys("com.example.app", SAMPLE_DUMPSYS);
    expect(acts).toContain("com.example.app.MainActivity");
    expect(acts).toContain("com.example.app.SettingsActivity");
  });

  it("keeps fully-qualified components verbatim", () => {
    const acts = parseActivitiesFromDumpsys("com.example.app", SAMPLE_DUMPSYS);
    expect(acts).toContain("com.example.app.DeepActivity");
  });

  it("keeps foreign-package components as written (verbatim pass-through)", () => {
    const acts = parseActivitiesFromDumpsys("com.example.app", SAMPLE_DUMPSYS);
    expect(acts).toContain("com.other.pkg.ForeignActivity");
  });

  it("strips intent-filter suffixes like '(2 filters)'", () => {
    const acts = parseActivitiesFromDumpsys("com.example.app", SAMPLE_DUMPSYS);
    expect(acts.every((a) => !a.includes("("))).toBe(true);
  });

  it("returns sorted results", () => {
    const acts = parseActivitiesFromDumpsys("com.example.app", SAMPLE_DUMPSYS);
    expect(acts).toEqual([...acts].sort());
  });

  it("returns empty for empty dumpsys output", () => {
    expect(parseActivitiesFromDumpsys("com.example.app", "")).toEqual([]);
  });

  // Real Android 16 dumpsys format (captured from Pixel 9 Pro XL, shizuku)
  const ANDROID16_SAMPLE = `Activity Resolver Table:
  Non-Data Actions:
      android.intent.action.MAIN:
        556bec9 moe.shizuku.privileged.api/moe.shizuku.manager.MainActivity filter c86a9ce
          Action: "android.intent.action.MAIN"
          Category: "android.intent.category.LAUNCHER"
      rikka.shizuku.intent.action.REQUEST_BINDER:
        e10fd0b moe.shizuku.privileged.api/moe.shizuku.manager.legacy.ShellRequestHandlerActivity filter bd747e8
          Action: "rikka.shizuku.intent.action.REQUEST_BINDER"
      android.intent.action.APPLICATION_PREFERENCES:
        6740ef moe.shizuku.privileged.api/moe.shizuku.manager.settings.SettingsActivity filter 999a7fc

Receiver Resolver Table:
  Non-Data Actions:
      android.intent.action.BOOT_COMPLETED:
        b505ee7 moe.shizuku.privileged.api/moe.shizuku.manager.receiver.BootCompleteReceiver filter bccfa94
`;

  it("parses Android 16 resolver-table entries", () => {
    const acts = parseActivitiesFromDumpsys(
      "moe.shizuku.privileged.api",
      ANDROID16_SAMPLE,
    );
    expect(acts).toEqual([
      "moe.shizuku.manager.MainActivity",
      "moe.shizuku.manager.legacy.ShellRequestHandlerActivity",
      "moe.shizuku.manager.settings.SettingsActivity",
    ]);
  });

  it("does not leak receivers from the Receiver Resolver Table", () => {
    const acts = parseActivitiesFromDumpsys(
      "moe.shizuku.privileged.api",
      ANDROID16_SAMPLE,
    );
    expect(acts.every((a) => !a.includes("receiver."))).toBe(true);
  });

  it("captures intent filters per activity from resolver entries", () => {
    const filters = parseIntentFilters(
      "moe.shizuku.privileged.api",
      ANDROID16_SAMPLE,
    );
    expect(filters["moe.shizuku.manager.MainActivity"]).toEqual({
      actions: ["android.intent.action.MAIN"],
      categories: ["android.intent.category.LAUNCHER"],
    });
    // Action lines attach to the resolver entry directly above them.
    expect(filters["moe.shizuku.manager.legacy.ShellRequestHandlerActivity"]).toEqual({
      actions: ["rikka.shizuku.intent.action.REQUEST_BINDER"],
      categories: [],
    });
  });

  it("omits activities with no filter lines", () => {
    const filters = parseIntentFilters(
      "moe.shizuku.privileged.api",
      ANDROID16_SAMPLE,
    );
    // SettingsActivity is the last resolver entry — no Action/Category lines follow.
    expect(filters["moe.shizuku.manager.settings.SettingsActivity"]).toBeUndefined();
  });

  it("does not leak receiver filters", () => {
    const filters = parseIntentFilters(
      "moe.shizuku.privileged.api",
      ANDROID16_SAMPLE,
    );
    expect(Object.keys(filters).every((k) => !k.includes("receiver."))).toBe(true);
  });
});

describe("parseLauncherActivity", () => {
  it("returns the pkg/cls line from --brief output", () => {
    const out = "priority=0 preferredOrder=0 match=0x108000\n  com.example.app/.MainActivity";
    expect(parseLauncherActivity(out)).toBe("com.example.app/.MainActivity");
  });

  it("returns null when no component line exists", () => {
    expect(parseLauncherActivity("priority=0\nno component here")).toBeNull();
  });
});
