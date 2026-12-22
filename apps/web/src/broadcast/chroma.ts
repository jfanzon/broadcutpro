import type { ParamValues } from "@/params";

export type ChromaKey = { color: "green" | "blue"; tolerance: number };

export function readChromaKey(params: ParamValues): ChromaKey | undefined {
	const color = params["broadcast.keyColor"];
	if (color !== "green" && color !== "blue") return undefined;
	const value = params["broadcast.keyTolerance"];
	return { color, tolerance: typeof value === "number" ? Math.max(0, Math.min(1, value)) : 0.25 };
}

// Produces an alpha-bearing source before OpenCut's normal effects and compositing.
export function keySource(source: CanvasImageSource, width: number, height: number, key?: ChromaKey): CanvasImageSource {
	if (!key) return source;
	const canvas = new OffscreenCanvas(width, height);
	const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
	ctx.drawImage(source, 0, 0, width, height);
	const image = ctx.getImageData(0, 0, width, height);
	const data = image.data;
	for (let i = 0; i < data.length; i += 4) {
		const target = key.color === "green" ? data[i + 1] : data[i + 2];
		const other = key.color === "green" ? Math.max(data[i], data[i + 2]) : Math.max(data[i], data[i + 1]);
		const dominance = Math.max(0, target - other) / 255;
		const alpha = key.tolerance > 0 ? Math.max(0, 1 - dominance / key.tolerance) : 1;
		data[i + 3] = Math.round(data[i + 3] * alpha);
	}
	ctx.putImageData(image, 0, 0);
	return canvas;
}
