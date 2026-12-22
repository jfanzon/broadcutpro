# Changelog

## Phase 1 verification snapshot

- Corrected freeze replace/ripple timeline planning and added coverage for edge cases. Bun's WASM module import still prevents the freeze test from completing; see `docs/broadcut-phase1-audit.md`.
- Added visible refusal when ripple freeze encounters another timeline item spanning the playhead.
- Made the performance overlay opt-in in the packaged app, added Ctrl+Shift+P, JSON export, headless dump, and immediate job-span flush.
- Added startup log rotation and fixed the launcher preload path.
- Excluded `opencut-wasm` from the server bundle and added standalone output tracing so a clean Next 16.1.3 webpack build can prerender successfully.
- Built and launched the desktop package; `/projects` returned HTTP 200. The build stamp and UI evidence are documented in the Phase 1 audit and screenshots folder.
- Full corrected suite, Biome, ESLint, TypeScript, and benchmark timings remain unverified.
