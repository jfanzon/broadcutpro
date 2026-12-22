"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import { mediaTimeToSeconds } from "@/wasm";
import { addBroadcastBlur, fullNewsLayout, selectedVideo } from "./edits";
import { matchLogo } from "./logo-match";
import { buildScriptCut } from "./script-cut";

export function BroadcastPanel() {
	const editor = useEditor();
	const [script, setScript] = useState("");
	const [logo, setLogo] = useState<File | null>(null);
	const [threshold, setThreshold] = useState(0.8);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState("");
	const [keyColor, setKeyColor] = useState<"green" | "blue">("green");
	const [tolerance, setTolerance] = useState(0.25);
	const scriptInput = useRef<HTMLInputElement>(null);
	const selected = useEditor((e) => e.selection.getSelectedElements());
	const item = editor.timeline.getElementsWithTracks({ elements: selected })[0];

	const run = async (action: () => void | Promise<void>) => {
		setBusy(true);
		try { await action(); } catch (error) {
			setMessage(error instanceof Error ? error.message : "Operation failed.");
		} finally { setBusy(false); }
	};
	const getVideo = () => {
		const selection = selectedVideo(editor);
		if (!selection) throw new Error("Select one video clip on the timeline.");
		if (selection.clip.retime && selection.clip.retime.rate !== 1)
			throw new Error("Broadcast blur currently requires normal-speed clips.");
		if (selection.clip.masks?.length) throw new Error("Select a clip without an existing mask.");
		return selection;
	};
	const applyLayout = () => run(() => {
		const { clip } = getVideo();
		addBroadcastBlur(editor, clip, fullNewsLayout(clip));
		setMessage("Upper-right and lower-third blur layers added. Adjust their masks on the timeline.");
	});
	const scan = () => run(async () => {
		const { clip, ref } = getVideo();
		if (!logo) throw new Error("Choose a cropped logo image first.");
		const asset = editor.media.getAssets().find((a) => a.id === clip.mediaId);
		if (!asset) throw new Error("Source media is unavailable.");
		const sceneId = editor.scenes.getActiveScene().id;
		const regions = await matchLogo({
			file: asset.file, logo, sourceStart: mediaTimeToSeconds({ time: clip.trimStart }),
			duration: mediaTimeToSeconds({ time: clip.duration }), threshold,
			onProgress: (p) => setMessage(`Matching logo: ${Math.round(p * 100)}%`),
		});
		if (editor.scenes.getActiveScene().id !== sceneId ||
			!editor.timeline.getElementsWithTracks({ elements: [ref] }).length)
			throw new Error("The selected clip changed. Run matching again.");
		addBroadcastBlur(editor, clip, regions);
		setMessage(`${regions.length} blur regions added. Review coverage before export.`);
	});
	const setKey = (enabled: boolean) => run(() => {
		if (selected.length !== 1 || !item || (item.element.type !== "video" && item.element.type !== "image"))
			throw new Error("Select one video or image clip.");
		editor.timeline.updateElements({ updates: [{
			...selected[0], patch: { params: { ...item.element.params,
				"broadcast.keyColor": enabled ? keyColor : "off", "broadcast.keyTolerance": tolerance } },
		}] });
		setMessage(enabled ? "Color key enabled on selected clip." : "Color key disabled.");
	});
	return (
		<div className="flex h-full flex-col gap-4 overflow-y-auto p-3 text-sm">
			<div><h2 className="font-semibold">Broadcast tools</h2>
				<p className="text-muted-foreground text-xs">Select a timeline clip to add editable blur or alpha.</p></div>
			<fieldset disabled={busy} className="flex flex-col gap-2">
				<h3 className="font-medium">News source blur</h3>
				<p className="text-muted-foreground text-xs">Apply the reference layout to the selected video.</p>
				<Button onClick={applyLayout}>Blur logo and lower third</Button>
				<label className="text-xs">Logo image
					<input className="mt-1 block w-full text-xs" type="file" accept="image/*"
						onChange={(e) => setLogo(e.target.files?.[0] ?? null)} /></label>
				<label className="text-xs">Match threshold {threshold.toFixed(2)}
					<input className="w-full" type="range" min="0.5" max="0.99" step="0.01"
						value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} /></label>
				<Button variant="outline" onClick={scan}>Find and blur logo</Button>
				<h3 className="mt-2 font-medium">Alpha key</h3>
				<select className="rounded border p-2" value={keyColor}
					onChange={(e) => setKeyColor(e.target.value as "green" | "blue")}>
					<option value="green">Green screen</option><option value="blue">Blue screen</option>
				</select>
				<label className="text-xs">Key strength {tolerance.toFixed(2)}
					<input className="w-full" type="range" min="0.01" max="1" step="0.01"
						value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} /></label>
				<Button variant="outline" onClick={() => setKey(true)}>Enable alpha key</Button>
				<Button variant="ghost" onClick={() => setKey(false)}>Disable alpha key</Button>
			</fieldset>
			<p role="status" className="text-muted-foreground text-xs">{message}</p>
		</div>
	);
}
