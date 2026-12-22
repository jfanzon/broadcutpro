# BroadCut Pro Phase 1 audit

Updated: 2026-12-22

## Built application

- A clean desktop folder was produced by `script/broadcut/build-desktop.ps1` using Next.js 16.1.3 with webpack.
- The server config externalizes `opencut-wasm` and traces the package for standalone output. This avoids the missing WASM asset path caused by bundling it into server chunks.
- The packaged `BroadCutPro.exe` was launched. `http://127.0.0.1:3210/projects` returned HTTP 200 and the page title was `BroadCut Pro`.
- Build info and startup log agree: version `0.1.0`, commit `b41ae4097d953f2154bb083264e8866db62be7bd`, build timestamp `2026-12-22T05:32:38Z`.
- `docs/phase1-evidence/` includes 23 screenshots from the prior UI smoke pass (launch/editor, media/timeline, freeze toolbar/F/panel/context menu, ripple overlap error, ripple shift, and performance overlay). These screenshots are not asserted to be from the exact stamped rebuild above.

## Freeze changes

- Replace mode clamps the still to the remaining clip duration and resumes the tail after the hold, preserving the original clip end.
- Ripple mode shifts later timeline items. If another item spans the playhead, it refuses before capture/import and routes a visible error.
- The freeze unit test file exists, but Bun 1.2.18 cannot import the Rust WASM package: `wasm.__wbindgen_start is not a function`. Direct Node import succeeds. The test remains unverified under Bun and was not removed.
- The separate UI screenshots show the prior smoke pass for shared entry points and overlap handling; they do not replace the outstanding freeze unit test.

## Verification still outstanding

- A full corrected test run, Biome 2.1.2, ESLint, and the app TypeScript check were not completed on this exact snapshot. The packaging build has `ignoreBuildErrors: true`, so build success is not TypeScript evidence.
- No reproducible performance fixture timings were collected. See `benchmarks.md` for the required fixture and reporting format.
- About/title-tooltip stamp display has not been visually verified in the current stamped package.
- Phase 2 has not started. The packaged app still uses the Node server and Edge launcher architecture.

## Source and release assets

- Source, project lockfile, licenses, model files, and screenshots are included in the repository.
- Large ONNX/Whisper models and the built desktop ZIP use Git LFS.
- The desktop package is an existing Edge/Node launcher build. It is runnable on the verified machine, but it is not a Tauri standalone build.
