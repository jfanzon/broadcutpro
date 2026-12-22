import { describe, expect, test } from "bun:test";
import type { EditorCore } from "@/core";
import type { TimelineElement, TimelineTrack, VideoElement } from "@/timeline";
import { mediaTimeFromSeconds, mediaTimeToSeconds } from "@/wasm";
import { buildFreezeTimelinePlan, freezeSelectedFrame } from "../freeze";

const ticks = (seconds: number) => mediaTimeFromSeconds({ seconds });
const seconds = (time: number) => mediaTimeToSeconds({ time: time as never });

function clip({
	start = 0,
	duration = 10,
	type = "video",
	retime,
}: {
	start?: number;
	duration?: number;
	type?: "video" | "image";
	retime?: { rate: number };
} = {}): VideoElement {
	return {
		id: "clip-1",
		name: "clip.mov",
		type,
		mediaId: "asset-1",
		startTime: ticks(start),
		duration: ticks(duration),
		trimStart: ticks(0),
		trimEnd: ticks(0),
		sourceDuration: ticks(30),
		...(retime ? { retime } : {}),
	} as VideoElement;
}

function fakeEditor({
	playhead = 4,
	selectedClip = clip(),
	otherElements = [],
}: {
	playhead?: number;
	selectedClip?: TimelineElement;
	otherElements?: Array<{ trackId: string; element: TimelineElement }>;
} = {}) {
	const clipTrack = {
		id: "main",
		type: "video",
		elements: [selectedClip],
	} as unknown as TimelineTrack;
	const otherTracks = new Map<string, TimelineTrack>();
	for (const { trackId, element } of otherElements) {
		const track = otherTracks.get(trackId) ?? {
			id: trackId,
			type: element.type === "audio" ? "audio" : "video",
			elements: [],
		};
		track.elements.push(element);
		otherTracks.set(trackId, track as TimelineTrack);
	}
	const scene = {
		id: "scene-1",
		tracks: {
			main: clipTrack,
			overlay: [...otherTracks.values()].filter((track) => track.id !== "audio"),
			audio: [...otherTracks.values()].filter((track) => track.id === "audio"),
		},
	};
	const refs = [
		{ trackId: clipTrack.id, elementId: selectedClip.id },
		...otherElements.map(({ trackId, element }) => ({ trackId, elementId: element.id })),
	];
	const commands: unknown[] = [];
	const editor = {
		selection: { getSelectedElements: () => [refs[0]] },
		playback: { getCurrentTime: () => ticks(playhead) },
		scenes: {
			getActiveScene: () => scene,
			getActiveSceneOrNull: () => scene,
		},
		timeline: {
			getElementsWithTracks: ({ elements }: { elements: typeof refs }) =>
				elements.flatMap((ref) => {
					const track =
						ref.trackId === clipTrack.id
							? clipTrack
							: otherTracks.get(ref.trackId);
					const item = track?.elements.find((candidate) => candidate.id === ref.elementId);
					return track && item ? [{ track, element: item }] : [];
				}),
		},
		media: {
			getAssets: () => [{ id: "asset-1", file: new File(["video"], "clip.mov") }],
			addMediaAsset: async () => ({ id: "still-1", name: "Freeze clip.png" }),
		},
		project: { getActive: () => ({ metadata: { id: "project-1" } }) },
		command: { execute: ({ command }: { command: unknown }) => commands.push(command) },
	};
	return { editor: editor as unknown as EditorCore, commands, scene };
}

const fakeServices = {
	captureFrame: async () => new Blob(["frame"], { type: "image/png" }),
	saveFrame: async () => ({ id: "still-1", name: "Freeze clip.png" }),
};

function batchCommands(commands: unknown[]) {
	return (
		commands[0] as {
			commands: Array<{
				element?: TimelineElement;
				updates?: Array<{
					trackId: string;
					elementId: string;
					patch: Partial<TimelineElement>;
				}>;
			}>;
		}
	).commands;
}

