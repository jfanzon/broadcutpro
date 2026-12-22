import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from "mediabunny";
import type { BroadcastRegion } from "./edits";

const WIDTH = 320, HEIGHT = 180, TW = 8, TH = 6;

function gray(canvas: OffscreenCanvas, width: number, height: number): Float64Array {
	const data = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, width, height).data;
	return Float64Array.from({ length: width * height }, (_, i) =>
		0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]);
}

export async function matchLogo({ file, logo, sourceStart, duration, threshold, onProgress }: {
	file: File; logo: File; sourceStart: number; duration: number; threshold: number;
	onProgress: (progress: number) => void;
}): Promise<BroadcastRegion[]> {
	const image = await createImageBitmap(logo);
	const small = new OffscreenCanvas(TW, TH);
	small.getContext("2d")!.drawImage(image, 0, 0, TW, TH);
	const template = gray(small, TW, TH);
	const mean = template.reduce((a, b) => a + b, 0) / template.length;
	const variance = template.reduce((a, b) => a + (b - mean) ** 2, 0);
	const aspect = image.height / image.width;
	image.close();
	if (variance < 1) throw new Error("Choose a logo image with visible detail.");
	const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
	const canvas = new OffscreenCanvas(WIDTH, HEIGHT);
	const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
	const regions: BroadcastRegion[] = [];
	try {
		const track = await input.getPrimaryVideoTrack();
		if (!track) throw new Error("No video track found.");
		const sink = new VideoSampleSink(track);
		for (let second = 0; second < duration; second++) {
			const sample = await sink.getSample(sourceStart + second + Math.min(0.5, (duration - second) / 2));
			if (!sample) continue;
			try { sample.draw(ctx, 0, 0, WIDTH, HEIGHT); } finally { sample.close(); }
			const pixels = gray(canvas, WIDTH, HEIGHT);
			let best = threshold;
			let match: BroadcastRegion | null = null;
			for (const w of [16, 24, 36, 52]) {
				const h = Math.max(5, Math.round(w * aspect * (track.displayWidth / track.displayHeight) * HEIGHT / WIDTH));
				if (h >= HEIGHT) continue;
				for (let y = 0; y + h <= HEIGHT; y += 4) for (let x = 0; x + w <= WIDTH; x += 4) {
					let sum = 0, square = 0, cross = 0;
					for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
						const v = pixels[(y + Math.floor(j * h / TH)) * WIDTH + x + Math.floor(i * w / TW)];
						sum += v; square += v * v; cross += v * (template[j * TW + i] - mean);
					}
					const denominator = Math.sqrt(Math.max(0, square - sum * sum / (TW * TH)) * variance);
					const score = denominator > 1 ? cross / denominator : 0;
					if (score > best) {
						best = score;
						match = { x: x / WIDTH, y: y / HEIGHT, width: w / WIDTH, height: h / HEIGHT,
							start: second, end: Math.min(duration, second + 1) };
					}
				}
			}
			if (match) {
				const previous = regions.at(-1);
				if (previous && previous.end === match.start && Math.abs(previous.x - match.x) < 0.015 &&
					Math.abs(previous.y - match.y) < 0.015 && previous.width === match.width && previous.height === match.height) {
					const right = Math.max(previous.x + previous.width, match.x + match.width);
					const bottom = Math.max(previous.y + previous.height, match.y + match.height);
					previous.x = Math.min(previous.x, match.x); previous.y = Math.min(previous.y, match.y);
					previous.width = right - previous.x; previous.height = bottom - previous.y; previous.end = match.end;
				} else regions.push(match);
			}
			onProgress((second + 1) / duration);
			await new Promise((resolve) => setTimeout(resolve, 0));
		}
		return regions;
	} finally { input.dispose(); }
}
