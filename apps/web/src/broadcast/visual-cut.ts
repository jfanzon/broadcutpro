import { AddTrackCommand, BatchCommand, InsertElementCommand } from "@/commands";
import { buildElementFromMedia } from "@/timeline/element-utils";
import { mediaTimeFromSeconds, ZERO_MEDIA_TIME } from "@/wasm";
import { transcriptionService } from "@/services/transcription/service";
import type { EditorCore } from "@/core";
import type { MediaAsset } from "@/media/types";

type Shot = { asset: MediaAsset; time: number; scores: number[] };
const time = (seconds: number) => mediaTimeFromSeconds({ seconds });

export function waitFor(video: HTMLVideoElement, event: "loadeddata" | "seeked", action: () => void) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer); video.removeEventListener(event, done); video.removeEventListener("error", fail);
    };
    const done = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error("Could not decode this video.")); };
    const timer = setTimeout(fail, 20000);
    video.addEventListener(event, done, { once: true }); video.addEventListener("error", fail, { once: true });
    action();
  });
}
export async function frameBlob(video: HTMLVideoElement, seconds: number): Promise<Blob> {
  if (Math.abs(video.currentTime - seconds) > 0.001)
    await waitFor(video, "seeked", () => { video.currentTime = seconds; });
  const canvas = document.createElement("canvas");
  canvas.width = 320; canvas.height = Math.max(2, Math.round(320 * video.videoHeight / video.videoWidth));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return await new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error("Could not capture frame.")), "image/jpeg", 0.85));
}
async function voiceTranslation(asset: MediaAsset) {
  const decoder = new OfflineAudioContext(1, 1, 16000);
  const buffer = await decoder.decodeAudioData(await asset.file.arrayBuffer());
  const samples = new Float32Array(buffer.length);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) samples[i] += data[i] / buffer.numberOfChannels;
  }
  return await transcriptionService.transcribe({ audioData: samples, translate: true });
}
export async function buildVisualCut({ editor, script, descriptions, voiceId, onProgress }: {
  editor: EditorCore; script: string; descriptions: string; voiceId: string; onProgress: (s: string) => void;
}) {
  const projectId = editor.project.getActive().metadata.id;
  const assets = editor.media.getAssets();
  const voice = assets.find(a => a.id === voiceId && a.duration);
  let lines = script.split(/(?<=[.!?])\s+|[\r\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 20);
  if (!lines.length) throw new Error("Add a script first.");
  const hints = descriptions.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 20);
  let labels = hints.length ? hints : lines;
  let ranges: { start: number; end: number }[] | undefined;
  if (voice) {
    onProgress("Translating the voice-over locally...");
    const translated = await voiceTranslation(voice);
    const segments = translated.segments.filter(s => s.end > s.start && s.text.trim()).slice(0, 20);
    if (!hints.length && segments.length) {
      labels = segments.map(s => s.text.trim());
      ranges = segments.map(s => ({ start: s.start, end: s.end }));
    }
  }
  labels = labels.map(s => s.slice(0, 300));
  const queryLabels = [...labels];
  if (queryLabels.length === 1) queryLabels.push("an unrelated scene");
  const videos = assets.filter(a => a.type === "video" && a.duration && a.id !== voiceId);
  if (!videos.length) throw new Error("Import B-roll into Media first.");
  const shots: Shot[] = [];
  const step = Math.max(4, videos.reduce((n, a) => n + (a.duration || 0), 0) / 120);
  for (let a = 0; a < videos.length; a++) {
    const asset = videos[a], duration = asset.duration!;
    const video = document.createElement("video"), url = URL.createObjectURL(asset.file);
    video.muted = true; video.preload = "auto"; video.playsInline = true;
    try {
      await waitFor(video, "loadeddata", () => { video.src = url; video.load(); });
      for (let start = 0; start < duration; start += step) {
        const t = Math.min(Math.max(0, duration - 0.05), start + Math.min(step, duration - start) / 2);
        onProgress("Scanning " + asset.name + " (" + Math.round(t) + "s of " + Math.round(duration) + "s)");
        const image = await frameBlob(video, t);
        const form = new FormData(); form.set("image", image, "frame.jpg"); form.set("labels", JSON.stringify(queryLabels));
        const response = await fetch("/api/visual-match", { method: "POST", body: form });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Visual matching failed.");
        shots.push({ asset, time: t, scores: result.scores });
      }
    } finally { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); }
  }
  if (!shots.length) throw new Error("No frames could be sampled.");
  if (editor.project.getActive().metadata.id !== projectId) throw new Error("The active project changed.");
  const sceneId = await editor.scenes.createScene({ name: "Broadcast visual cut", isMain: false });
  await editor.scenes.switchToScene({ sceneId });
  const trackId = editor.scenes.getActiveScene().tracks.main.id;
  const commands = [];
  const total = voice?.duration || labels.length * 4;
  const used = new Set<Shot>();
  for (let i = 0; i < labels.length; i++) {
    const ranked = [...shots].sort((a, b) =>
      (b.scores[i] - (used.has(b) ? 2 : 0)) - (a.scores[i] - (used.has(a) ? 2 : 0)));
    const shot = ranked[0]; used.add(shot);
    const begin = ranges?.[i]?.start ?? total * i / labels.length;
    const end = ranges?.[i]?.end ?? total * (i + 1) / labels.length;
    const duration = Math.min(end - begin, shot.asset.duration!);
    const start = Math.max(0, Math.min(shot.time - duration / 2, shot.asset.duration! - duration));
    const element = buildElementFromMedia({ mediaId: shot.asset.id, mediaType: "video",
      name: shot.asset.name, duration: time(duration), startTime: time(begin) });
    if (element.type !== "video") continue;
    commands.push(new InsertElementCommand({ placement: { mode: "explicit", trackId }, element: {
      ...element, sourceDuration: time(shot.asset.duration!), trimStart: time(start),
      trimEnd: time(Math.max(0, shot.asset.duration! - start - duration)), isSourceAudioEnabled: false,
    } }));
  }
  if (voice) {
    const track = new AddTrackCommand({ type: "audio" });
    const element = buildElementFromMedia({ mediaId: voice.id, mediaType: "audio", name: voice.name,
      duration: time(voice.duration!), startTime: ZERO_MEDIA_TIME });
    commands.push(track, new InsertElementCommand({ element, placement: { mode: "explicit", trackId: track.getTrackId() } }));
  }
  editor.command.execute({ command: new BatchCommand(commands) });
  return labels.length;
}