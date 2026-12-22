import { mock } from "bun:test";

// The published opencut-wasm package targets bundlers and cannot initialize its
// WASM import under Bun. Freeze tests exercise pure timeline logic, so provide
// deterministic integer-tick conversions for every export in that module.
const TICKS_PER_SECOND = 1000;

mock.module("@/wasm", () => {
	const requireInteger = (value: number) => {
		if (!Number.isInteger(value)) {
			throw new Error(`Expected an integer tick count, got ${value}`);
		}
		return value;
	};
	const mediaTimeFromSeconds = ({ seconds }: { seconds: number }) =>
		requireInteger(Math.round(seconds * TICKS_PER_SECOND));
	const mediaTimeToSeconds = ({ time }: { time: number }) => time / TICKS_PER_SECOND;
	return {
		TICKS_PER_SECOND,
		ZERO_MEDIA_TIME: 0,
		mediaTime: ({ ticks }: { ticks: number }) => requireInteger(ticks),
		roundMediaTime: ({ time }: { time: number }) => {
			const rounded = Math.round(Math.abs(time));
			return rounded === 0 ? 0 : time < 0 ? -rounded : rounded;
		},
		mediaTimeFromSeconds,
		mediaTimeToSeconds,
		addMediaTime: ({ a, b }: { a: number; b: number }) => requireInteger(a + b),
		subMediaTime: ({ a, b }: { a: number; b: number }) => requireInteger(a - b),
		maxMediaTime: ({ a, b }: { a: number; b: number }) => Math.max(a, b),
		minMediaTime: ({ a, b }: { a: number; b: number }) => Math.min(a, b),
		clampMediaTime: ({
			time,
			min,
			max,
		}: {
			time: number;
			min: number;
			max: number;
		}) => Math.min(max, Math.max(min, time)),
		roundFrameTime: ({ time }: { time: number }) => time,
		roundFrameTicks: ({ ticks }: { ticks: number }) => ticks,
		snapSeekMediaTime: ({ time }: { time: number }) => time,
		lastFrameMediaTime: ({ duration }: { duration: number }) => duration,
		parseMediaTimecode: () => null,
	};
});

// Some modules reached through the command and media barrels import the
// package directly rather than through "@/wasm". Keep those imports inert too;
// none of the freeze assertions exercise compositor or renderer behavior.
mock.module("opencut-wasm", () => ({
	TICKS_PER_SECOND: () => TICKS_PER_SECOND,
	applyEffectPasses: () => undefined,
	applyMaskFeather: () => undefined,
	floorToFrame: ({ time }: { time: number }) => Math.floor(time),
	formatTimecode: ({ time }: { time: number }) =>
		`00:00:${String(Math.floor(time / TICKS_PER_SECOND)).padStart(2, "0")}`,
	getCompositorCanvas: () => undefined,
	getLastFrameProfile: () => [],
	guessTimecodeFormat: () => "MM:SS",
	initCompositor: () => undefined,
	initializeGpu: async () => undefined,
	isFrameAligned: () => true,
	lastFrameTime: ({ duration }: { duration: number }) => duration,
	mediaTimeAdd: ({ lhs, rhs }: { lhs: number; rhs: number }) => lhs + rhs,
	mediaTimeClamp: ({
		time,
		min,
		max,
	}: {
		time: number;
		min: number;
		max: number;
	}) => Math.min(max, Math.max(min, time)),
	mediaTimeFromFrame: ({ frame }: { frame: number }) =>
		Math.round((frame / 30) * TICKS_PER_SECOND),
	mediaTimeFromSeconds: ({ seconds }: { seconds: number }) =>
		Math.round(seconds * TICKS_PER_SECOND),
	mediaTimeMax: ({ lhs, rhs }: { lhs: number; rhs: number }) => Math.max(lhs, rhs),
	mediaTimeMin: ({ lhs, rhs }: { lhs: number; rhs: number }) => Math.min(lhs, rhs),
	mediaTimeSub: ({ lhs, rhs }: { lhs: number; rhs: number }) => lhs - rhs,
	mediaTimeToFrame: ({ time }: { time: number }) =>
		BigInt(Math.round((time / TICKS_PER_SECOND) * 30)),
	mediaTimeToSeconds: ({ time }: { time: number }) => time / TICKS_PER_SECOND,
	parseTimecode: () => undefined,
	releaseTexture: () => undefined,
	renderFrame: () => undefined,
	resizeCompositor: () => undefined,
	roundToFrame: ({ time }: { time: number }) => time,
	snappedSeekTime: ({ time }: { time: number }) => time,
	uploadTexture: () => undefined,
}));
