# BroadCut Pro Studio

This source repository includes the Phase 1 BroadCut Pro editor changes and a Windows desktop verification package. The clean package was built with Next.js 16.1.3/webpack and launched successfully on the verification machine. See `docs/broadcut-phase1-audit.md` for evidence and remaining checks.

## Start the packaged app

Extract `releases/BroadCutPro-Desktop-Phase1-Verification.zip` to a writable folder and run `BroadCutPro.exe`. The current package uses a bundled Node server and Microsoft Edge app window on loopback port 3210. This is the current Phase 1 packaging architecture; the Tauri migration remains Phase 2 work.

The build stamp is shown in `broadcut-build-info.json` and appended to the local startup log. The embedded build commit identifies the source snapshot used for the application code.

## Build from source

See `apps/web/prepare-offline-model.ps1`, `apps/web/prepare-visual-model.ps1`, and `script/broadcut/build-desktop.ps1`. The source of truth for dependency versions is `bun.lock`; use Bun 1.2.18.

## Verification limits

The freeze test cannot currently load `opencut-wasm` under Bun 1.2.18 (`wasm.__wbindgen_start is not a function`). Full corrected tests and static checks remain outstanding. The current desktop build deliberately skips upstream TypeScript validation. See the Phase 1 audit before treating this snapshot as fully verified.
