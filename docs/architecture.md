# Desktop architecture

## Current packaged build

The supplied desktop package runs a bundled Node server and opens it in Microsoft Edge on `127.0.0.1:3210`. The source also contains `apps/desktop`, a GPUI stub. This is the current state, not the target architecture.

## Target

The desktop editor will live in `apps/desktop-tauri`, using Tauri 2 to host the existing React editor in WebView2. It is a Windows desktop application, not a native-widget application. The GPUI stub in `apps/desktop` is parked and is not the migration target.

Business and platform services will move into Rust crates and be exposed through allowlisted Tauri commands with progress and cancellation events. The desktop app must not run a local HTTP listener or require Node or Edge as separately installed applications. Project data belongs under `%LOCALAPPDATA%\BroadCutPro`; migration from the current Edge profile must preserve the original profile.

## Migration status

The Tauri shell and IPC migration have not started. The existing Next API routes and C# launcher remain in the source and packaged build. No standalone Tauri installer or portable archive is available yet.
