# android-activity-mcp — fleet device product

Fork of `@estate/android-mcp` (itself a hard-fork merge of
`us-all/android-mcp-server` v1.14.4, MIT) with an **activity-enumeration
layer** added: enumerate, cache, and launch Android app activities over ADB.

## Identity

- package: `@fleet/android-activity-mcp` v1.0.0
- binary: `dist/index.js` → `~/.local/bin/android-activity-mcp`
- upstream remote: local android-mcp clone (peer checkout, never a submodule)
- origin remote: `https://github.com/toxicwind/android-activity-mcp.git`

## This fork's value-add (`src/tools/activities.ts` + `src/index.ts` registration)

| tool | purpose |
|------|---------|
| `list-activities` | dumpsys enumeration (legacy `Activity #N:` + Android 16 resolver-table formats), launcher resolution, intent-filter capture, cached to `manifests/activities.json` |
| `start-activity` | `am start -n pkg/cls` with optional action + extras |
| `refresh-activity-manifest` | bulk re-enumeration (one package or all cached) |
| `get-activity-manifest` | read cache, zero device round-trips |

Parser contract is pinned in `tests/activities.test.ts` against REAL captured
formats (Android 16 Pixel dumpsys): receivers never leak into the activity
list; intent filters attach to the resolver entry directly above them;
`pkg/.Cls` / `pkg/Cls` / fully-qualified forms all normalize.

## Device profiles (`src/profiles.ts`, inherited)

| profile | id (serial) | model | role |
|---------|-------------|-------|------|
| `hisense-wuyishan` (default) | `0000dc9a7d3e0b65` | SmartTV 4K FFM | living-room TV |
| `pixel-9-pro-xl` | `4C121FDAS0004Y` | Pixel 9 Pro XL | hardware auth SSOT |

> Pixel ADB port is volatile (was `:36993`, live `:35093` on 2026-11-04) —
> update `pixel-9-pro-xl.adbSerial` when it rotates. The profile id
> (ro.serialno) is stable.

## Activity manifest

`manifests/activities.json` — committed cache keyed by package:
`activities` (exported, from dumpsys), `declaredActivities` (full list from
APK manifest via aapt2), `intentFilters`, `launcherActivity`, `serial`,
`collectedAt`. Regenerate: `bun scripts/build-manifest-from-dumps.ts <dumpdir> <serial>`
or call `refresh-activity-manifest` over MCP.

## Run / test / build

```bash
pnpm install --frozen-lockfile
pnpm test          # 115 tests (vitest)
pnpm build         # tsc + dist
node dist/index.js # stdio MCP (or MCP_TRANSPORT=http for LAN)
```

## Upstream

Forked 2026-11-04 from the estate android-mcp clone
(upstream: https://github.com/us-all/android-mcp-server, MIT).
`@us-all/mcp-toolkit` npm dep retained as-is (real runtime dependency).
