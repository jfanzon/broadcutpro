# BroadCut Pro Studio

> This describes the supplied legacy Edge/Node package. Phase 1 source changes have not yet been verified in a newly built desktop package; see `docs/broadcut-phase1-audit.md` for evidence and limitations.

## Start

Extract the entire desktop ZIP to a writable folder. Run BroadCutPro.exe. Windows x64 and Microsoft Edge are required. The editor opens in a dedicated window and keeps projects in its local profile. Keep the extracted files together. The local window uses a loopback server on port 3210.

The supplied desktop archive contains local speech and visual model files. Sound search is not usable with the placeholder Freesound key in the current launcher build. The legacy AEP editor path requires a local Adobe After Effects installation. The planned Tauri app has not replaced these dependencies yet.

## Workspace

Imports brings media into the project. Effects contains clip effects and color controls. Transitions provides cuts, fades, movement, keyframe curves, freeze frame and pre-compose. Text includes captions and animation. Broadcast Essentials contains Auto cut, Lower thirds, and Logo & alpha. Select a layer to work on it.

## In-place auto cut

Place a voice-over on a timeline layer and B-roll clips on a separate video track. In Broadcast Essentials, choose the voice-over layer and B-roll track. Leave blur enabled to add the reference upper-right and lower-third blur regions to new cuts. Choose Auto cut in this composition. The selected B-roll track is recut over the voice-over range. Other layers remain in place. The local model samples footage and matches it to translated speech. Review the cuts, names, timing and blur coverage before broadcast. The fixed blur regions may need adjustment for each source.

## Transitions and layers

Select a layer and apply a stock preset. Import a BroadCut JSON preset or a rendered transition video. A rendered video is added at the playhead as a layer. Use a transparent video for overlays. CapCut's proprietary project and transition preset files are not directly supported. Export a rendered transition from an editor you have access to and import it as video.

A preset JSON can contain one object or an array of objects. Example

    {"name":"Soft fade","mode":"fade-both","seconds":0.5,"ease":"ease-in-out"}

Modes include cut, fade-in, fade-out, fade-both, slide-in and zoom-in. Curves include linear, ease-in, ease-out and ease-in-out. The duration field controls the applied preset.

Freeze frame captures the playhead frame from a selected normal-speed video. Pre-compose renders selected visual layers into a WebM proxy and keeps their editable source in Scenes. Changes to the source do not automatically update the proxy. Alpha encoding depends on the installed browser's codec support.

Text font controls can import local TTF, OTF and WOFF files. Imported fonts are stored in the local profile. Render frame rate can be selected in Export. The canvas selector changes the project dimensions and aspect ratio.

## Media and alpha

MOV, MKV, MXF, AVI, MTS and M2TS files are converted locally using the included FFmpeg tools. Clips with detected alpha are converted to VP9 WebM with alpha. Other clips are converted to H.264 MP4. Normal MP4 and WebM files can be imported directly. Conversion is limited to 1 GB per file and may take time. The conversion is lossy and source files remain untouched. Keep your originals. Browser codec support and alpha handling vary by machine. Verify transparency in preview and export. Green and blue screen keying is available in Broadcast Essentials.

## After Effects lower thirds

Open Broadcast Essentials, then Lower thirds. Choose an AEP file and edit its text in the right panel. Save an edited AEP copy. After Effects opens a local copy through its scripting interface. Save and close other AE projects first. Expression-controlled text is read-only. Editing a keyframed text layer replaces its text at every keyframe. Linked footage and fonts may need relinking. Enable script file access in After Effects preferences if prompted. Render the saved AEP in After Effects separately.

## Local data

Projects and imported media are saved in the dedicated Edge profile under the current user's Local AppData BroadCutPro folder. Keep a backup of important projects and original media. AI processing and codec conversion can be slow on older computers. The bundled models are intended to assist editors. Review all results before publication.

## Source and licenses

The source archive includes the MIT license and CLIP license notice. The supplied desktop archive includes a Node license notice and bundled FFmpeg executables. The build currently takes FFmpeg from `PATH`; its exact version, build flags, encoder set, and matching license/source reference are not recorded or checked by the script. Do not infer the shipped FFmpeg build's license from the generic source links in this historical guide. Additional dependency information is in the source lockfile.

## Development

Install Node.js 22, Bun 1.2.18, FFmpeg and FFprobe on Windows. Run `bun install --frozen-lockfile` at the repository root. Run `apps/web/prepare-offline-model.ps1` and `apps/web/prepare-visual-model.ps1` to fetch models, then run `script/broadcut/build-desktop.ps1` from a Git checkout. The .NET Framework C# compiler is required. Set `BROADCUT_FFMPEG_LICENSE` to include a license file for the FFmpeg executable you provide. The build script removes `.next` before building and requires a Git commit for the About/startup build stamp. Next's build typecheck remains suppressed for known upstream errors; run `bun x tsc --noEmit --project apps/web/tsconfig.json` separately.
