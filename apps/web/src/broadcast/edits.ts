import { AddTrackCommand, BatchCommand, InsertElementCommand } from "@/commands";
import { buildDefaultEffectInstance } from "@/effects";
import { generateUUID } from "@/utils/id";
import { mediaTimeFromSeconds, mediaTimeToSeconds, roundMediaTime } from "@/wasm";
import type { EditorCore } from "@/core";
import type { ElementRef, VideoElement } from "@/timeline";
import type { RectangleMask } from "@/masks/types";

export type BroadcastRegion = {
	x: number; y: number; width: number; height: number;
	start: number; end: number;
};

export const NEWS_LAYOUT = [
	{ x: 0.775, y: 0.015, width: 0.165, height: 0.09 },
	{ x: 0, y: 0.785, width: 1, height: 0.215 },
];

export function selectedVideo(editor: EditorCore): { ref: ElementRef; clip: VideoElement } | null {
	const refs = editor.selection.getSelectedElements();
	if (refs.length !== 1) return null;
	const clip = editor.timeline.getElementsWithTracks({ elements: refs })[0]?.element;
	return clip?.type === "video" ? { ref: refs[0], clip } : null;
}

// The blurred copy is masked to the source rectangle. The original stays on its track.
export function addBroadcastBlur(editor: EditorCore, clip: VideoElement, regions: BroadcastRegion[]) {
	const commands = [];
	for (const region of regions) {
		if (region.end <= region.start || region.width <= 0 || region.height <= 0) continue;
		const track = new AddTrackCommand({ type: "video", index: 0 });
		const mask: RectangleMask = {
			id: generateUUID(), type: "rectangle",
			params: {
				centerX: region.x + region.width / 2 - 0.5,
				centerY: region.y + region.height / 2 - 0.5,
				width: region.width, height: region.height, rotation: 0, scale: 1,
				feather: 0, inverted: false, strokeColor: "#ffffff", strokeWidth: 0, strokeAlign: "center",
			},
		};
		const blur = buildDefaultEffectInstance({ effectType: "blur" });
		blur.params = { ...blur.params, intensity: 100 };
		const start = mediaTimeFromSeconds({ seconds: region.start });
		const duration = mediaTimeFromSeconds({ seconds: region.end - region.start });
		const sourceAdvance = start;
		const { id: _id, ...copy } = clip;
		commands.push(track, new InsertElementCommand({
			placement: { mode: "explicit", trackId: track.getTrackId() },
			element: {
				...copy, name: "Broadcast blur", startTime: roundMediaTime({ time: clip.startTime + start }),
				duration, trimStart: roundMediaTime({ time: clip.trimStart + sourceAdvance }),
				trimEnd: roundMediaTime({ time: clip.trimEnd + clip.duration - start - duration }),
				isSourceAudioEnabled: false, masks: [mask], effects: [...(clip.effects ?? []), blur],
			},
		}));
	}
	if (commands.length) editor.command.execute({ command: new BatchCommand(commands) });
}

export function fullNewsLayout(clip: VideoElement): BroadcastRegion[] {
	return NEWS_LAYOUT.map((r) => ({ ...r, start: 0, end: mediaTimeToSeconds({ time: clip.duration }) }));
}
