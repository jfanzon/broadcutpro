import type { Command } from "@/commands";
import {
	BatchCommand,
	DeleteElementsCommand,
	InsertElementCommand,
} from "@/commands";
import { buildElementFromMedia } from "@/timeline/element-utils";
import {
	mediaTimeFromSeconds,
	mediaTimeToSeconds,
	type MediaTime,
} from "@/wasm";
import { transcriptionService } from "@/services/transcription/service";
import { frameBlob, waitFor } from "./visual-cut";
import { addBroadcastBlur, fullNewsLayout } from "./edits";
import type { EditorCore } from "@/core";
import type { VideoElement, ElementRef } from "@/timeline";
import {
	measureSpanAsync,
	measureSpanSync,
	recordSpan,
} from "@/diagnostics/render-perf";

const sec = (v: MediaTime) => mediaTimeToSeconds({ time: v });
const tm = (seconds: number) =>
	mediaTimeFromSeconds({ seconds: Math.max(0, seconds) });
type Shot = {
	clip: VideoElement;
	assetId: string;
	source: number;
	lo: number;
	hi: number;
	scores: number[];
};

export function autoCutInPlace(
	editor: EditorCore,
	voiceRef: ElementRef,
	brollTrackId: string,
	blur: boolean,
	onProgress: (s: string) => void,
) {
	return measureSpanAsync({
		name: "auto-cut-total",
		fn: () =>
			runAutoCutInPlace(editor, voiceRef, brollTrackId, blur, onProgress),
	});
}