describe("freezeSelectedFrame", () => {
	test("runs the 0-10 second replace example with a 0.5 second hold", async () => {
		const plan = buildFreezeTimelinePlan({
			clipStart: 0,
			clipEnd: 10,
			playhead: 4,
			trimStart: 0,
			holdSeconds: 0.5,
			mode: "replace",
		});
		expect(plan.left).toEqual({ start: 0, duration: 4, trimEndDelta: 6 });
		expect(plan.still).toEqual({ start: 4, duration: 0.5 });
		expect(plan.tail).toEqual({ start: 4.5, duration: 5.5, trimStart: 4.5 });
		const { editor, commands } = fakeEditor();
		await freezeSelectedFrame(editor, { holdSeconds: 0.5, mode: "replace" }, fakeServices);
		const inserted = batchCommands(commands).flatMap((command) =>
			command.element ? [command.element] : [],
		);
		const still = inserted.find((element) => element.type === "image");
		const tail = inserted.find((element) => element.type === "video");
		expect(still && seconds(still.startTime)).toBe(4);
		expect(still && seconds(still.duration)).toBe(0.5);
		expect(tail && seconds(tail.startTime)).toBe(4.5);
		expect(tail && seconds(tail.duration)).toBe(5.5);
		expect(tail && seconds(tail.trimStart)).toBe(4.5);
	});

	test("plans the 0-10 second ripple example and shifts later elements", async () => {
		const plan = buildFreezeTimelinePlan({
			clipStart: 0,
			clipEnd: 10,
			playhead: 4,
			trimStart: 0,
			holdSeconds: 0.5,
			mode: "ripple",
		});
		expect(plan.left?.duration).toBe(4);
		expect(plan.still).toEqual({ start: 4, duration: 0.5 });
		expect(plan.tail).toEqual({ start: 4.5, duration: 6, trimStart: 4 });

		const later = {
			id: "later",
			name: "later.mov",
			type: "video",
			mediaId: "asset-1",
			startTime: ticks(12),
			duration: ticks(2),
			trimStart: ticks(0),
			trimEnd: ticks(0),
		} as VideoElement;
		const { editor, commands } = fakeEditor({
			otherElements: [{ trackId: "later-track", element: later }],
		});
		await freezeSelectedFrame(editor, { holdSeconds: 0.5, mode: "ripple" }, fakeServices);
		const updates = batchCommands(commands)
			.flatMap((command) => command.updates ?? [])
			.find((update) => update.elementId === "later");
		expect(updates && seconds(updates.patch.startTime as number)).toBe(12.5);
		const tail = batchCommands(commands)
			.flatMap((command) => (command.element ? [command.element] : []))
			.find((element) => element.type === "video");
		expect(tail && seconds(tail.startTime)).toBe(4.5);
		expect(tail && seconds(tail.duration)).toBe(6);
		expect(tail && seconds(tail.trimStart)).toBe(4);
	});

	test("freeze at clip start deletes the source clip; near the end leaves no tail", async () => {
		const startPlan = buildFreezeTimelinePlan({
			clipStart: 0,
			clipEnd: 10,
			playhead: 0,
			trimStart: 0,
			holdSeconds: 0.5,
			mode: "replace",
		});
		expect(startPlan.left).toBeNull();
		expect(startPlan.tail?.start).toBe(0.5);
		const endPlan = buildFreezeTimelinePlan({
			clipStart: 0,
			clipEnd: 10,
			playhead: 9.8,
			trimStart: 0,
			holdSeconds: 0.5,
			mode: "replace",
		});
		expect(endPlan.still.start).toBe(9.8);
		expect(endPlan.still.duration).toBeCloseTo(0.2);
		expect(endPlan.tail).toBeNull();
	});

	test("rejects no selection, non-video media, and retimed clips", async () => {
		const empty = fakeEditor();
		(empty.editor.selection as { getSelectedElements: () => unknown[] }).getSelectedElements = () => [];
		await expect(
			freezeSelectedFrame(empty.editor, undefined, fakeServices),
		).rejects.toThrow("Select one video layer.");

		const still = fakeEditor({ selectedClip: clip({ type: "image" }) });
		await expect(
			freezeSelectedFrame(still.editor, undefined, fakeServices),
		).rejects.toThrow("Select one video layer.");

		const retimed = fakeEditor({ selectedClip: clip({ retime: { rate: 2 } }) });
		await expect(
			freezeSelectedFrame(retimed.editor, undefined, fakeServices),
		).rejects.toThrow("Freeze requires a normal-speed clip.");
	});

	test("refuses ripple mode if audio or overlays span the playhead", async () => {
		const audio = {
			id: "audio-1",
			name: "voice.wav",
			type: "audio",
			startTime: ticks(2),
			duration: ticks(5),
			trimStart: ticks(0),
			trimEnd: ticks(0),
		} as TimelineElement;
		const { editor } = fakeEditor({
			otherElements: [{ trackId: "audio", element: audio }],
		});
		await expect(
			freezeSelectedFrame(editor, { holdSeconds: 0.5, mode: "ripple" }, fakeServices),
		).rejects.toThrow("another timeline element spans the playhead");
	});
});
