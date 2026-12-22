# BroadCut Pro performance benchmarks

## Current record

No baseline or post-change measurements are recorded yet. The supplied source archive has no Git metadata, and the app could not be built because Bun's workspace dependency installation fails on Windows with `EPERM`; therefore no built app is available for import, scrub, auto-cut, or export timing. Do not treat source instrumentation as measured performance.

Record results from the built desktop package on the same Windows machine before and after each optimization. Include CPU, GPU, RAM, storage type, Windows version, app build stamp, codec details, source dimensions/frame rate, warm/cold run, elapsed time, input-to-frame p50/p95, and preview FPS. Run each case three times and report median and range.

## Instrumentation

In a development build, use **Enable performance overlay** in the lower-right corner. The overlay rolls up render spans after 60 frames. **Export JSON** saves the current window as `broadcut-performance.json`. The browser console API `window.__renderPerfDump()` returns the same JSON string. Input-to-frame records the time between a pointer/keyboard/wheel input and the next completed render frame.

Instrumented span names include `media-import`, `media-conversion`, `alpha-media-conversion`, `auto-cut-total`, `auto-cut-transcribe`, `auto-cut-scan`, `auto-cut-commit`, `auto-cut-blur`, and `export`. Instrumentation is opt-in and records no timings until enabled.

## Fixture: 10-second transparent 4K MOV

Use FFmpeg to generate a deterministic animated RGBA clip. This requires a local FFmpeg build with the `qtrle` encoder:

```powershell
ffmpeg -f lavfi -i "testsrc2=size=3840x2160:rate=30:duration=10" -vf "format=rgba,colorchannelmixer=aa=0.5" -an -c:v qtrle -pix_fmt argb broadcut-alpha-4k-10s.mov
```

Record import wall time, time until the first usable preview, UI input-to-frame p50/p95 during import, peak process memory, and scrub FPS over 100 evenly spaced seeks after import. Confirm alpha is preserved in preview and export.

## Fixture: five-minute narration and 30-minute B-roll

Use one fixed five-minute narration WAV for all runs. Prefer a recorded, permission-cleared narration; publish its SHA-256 alongside the results so another run uses identical audio. Create the visual placeholder as follows, with FFmpeg available:

```powershell
ffmpeg -f lavfi -i "testsrc2=size=1280x720:rate=24:duration=1800" -an -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p broadcut-broll-30m.mp4
```

Duplicate the placeholder clip to cover 30 minutes on a separate video track and place the narration on an audio track. Record Whisper transcription time, visual scan time, commit time, blur time, total duration, cancellation response time, and input-to-frame p95 while the job runs. Record the number of speech segments and inserted clips so different workloads are not compared as if equivalent.

## Result table

| Build stamp | Machine | Fixture | Import / total | First preview | Scrub FPS | Input-to-frame p95 | Notes |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| Not measured | Not available | 4K alpha MOV | — | — | — | — | Built app unavailable in this environment. |
| Not measured | Not available | 5m narration + 30m B-roll | — | — | — | — | Built app unavailable in this environment. |