async function runAutoCutInPlace(
	editor: EditorCore,
	voiceRef: ElementRef,
	brollTrackId: string,
	blur: boolean,
	onProgress: (s: string) => void,
) {
	const scene = editor.scenes.getActiveScene(),
		tracks = [
			...scene.tracks.overlay,
			scene.tracks.main,
			...scene.tracks.audio,
		];
	const voice = tracks
		.find((t) => t.id === voiceRef.trackId)
		?.elements.find((e) => e.id === voiceRef.elementId);
	if (
		!voice ||
		(voice.type !== "audio" && voice.type !== "video") ||
		!("mediaId" in voice)
	)
		throw new Error("Choose a voice-over layer.");
	const track = tracks.find((t) => t.id === brollTrackId);
	if (!track || track.type !== "video" || track.id === voiceRef.trackId)
		throw new Error("Choose a separate B-roll video track.");
	const clips = track.elements.filter(
		(e): e is VideoElement => e.type === "video",
	);
	if (!clips.length) throw new Error("The B-roll track has no video clips.");
	if (clips.some((c) => c.retime && c.retime.rate !== 1))
		throw new Error("Use normal-speed B-roll clips.");
	const trackId = track.id;
	const assets = editor.media.getAssets(),
		voiceAsset = assets.find((a) => a.id === voice.mediaId);
	if (!voiceAsset) throw new Error("Voice-over media is unavailable.");
	onProgress("Translating voice-over locally...");
	const decoder = new OfflineAudioContext(1, 1, 16000);
	const audio = await decoder.decodeAudioData(
		await voiceAsset.file.arrayBuffer(),
	);
	const offset = Math.round(sec(voice.trimStart) * 16000),
		count = Math.min(
			Math.round(sec(voice.duration) * 16000),
			audio.length - offset,
		);
	if (count <= 0)
		throw new Error("Voice-over has no audio in its selected range.");
	const samples = new Float32Array(count);
	for (let ch = 0; ch < audio.numberOfChannels; ch++) {
		const data = audio.getChannelData(ch).subarray(offset, offset + count);
		for (let i = 0; i < data.length; i++)
			samples[i] += data[i] / audio.numberOfChannels;
	}
	const transcript = await measureSpanAsync({
		name: "auto-cut-transcribe",
		fn: () =>
			transcriptionService.transcribe({ audioData: samples, translate: true }),
	});
	const segments = transcript.segments.filter(
		(s) => s.text.trim() && s.end > s.start,
	);
	if (!segments.length)
		throw new Error("No speech detected in the voice-over.");
	if (segments.length > 24)
		throw new Error("Use a voice-over with up to 24 speech segments.");
	const labels = segments.map((s) => s.text.trim().slice(0, 300));
	const query =
		labels.length === 1 ? [...labels, "an unrelated scene"] : labels;
	const shots: Shot[] = [];
	const step = Math.max(
		3,
		clips.reduce((n, c) => n + sec(c.duration), 0) / 120,
	);
	const scanStarted = performance.now();
	try {
		for (const clip of clips) {
			const asset = assets.find((a) => a.id === clip.mediaId);
			if (!asset) continue;
			const lo = sec(clip.trimStart),
				hi = lo + sec(clip.duration);
			const video = document.createElement("video"),
				url = URL.createObjectURL(asset.file);
			video.muted = true;
			video.preload = "auto";
			video.playsInline = true;
			try {
				await waitFor(video, "loadeddata", () => {
					video.src = url;
					video.load();
				});
				for (let s = lo; s < hi; s += step) {
					const t = Math.min(hi - 0.001, s + Math.min(step, hi - s) / 2);
					onProgress(`Scanning ${clip.name} at ${Math.round(t)}s...`);
					const image = await frameBlob(video, t),
						form = new FormData();
					form.set("image", image, "frame.jpg");
					form.set("labels", JSON.stringify(query));
					const response = await fetch("/api/visual-match", {
						method: "POST",
						body: form,
					});
					const result = await response.json();
					if (!response.ok)
						throw new Error(result.error || "Visual matching failed.");
					shots.push({
						clip,
						assetId: asset.id,
						source: t,
						lo,
						hi,
						scores: result.scores,
					});
				}
			} finally {
				video.removeAttribute("src");
				video.load();
				URL.revokeObjectURL(url);
			}
		}
	} finally {
		recordSpan({
			name: "auto-cut-scan",
			durationMs: performance.now() - scanStarted,
			flushImmediately: true,
		});
	}
	if (!shots.length) throw new Error("No B-roll frames could be scanned.");
	if (editor.scenes.getActiveScene().id !== scene.id)
		throw new Error("The active composition changed.");
	const begin = sec(voice.startTime),
		finish = begin + count / 16000;
	const affected = clips.filter(
		(c) =>
			sec(c.startTime) < finish && sec(c.startTime) + sec(c.duration) > begin,
	);
	const other = track.elements.filter(
		(e) =>
			e.type !== "video" &&
			sec(e.startTime) < finish &&
			sec(e.startTime) + sec(e.duration) > begin,
	);
	if (other.length)
		throw new Error(
			"The B-roll track contains overlapping still images. Move them first.",
		);
	const commands: Command[] = [];
	if (affected.length)
		commands.push(
			new DeleteElementsCommand({
				elements: affected.map((c) => ({ trackId: track.id, elementId: c.id })),
			}),
		);
	function keep(c: VideoElement, from: number, to: number) {
		if (to - from < 0.001) return;
		const start = sec(c.startTime),
			end = start + sec(c.duration),
			{ id: _id, ...rest } = c;
		commands.push(
			new InsertElementCommand({
				placement: { mode: "explicit", trackId },
				element: {
					...rest,
					startTime: tm(from),
					duration: tm(to - from),
					trimStart: tm(sec(c.trimStart) + from - start),
					trimEnd: tm(sec(c.trimEnd) + end - to),
				},
			}),
		);
	}
	for (const c of affected) {
		const start = sec(c.startTime),
			end = start + sec(c.duration);
		if (start < begin) keep(c, start, begin);
		if (end > finish) keep(c, finish, end);
	}
	const inserts: InsertElementCommand[] = [],
		used = new Set<Shot>();
	for (let i = 0; i < segments.length; i++) {
		let cursor = begin + (i === 0 ? 0 : segments[i].start);
		const end =
			begin + (i + 1 < segments.length ? segments[i + 1].start : count / 16000);
		while (end - cursor > 0.001) {
			const ranked = [...shots].sort(
				(a, b) =>
					b.scores[i] -
					(used.has(b) ? 3 : 0) -
					(a.scores[i] - (used.has(a) ? 3 : 0)),
			);
			const shot = ranked[0];
			used.add(shot);
			const length = Math.min(end - cursor, shot.hi - shot.lo);
			if (length < 0.001) break;
			const source = Math.max(
				shot.lo,
				Math.min(shot.source - length / 2, shot.hi - length),
			);
			const asset = assets.find((a) => a.id === shot.assetId);
			if (!asset)
				throw new Error("A B-roll source disappeared during the scan.");
			const element = buildElementFromMedia({
				mediaId: asset.id,
				mediaType: "video",
				name: shot.clip.name,
				duration: tm(length),
				startTime: tm(cursor),
			});
			if (element.type !== "video") break;
			const cmd = new InsertElementCommand({
				placement: { mode: "explicit", trackId: track.id },
				element: {
					...element,
					sourceDuration: tm(asset.duration || shot.hi),
					trimStart: tm(source),
					trimEnd: tm((asset.duration || shot.hi) - source - length),
					isSourceAudioEnabled: false,
				},
			});
			inserts.push(cmd);
			commands.push(cmd);
			cursor += length;
		}
	}
	measureSpanSync({
		name: "auto-cut-commit",
		fn: () => editor.command.execute({ command: new BatchCommand(commands) }),
	});
	if (blur) {
		const blurStarted = performance.now();
		const updated = editor.scenes.getActiveScene().tracks;
		const ids = new Set(inserts.map((c) => c.getElementId()));
		for (const track of [...updated.overlay, updated.main])
			for (const clip of track.elements)
				if (clip.type === "video" && ids.has(clip.id))
					addBroadcastBlur(editor, clip, fullNewsLayout(clip));
		recordSpan({
			name: "auto-cut-blur",
			durationMs: performance.now() - blurStarted,
			flushImmediately: true,
		});
	}
	return inserts.length;
}
