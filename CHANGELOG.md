# Changelog

## Unreleased

- Routed freeze frame from the timeline toolbar, motion panel, clip context menu, and F shortcut through the registered editor action.
- Added persisted freeze duration and replace/ripple modes with a shared visible error notice.
- Added action wiring and shortcut tests for the freeze entry points.
- Added build metadata fields and a packaging guard for version and Git commit.
- Added development performance overlay and JSON export for render, import, conversion, auto-cut, and export spans.
- Replaced the adjustment placeholder with a disabled feature card and removed the unavailable sound-search song mode and unfinished custom guide.

These source changes have not been verified in a newly built desktop package. See [the phase 1 audit](docs/broadcut-phase1-audit.md) and [benchmark notes](docs/benchmarks.md).

## Phase 1 verification snapshot

- Externalized opencut-wasm from the Next server bundle and added standalone tracing for the package; clean Next.js 16.1.3 webpack build and /projects launch verified.
- Freeze replace/ripple corrections, visible ripple overlap refusal, opt-in performance overlay, startup log rotation, and launcher preload fix are included.
- Freeze unit test remains blocked by Bun's opencut-wasm import error; static checks and benchmark timings remain unverified. See docs/broadcut-phase1-audit.md.

