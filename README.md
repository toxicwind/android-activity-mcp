<div align="center">

# 📲 Android Activity MCP

### Enumerate, cache, and launch every Android app activity over ADB — as an MCP server

[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)
[![MCP](https://img.shields.io/badge/MCP-server-orange?style=for-the-badge)](https://modelcontextprotocol.io)
[![tests](https://img.shields.io/badge/tests-115%20green-brightgreen?style=for-the-badge)](#testing)
[![Bun](https://img.shields.io/badge/runtime-Node%2022%2B-green?style=for-the-badge)](https://nodejs.org)

**Every activity an app declares — exported or hidden — enumerated over ADB,
cached to a JSON manifest, and launchable with one tool call.**

</div>

---

## Why this exists

Android apps declare dozens of activities that never appear in the launcher:
settings panels, task details, proxy trampolines, debug screens. Driving an
Android device with an LLM agent means constantly needing the answer to
*"what activities does this app expose, and how do I start one directly?"*

`android-activity-mcp` answers that in three ways:

1. **Enumerate** — parses `dumpsys package` (both the legacy `Activity #N:`
   format and Android 16's resolver-table format) for exported activities,
   and can pull the **full declared list** straight from the APK manifest.
2. **Cache** — every enumeration lands in a versioned JSON manifest
   (`manifests/activities.json`), keyed by package, with per-activity intent
   filters (actions + categories) and the resolved launcher activity.
3. **Launch** — `start-activity` takes a package + class (fully-qualified or
   relative `.MainActivity` form), optional intent action and extras, and
   fires `am start` for you.

Built on top of the full 76-tool [android-mcp](https://github.com/us-all/android-mcp-server)
surface (device/UI/apps/logcat/files/system/shell) — this fork keeps all of it
and adds the activity-enumeration layer.

---

## ✨ Features

- **`list-activities`** — all exported activities for a package, launcher
  activity resolution, intent-filter capture, cached on every call
- **`start-activity`** — direct component launch with action + extras support
- **`refresh-activity-manifest`** — bulk re-enumeration (one package or all cached)
- **`get-activity-manifest`** — read the cache without touching the device
- **Full android-mcp surface retained** — screenshots, UI automation, logcat,
  files, system settings, gated shell
- **Device profiles** — target a TV, a phone, or any device by profile name
  instead of a raw serial
- **Read-only by default** — writes need `ANDROID_MCP_ALLOW_WRITE=true`,
  shell needs `ANDROID_MCP_ALLOW_SHELL=true` (independent gates)
- **stdio + Streamable HTTP** — run locally or expose over the LAN with Bearer auth

---

## 🚀 Quick start

```bash
pnpm install --frozen-lockfile
pnpm test           # 115 tests (vitest)
pnpm build          # tsc → dist/

# stdio MCP (register with your MCP client)
node dist/index.js

# or over HTTP with Bearer auth
MCP_TRANSPORT=http MCP_HTTP_TOKEN=secret node dist/index.js
```

Requires **Node 22+** and `adb` on `PATH` (or `ADB_PATH`). Connect a device
first: `adb connect <host>:<port>`.

### Example: enumerate + launch

```
list-activities { "packageName": "org.mozilla.fenix" }
→ { activities: ["org.mozilla.fenix.HomeActivity", ...28 more],
    intentFilters: { "org.mozilla.fenix.HomeActivity": { actions: [...], categories: [...] } },
    launcherActivity: "org.mozilla.fenix/org.mozilla.fenix.HomeActivity" }

start-activity { "packageName": "org.mozilla.fenix", "activity": ".HomeActivity" }
→ { component: "org.mozilla.fenix/org.mozilla.fenix.HomeActivity", result: "Starting: Intent ..." }
```

The manifest is written to `manifests/activities.json` next to the source —
commit it, diff it, or feed it to other tooling.

---

## 🔧 Activity tools

| Tool | What it does |
|------|--------------|
| `list-activities` | Enumerate exported activities + intent filters + launcher, cache to manifest. `refresh: false` serves cache only. |
| `start-activity` | `am start -n pkg/cls` with optional `-a ACTION` and extras (`--es/--ei/--ez/--ef`) |
| `refresh-activity-manifest` | Re-enumerate a package list (or everything cached) in one call |
| `get-activity-manifest` | Read one entry or the whole cache — zero device round-trips |

Plus the inherited android-mcp categories: **device**, **apps**, **ui**,
**logcat**, **emulator**, **files**, **system**, **debug**, **shell**, **meta**
(76 tools + `search-tools` to navigate them).

---

## ⚙️ Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `ADB_PATH` | `adb` | adb binary path |
| `ANDROID_SERIAL` | — | target device serial |
| `ANDROID_PROFILE` | index 0 | named device profile (see below) |
| `ANDROID_MCP_ALLOW_WRITE` | `false` | enable write ops (start-activity, install, tap, push) |
| `ANDROID_MCP_ALLOW_SHELL` | `false` | enable arbitrary `adb shell` |
| `ANDROID_TOOLS` / `ANDROID_DISABLE` | — | category allow/deny (token saver) |
| `MCP_TRANSPORT` | `stdio` | `http` for Streamable HTTP |
| `MCP_HTTP_TOKEN` | — | Bearer token (required for http) |

---

## 🧪 Testing

115 tests across 13 files (vitest), including the activity parser contract
(`tests/activities.test.ts`) that pins both real dumpsys formats:

- legacy `Activity #N: <component>` sections (Android ≤ 15)
- Android 16 resolver-table entries (`<hash> pkg/cls filter <hash>`)
- receivers never leak into the activity list
- intent filters attach to the resolver entry directly above them
- `pkg/.Cls`, `pkg/Cls`, and fully-qualified component forms all normalize

```bash
pnpm test
```

---

## 🔒 Security & license

- **Read-only by default.** `start-activity` is a write op — blocked without
  `ANDROID_MCP_ALLOW_WRITE=true`.
- **Shell gating separate.** `execute-shell` needs `ANDROID_MCP_ALLOW_SHELL=true`
  even with write enabled.
- **HTTP transport requires a Bearer token** (`MCP_HTTP_TOKEN`); prefers
  localhost binding.
- **License:** MIT. Built on [us-all/android-mcp-server](https://github.com/us-all/android-mcp-server)
  (MIT); the `@us-all/mcp-toolkit` npm dependency is retained as a real
  runtime dependency.
