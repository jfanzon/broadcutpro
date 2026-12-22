import { InsertElementCommand, BatchCommand } from "@/commands";

import { createAudioContext, resolveAudioBufferForAsset } from "@/media/audio";
import { transcriptionService } from "@/services/transcription/service";
import { DEFAULT_TRANSCRIPTION_SAMPLE_RATE } from "@/transcription/audio";
import { buildElementFromMedia } from "@/timeline/element-utils";

import { mediaTimeFromSeconds, mediaTimeToSeconds, ZERO_MEDIA_TIME } from "@/wasm";
import type { EditorCore } from "@/core";
import type { CreateVideoElement } from "@/timeline";

function words(text: string): Set<string> {
	return new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);
}

type Candidate = { clip: CreateVideoElement; text: string; start: number; end: number };

// Build a new scene so the current edit and its other tracks remain intact.
export async function buildScriptCut({ editor, script, onProgress }: {
	editor: EditorCore; script: string; onProgress: (message: string) => void;
}): Promise<number> {
	const projectId = editor.project.getActive().metadata.id;
	const baseTracks = editor.scenes.getActiveScene().tracks;
	const assets = editor.media.getAssets().filter((a) => a.type === "video" && a.duration && a.hasAudio !== false);
	const candidates: Candidate[] = [];
	for (let i = 0; i < assets.length; i++) {
		const asset = assets[i];
		onProgress(`Transcribing ${i + 1} of ${assets.length}: ${asset.name}`);
		const duration = mediaTimeFromSeconds({ seconds: asset.duration! });
		const element = buildElementFromMedia({
			mediaId: asset.id, mediaType: "video", name: asset.name, duration, startTime: ZERO_MEDIA_TIME,
		});
		if (element.type !== "video") continue;
		let buffer: AudioBuffer | null = null;
		try {
			// Native decoding also handles common MP4 audio without WebCodecs.
			const decoder = new OfflineAudioContext(1, 1, DEFAULT_TRANSCRIPTION_SAMPLE_RATE);
			buffer = await decoder.decodeAudioData(await asset.file.arrayBuffer());
		} catch {
			const context = createAudioContext({ sampleRate: DEFAULT_TRANSCRIPTION_SAMPLE_RATE });
			try { buffer = await resolveAudioBufferForAsset({ asset, audioContext: context }); }
			finally { await context.close(); }
		}
		if (!buffer) continue;
		const samples = new Float32Array(buffer.length);
		for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
			const data = buffer.getChannelData(channel);
			for (let n = 0; n < data.length; n++) samples[n] += data[n] / buffer.numberOfChannels;
		}
		const result = await transcriptionService.transcribe({ audioData: samples });
		if (!result.segments.length && result.text.trim()) {
			candidates.push({ clip: element, text: result.text, start: 0, end: asset.duration! });
		}
		for (const segment of result.segments) {
			if (segment.end > segment.start) candidates.push({ clip: element, text: segment.text, start: segment.start, end: segment.end });
		}
	}
	const chosen: Candidate[] = [];
	const available = [...candidates];
	for (const line of script.split(/(?<=[.!?])\s+|[\r\n]+/).filter((s) => s.trim())) {
		const terms = words(line);
		const ranked = available.map((c) => ({
			c, score: [...words(c.text + " " + c.clip.name)].filter((w) => terms.has(w)).length,
		})).sort((a, b) => b.score - a.score);
		if (!ranked[0]?.score) continue;
		chosen.push(ranked[0].c);
		available.splice(available.indexOf(ranked[0].c), 1);
	}
	if (!chosen.length) throw new Error("No matching speech found in the imported videos.");
	if (editor.project.getActive().metadata.id !== projectId) throw new Error("The active project changed.");
	const sceneId = await editor.scenes.createScene({ name: "Broadcast script cut", isMain: false });
	await editor.scenes.switchToScene({ sceneId });
	const trackId = editor.scenes.getActiveScene().tracks.main.id;
	let cursor = 0;
	const commands = chosen.map((c) => {
		const start = Math.max(0, c.start);
		const sourceSeconds = mediaTimeToSeconds({ time: c.clip.sourceDuration ?? c.clip.duration });
		const duration = Math.max(0, Math.min(c.end, sourceSeconds) - start);
		const ticks = mediaTimeFromSeconds({ seconds: duration });
		const element = {
			...c.clip, startTime: mediaTimeFromSeconds({ seconds: cursor }), duration: ticks,
			trimStart: mediaTimeFromSeconds({ seconds: start }),
			trimEnd: mediaTimeFromSeconds({ seconds: Math.max(0, sourceSeconds - start - duration) }),
		};
		cursor += duration;
		return new InsertElementCommand({ element, placement: { mode: "explicit", trackId } });
	});
	editor.command.execute({ command: new BatchCommand(commands) });
	return chosen.length;
}


