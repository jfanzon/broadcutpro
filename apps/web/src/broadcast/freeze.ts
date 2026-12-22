import {
	BatchCommand,
	DeleteElementsCommand,
	InsertElementCommand,
	UpdateElementsCommand,
} from "@/commands";
import type { EditorCore } from "@/core";
import { processMediaAssets } from "@/media/processing";
import type { MediaAsset } from "@/media/types";
import { buildElementFromMedia } from "@/timeline/element-utils";
import {
	mediaTimeFromSeconds,
	mediaTimeToSeconds,
	type MediaTime,
} from "@/wasm";

export type FreezeMode = "replace" | "ripple";

export interface FreezeSettings {
	holdSeconds: number;
	mode: FreezeMode;
}

export interface FreezeTimelinePlan {
	left: { start: number; duration: number; trimEndDelta: number } | null;
	still: { start: number; duration: number };
	tail: { start: number; duration: number; trimStart: number } | null;
}

export interface FreezeMediaServices {
	captureFrame: (params: { file: File; sourceTime: number }) => Promise<Blob>;
	saveFrame: (params: {
		editor: EditorCore;
		file: File;
	}) => Promise<Pick<MediaAsset, "id" | "name">>;
}

export function buildFreezeTimelinePlan({
	clipStart,
	clipEnd,
	playhead,
	trimStart,
	holdSeconds,
	mode,
}: {
	clipStart: number;
	clipEnd: number;
	playhead: number;
	trimStart: number;
	holdSeconds: number;
	mode: FreezeMode;
}): FreezeTimelinePlan {
	const holdLength =
		mode === "replace" ? Math.min(holdSeconds, clipEnd - playhead) : holdSeconds;
	const resumeAt = playhead + holdLength;
	const sourceAtPlayhead = trimStart + playhead - clipStart;
	return {
		left:
			playhead > clipStart
				? {
						start: clipStart,
						duration: playhead - clipStart,
						trimEndDelta: clipEnd - playhead,
					}
				: null,
		still: { start: playhead, duration: holdLength },
		tail:
			(mode === "replace" ? resumeAt < clipEnd : playhead < clipEnd)
				? {
						start: resumeAt,
						duration:
							mode === "replace" ? clipEnd - resumeAt : clipEnd - playhead,
						trimStart:
							sourceAtPlayhead + (mode === "replace" ? holdLength : 0),
					}
				: null,
	};
}

const SETTINGS_KEY = "broadcut-freeze-settings";
const DEFAULT_SETTINGS: FreezeSettings = { holdSeconds: 0.5, mode: "replace" };

export function getFreezeSettings(): FreezeSettings {
	if (typeof localStorage === "undefined") return DEFAULT_SETTINGS;
	try {
		const stored: unknown = JSON.parse(
			localStorage.getItem(SETTINGS_KEY) ?? "null",
		);
		if (!stored || typeof stored !== "object") return DEFAULT_SETTINGS;
		const settings = stored as Partial<FreezeSettings>;
		return {
			holdSeconds:
				typeof settings.holdSeconds === "number" &&
				Number.isFinite(settings.holdSeconds)
					? Math.max(0.04, Math.min(30, settings.holdSeconds))
					: DEFAULT_SETTINGS.holdSeconds,
			mode: settings.mode === "ripple" ? "ripple" : "replace",
		};
	} catch {
		return DEFAULT_SETTINGS;
	}
}

export function saveFreezeSettings(settings: FreezeSettings): FreezeSettings {
	const normalized = {
		holdSeconds: Math.max(0.04, Math.min(30, settings.holdSeconds)),
		mode: settings.mode,
	};
	try {
		localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalized));
	} catch {
		// The current session still uses the selected settings when storage is unavailable.
	}
	return normalized;
}

