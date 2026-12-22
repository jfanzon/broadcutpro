"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import {
	STOCK,
	EASES,
	validatePreset,
	applyMotion,
	applyGraphEase,
	type MotionPreset,
	type Ease,
} from "./motion";
import { invokeAction } from "@/actions";
import {
	getFreezeSettings,
	saveFreezeSettings,
	type FreezeSettings,
} from "./freeze";
import { precomposeSelection } from "./precompose";
import { processMediaAssets } from "@/media/processing";
import {
	AddTrackCommand,
	BatchCommand,
	InsertElementCommand,
} from "@/commands";
import { buildElementFromMedia } from "@/timeline/element-utils";
import { mediaTimeFromSeconds } from "@/wasm";

export function MotionPanel({ textOnly = false }: { textOnly?: boolean }) {
	const editor = useEditor();
	const [custom, setCustom] = useState<MotionPreset[]>([]);
	const [seconds, setSeconds] = useState(0.5);
	const [freezeSettings, setFreezeSettingsState] = useState<FreezeSettings>({
		holdSeconds: 0.5,
		mode: "replace",
	});
	const [message, setMessage] = useState("");
	useEffect(() => {
		try {
			setCustom(
				JSON.parse(localStorage.getItem("broadcut-motion-presets") || "[]").map(
					validatePreset,
				),
			);
		} catch {}
		setFreezeSettingsState(getFreezeSettings());
	}, []);
	function run(fn: () => void | Promise<void>) {
		setMessage("");
		Promise.resolve()
			.then(fn)
			.catch((e) =>
				setMessage(e instanceof Error ? e.message : "Operation failed."),
			);
	}
	async function importPreset(file?: File) {
		if (!file) return;
		const data = JSON.parse(await file.text());
		const presets = (Array.isArray(data) ? data : [data]).map(validatePreset);
		const next = [...custom, ...presets].slice(0, 100);
		localStorage.setItem("broadcut-motion-presets", JSON.stringify(next));
		setCustom(next);
		setMessage("Transition presets imported.");
	}
	async function importTransitionVideo(file?: File) {
		if (!file) return;
		const processed = await processMediaAssets({ files: [file] });
		if (!processed[0] || processed[0].type !== "video")
			throw new Error("Choose a supported video transition.");
		const asset = await editor.media.addMediaAsset({
			projectId: editor.project.getActive().metadata.id,
			asset: processed[0],
		});
		if (!asset || !asset.duration)
			throw new Error("Could not save transition video.");
		const track = new AddTrackCommand({ type: "video" });
		const element = buildElementFromMedia({
			mediaId: asset.id,
			mediaType: "video",
			name: asset.name,
			duration: mediaTimeFromSeconds({ seconds: asset.duration }),
			startTime: editor.playback.getCurrentTime(),
		});
		editor.command.execute({
			command: new BatchCommand([
				track,
				new InsertElementCommand({
					element,
					placement: { mode: "explicit", trackId: track.getTrackId() },
				}),
			]),
		});
		setMessage("Transition video added at the playhead on a new layer.");
	}
	return (
		<div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-sm">
			<h2 className="font-semibold">
				{textOnly ? "Text and overlay animation" : "Transitions and animation"}
			</h2>
			<p className="text-xs text-muted-foreground">
				Select a timeline layer, then apply a preset. Presets replace keyframes
				for the properties they use.
			</p>
			<label className="text-xs">
				Duration in seconds
				<input
					className="mt-1 w-full rounded border p-2"
					type="number"
					min="0.04"
					max="30"
					step="0.1"
					value={seconds}
					onChange={(e) =>
						setSeconds(
							Math.max(0.04, Math.min(30, Number(e.target.value) || 0.5)),
						)
					}
				/>
			</label>
			{[...STOCK, ...custom].map((p) => (
				<Button
					key={`${p.name}-${p.mode}-${p.ease}`}
					variant="outline"
					onClick={() => run(() => applyMotion(editor, { ...p, seconds }))}
				>
					{p.name}
				</Button>
			))}
			{!textOnly && (
				<label className="text-xs">
					Import transition preset JSON
					<input
						className="mt-1 block w-full"
						type="file"
						accept=".json,application/json"
						onChange={(e) => {
							const f = e.target.files?.[0];
							run(() => importPreset(f));
							e.target.value = "";
						}}
					/>
				</label>
			)}
			{!textOnly && (
				<label className="text-xs">
					Import rendered transition video
					<input
						className="mt-1 block w-full"
						type="file"
						accept="video/*,.mov,.mkv,.mxf"
						onChange={(e) => {
							const f = e.target.files?.[0];
							run(() => importTransitionVideo(f));
							e.target.value = "";
						}}
					/>
				</label>
			)}
			<h3 className="font-medium">Keyframe curves</h3>
			<p className="text-xs text-muted-foreground">
				Apply a curve to all numeric keyframes on the selected layer.
			</p>
			<div className="grid grid-cols-2 gap-1">
				{EASES.map((e) => (
					<Button
						key={e}
						variant="outline"
						onClick={() => run(() => applyGraphEase(editor, e as Ease))}
					>
						{e}
					</Button>
				))}
			</div>
			{!textOnly && (
				<label className="text-xs">
					Freeze hold length in seconds
					<input
						className="mt-1 w-full rounded border p-2"
						type="number"
						min="0.04"
						max="30"
						step="0.1"
						value={freezeSettings.holdSeconds}
						onChange={(e) =>
							setFreezeSettingsState(
								saveFreezeSettings({
									...freezeSettings,
									holdSeconds: Math.max(
										0.04,
										Math.min(30, Number(e.target.value) || 0.5),
									),
								}),
							)
						}
					/>
				</label>
			)}
			{!textOnly && (
				<label className="text-xs">
					Freeze mode
					<select
						className="mt-1 w-full rounded border p-2"
						value={freezeSettings.mode}
						onChange={(e) =>
							setFreezeSettingsState(
								saveFreezeSettings({
									...freezeSettings,
									mode: e.target.value as FreezeSettings["mode"],
								}),
							)
						}
					>
						<option value="replace">Freeze and replace</option>
						<option value="ripple">Freeze and ripple</option>
					</select>
				</label>
			)}
			{!textOnly && (
				<Button variant="outline" onClick={() => invokeAction("freeze-frame")}>
					Freeze frame at playhead (F)
				</Button>
			)}
			{!textOnly && (
				<Button
					variant="outline"
					onClick={() => run(() => precomposeSelection(editor, setMessage))}
				>
					Pre-compose selected layers
				</Button>
			)}
			<output className="text-xs text-muted-foreground">{message}</output>
		</div>
	);
}
