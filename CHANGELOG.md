# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-11-04

### Added (this fork)

- **`list-activities`** — enumerate all exported activities for a package via
  `dumpsys package`, with launcher resolution and per-activity intent-filter
  capture (actions + categories). Handles both the legacy `Activity #N:`
  format and Android 16's resolver-table format. Cached to
  `manifests/activities.json` on every call; `refresh: false` serves cache.
- **`start-activity`** — direct component launch (`am start -n pkg/cls`) with
  optional intent action and extras (`--es/--ei/--ez/--ef`). Accepts
  fully-qualified or relative (`.MainActivity`) class names.
- **`refresh-activity-manifest`** — bulk re-enumeration of a package list (or
  all cached packages) in one call.
- **`get-activity-manifest`** — read one entry or the whole cache with zero
  device round-trips.
- **`scripts/build-manifest-from-dumps.ts`** — build the manifest from
  captured dumpsys files; **`scripts/extract-declared-activities.ts`** — merge
  the full declared-activity list from an APK (aapt2 xmltree) into the manifest.
- `tests/activities.test.ts` — 13 tests pinning the parser contract against
  real captured dumpsys output (receivers never leak; filters attach to the
  resolver entry above them; all component forms normalize).
- Rebranded `@fleet/android-activity-mcp` v1.0.0; binary `android-activity-mcp`.

## [1.6.0] - 2026-05-01

### Added

- **`analyze-app` aggregation tool** — package info + memory usage in a single call. Replaces 2-3 round-trips.

## [1.5.0] - 2026-05-01

### Added

- **MCP Resources (`android://` URI scheme)** — `android://devices` (list), `android://device/{serial}` (detail).

## [1.4.2] - 2026-05-01

### Added

- `pnpm token-stats` script + CI regression guard with `TOKEN_BUDGET=11000`.

## [1.4.1] - 2026-05-01

### Added

- **`extractFields` auto-apply** via `wrapToolHandler`.

## [1.4.0] - 2026-05-01

### Added

- **Token efficiency standard** (cross-repo with openmetadata-mcp v1.3.0, datadog-mcp v1.9.0, google-drive-mcp v1.5.0, mlflow-mcp v1.3.0, unifi-mcp v1.2.0):
  - `ANDROID_TOOLS` / `ANDROID_DISABLE` env vars: 9 categories (device, apps, ui, logcat, emulator, files, system, debug, shell).
  - `search-tools` meta-tool.
  - `extractFields` helper.
- `tests/tool-registry.test.ts` (4 cases).

### Changed

- Total tools: 72 → 73.

## [1.3.2] - 2026-05-01

### Fixed

- npm publish workflow Node 22 → 24 to avoid `promise-retry` MODULE_NOT_FOUND on `npm install -g npm@latest`.

## [1.3.1] - 2026-05-01

### Security

- Pin transitive `hono >=4.12.14` via `pnpm.overrides` to address [GHSA-458j-xx4x-4375](https://github.com/advisories/GHSA-458j-xx4x-4375).

## [1.3.0] - 2026-03-28

### Added

- v1.3.0: Annotated screenshot, element tap by index, `doctor` environment diagnostics.
- Total tools: 69 → 72.

## [1.2.0] - 2026-03-28

### Added

- 17 tools: emulator AVD lifecycle (start/stop/snapshot), debug helpers (memory, GPU, CPU), enhanced UI tools.
- Total tools: 52 → 69.

## [1.1.0] - 2026-03-28

### Added

- 17 tools: app management v2, UI hierarchy compact mode, system settings, broadcast intents, deep link testing.
- Total tools: 35 → 52.

## [1.0.0] - 2026-03-28

### Added

- Initial release with **35 tools** for ADB-based Android device management.
- Categories: device, apps, ui, logcat, emulator, files, system, debug, shell.
- 2-tier security gating: `ANDROID_MCP_ALLOW_WRITE` and `ANDROID_MCP_ALLOW_SHELL`.
- Pure ADB (no Appium/uiautomator2 dependency).
- TypeScript + official MCP SDK.