export async function freezeSelectedFrame(
	editor: EditorCore,
	{ holdSeconds, mode }: FreezeSettings = getFreezeSettings(),
	services: FreezeMediaServices = defaultFreezeMediaServices,
): Promise<void> {
	const items = editor.timeline.getElementsWithTracks({
		elements: editor.selection.getSelectedElements(),
	});
	const item = items[0];
	if (items.length !== 1 || item.element.type !== "video") {
		throw new Error("Select one video layer.");
	}
	const { element, track } = item;
	if (element.retime && element.retime.rate !== 1) {
		throw new Error("Freeze requires a normal-speed clip.");
	}

	const toSeconds = (value: MediaTime) => mediaTimeToSeconds({ time: value });
	const toTime = (seconds: number) => mediaTimeFromSeconds({ seconds });
	const playhead = toSeconds(editor.playback.getCurrentTime());
	const clipStart = toSeconds(element.startTime);
	const clipEnd = clipStart + toSeconds(element.duration);
	if (playhead < clipStart || playhead >= clipEnd) {
		throw new Error("Move the playhead inside the selected clip.");
	}
	if (mode === "ripple") {
		const scene = editor.scenes.getActiveSceneOrNull();
		const tracks = scene
			? [scene.tracks.main, ...scene.tracks.overlay, ...scene.tracks.audio]
			: [];
		const spanningElements = tracks.flatMap((candidateTrack) =>
			candidateTrack.elements
				.filter((candidate) => candidate.id !== element.id)
				.filter((candidate) => {
					const start = toSeconds(candidate.startTime);
					const end = start + toSeconds(candidate.duration);
					return start < playhead && playhead < end;
				})
				.map((candidate) => candidate.name),
		);
		if (spanningElements.length > 0) {
			throw new Error(
				"Ripple freeze is blocked because another timeline element spans the playhead. Split or trim overlapping audio and overlays, then try again.",
			);
		}
	}
	const asset = editor.media
		.getAssets()
		.find((candidate) => candidate.id === element.mediaId);
	if (!asset) throw new Error("Source media unavailable.");

	const sourceTime = toSeconds(element.trimStart) + playhead - clipStart;
	const blob = await services.captureFrame({ file: asset.file, sourceTime });
	const file = new File(
		[blob],
		`Freeze ${element.name.replace(/\.[^.]+$/, "")}.png`,
		{ type: "image/png" },
	);
	const still = await services.saveFrame({ editor, file });
	if (!still) throw new Error("Could not save the frame.");

	const plan = buildFreezeTimelinePlan({
		clipStart,
		clipEnd,
		playhead,
		trimStart: toSeconds(element.trimStart),
		holdSeconds,
		mode,
	});
	const commands = [];
	if (plan.left) {
		commands.push(
			new UpdateElementsCommand({
				updates: [
					{
						trackId: track.id,
						elementId: element.id,
						patch: {
							duration: toTime(plan.left.duration),
							trimEnd: toTime(
								toSeconds(element.trimEnd) + plan.left.trimEndDelta,
							),
						},
					},
				],
			}),
		);
	} else {
		commands.push(
			new DeleteElementsCommand({
				elements: [{ trackId: track.id, elementId: element.id }],
			}),
		);
	}

	const image = buildElementFromMedia({
		mediaId: still.id,
		mediaType: "image",
		name: still.name,
		duration: toTime(plan.still.duration),
		startTime: toTime(plan.still.start),
	});
	commands.push(
		new InsertElementCommand({
			element: image,
			placement: { mode: "explicit", trackId: track.id },
		}),
	);

	if (plan.tail) {
		const { id: _id, ...remaining } = element;
		commands.push(
			new InsertElementCommand({
				element: {
					...remaining,
					startTime: toTime(plan.tail.start),
					duration: toTime(plan.tail.duration),
					trimStart: toTime(plan.tail.trimStart),
				},
				placement: { mode: "explicit", trackId: track.id },
			}),
		);
	}

	if (mode === "ripple") {
		const activeScene = editor.scenes.getActiveSceneOrNull();
		const elementRefs = activeScene
			? [
					activeScene.tracks.main,
					...activeScene.tracks.overlay,
					...activeScene.tracks.audio,
				].flatMap((candidateTrack) =>
					candidateTrack.elements.map((candidate) => ({
						trackId: candidateTrack.id,
						elementId: candidate.id,
					})),
				)
			: [];
		const updates = editor.timeline
			.getElementsWithTracks({ elements: elementRefs })
			.filter(({ element: candidate }) => candidate.id !== element.id)
			.filter(
				({ element: candidate }) => toSeconds(candidate.startTime) >= playhead,
			)
			.map(({ element: candidate, track: candidateTrack }) => ({
				trackId: candidateTrack.id,
				elementId: candidate.id,
				patch: {
					startTime: toTime(
						toSeconds(candidate.startTime) + plan.still.duration,
					),
				},
			}));
		if (updates.length) commands.push(new UpdateElementsCommand({ updates }));
	}

	editor.command.execute({ command: new BatchCommand(commands) });
}

const defaultFreezeMediaServices: FreezeMediaServices = {
	async captureFrame({ file, sourceTime }) {
		const video = document.createElement("video");
		const url = URL.createObjectURL(file);
		video.muted = true;
		video.preload = "auto";
		try {
			await new Promise<void>((resolve, reject) => {
				video.onloadeddata = () => resolve();
				video.onerror = () => reject(new Error("Video decode failed."));
				video.src = url;
			});
			if (Math.abs(video.currentTime - sourceTime) > 0.001) {
				await new Promise<void>((resolve, reject) => {
					video.onseeked = () => resolve();
					video.onerror = () => reject(new Error("Video seek failed."));
					video.currentTime = sourceTime;
				});
			}
			const canvas = document.createElement("canvas");
			canvas.width = video.videoWidth;
			canvas.height = video.videoHeight;
			const context = canvas.getContext("2d");
			if (!context) throw new Error("Canvas unavailable.");
			context.drawImage(video, 0, 0);
			return await new Promise<Blob>((resolve, reject) =>
				canvas.toBlob(
					(result) =>
						result
							? resolve(result)
							: reject(new Error("Frame capture failed.")),
					"image/png",
				),
			);
		} finally {
			video.removeAttribute("src");
			video.load();
			URL.revokeObjectURL(url);
		}
	},
	async saveFrame({ editor, file }) {
		const processed = await processMediaAssets({ files: [file] });
		if (!processed[0]) throw new Error("Could not save the frame.");
		const saved = await editor.media.addMediaAsset({
			projectId: editor.project.getActive().metadata.id,
			asset: processed[0],
		});
		if (!saved) throw new Error("Could not save the frame.");
		return saved;
	},
};
