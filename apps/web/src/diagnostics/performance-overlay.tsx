"use client";

import { useEffect, useState } from "react";
import { enableRenderPerf, type RenderPerfSnapshot } from "./render-perf";

export function PerformanceOverlay() {
	const [open, setOpen] = useState(false);
	const [snapshot, setSnapshot] = useState<RenderPerfSnapshot | null>(null);

	useEffect(() => {
		const update = () => setSnapshot(window.__renderPerfSnapshot ?? null);
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "p") {
				event.preventDefault();
				enableRenderPerf();
				setOpen((current) => !current);
			}
		};
		window.addEventListener("render-perf-update", update);
		window.addEventListener("keydown", handleKeyDown);
		return () => {
			window.removeEventListener("render-perf-update", update);
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, []);

	if (!open) return null;

	const download = () => {
		const json = window.__renderPerfDump?.();
		if (!json) return;
		const url = URL.createObjectURL(
			new Blob([json], { type: "application/json" }),
		);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = "broadcut-performance.json";
		anchor.click();
		URL.revokeObjectURL(url);
	};

	return (
		<aside className="fixed bottom-3 right-3 z-[200] max-w-sm rounded-md border border-cyan-400/30 bg-slate-950/95 p-2 text-xs text-slate-100 shadow-xl">
			<div className="flex items-center gap-2">
				<strong>Performance</strong>
				<button type="button" onClick={download} className="underline">
					Export JSON
				</button>
				<button
					type="button"
					onClick={() => setOpen(false)}
					className="ml-auto underline"
					aria-label="Close performance overlay"
				>
					Close
				</button>
			</div>
			{snapshot && (
				<div className="mt-2 grid gap-1">
					<span>
						{snapshot.frames} frames · {snapshot.collectedAt}
					</span>
					{snapshot.spans.slice(0, 8).map((span) => (
						<span key={String(span.span)}>
							{span.span}: p95 {span.p95Ms} ms · max {span.maxMs} ms
						</span>
					))}
				</div>
			)}
		</aside>
	);
}
