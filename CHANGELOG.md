# Changelog

## Phase 1 current snapshot

- Corrected freeze replace timing/trim mapping and added visible refusal for ripple mode when another timeline item spans the playhead.
- Routed toolbar, panel, context menu, and F shortcut through the shared registered action; persisted freeze duration and mode.
- Added performance overlay opt-in, JSON export/headless dump, immediate job span flushing, build stamp, and startup log rotation.
- Externalized `opencut-wasm` from the Next server bundle and traced the package for standalone output.
- Clean Next.js 16.1.3 webpack desktop build and `/projects` launch verified. See `docs/broadcut-phase1-audit.md`.
- Freeze unit test, full corrected suite, Biome, ESLint, TypeScript, About/title visual stamp checks, and benchmark timings remain outstanding.
