import type { NextConfig } from "next";
import { withContentCollections } from "@content-collections/next";
import { promises as fs } from "node:fs";
import path from "node:path";

// webpack emits async WebAssembly for the server under server/chunks/static/wasm,
// while the generated server runtime loads it from server/static/wasm. Copy the
// emitted modules to the runtime path after every compilation.
async function copyServerWasm() {
	const sourceDir = path.join(__dirname, ".next", "server", "chunks", "static", "wasm");
	const targetDir = path.join(__dirname, ".next", "server", "static", "wasm");
	let entries: string[];
	try {
		entries = await fs.readdir(sourceDir);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
		throw error;
	}
	const wasmFiles = entries.filter((entry) => entry.endsWith(".wasm"));
	if (wasmFiles.length === 0) return;
	await fs.mkdir(targetDir, { recursive: true });
	for (const entry of wasmFiles) {
		await fs.copyFile(path.join(sourceDir, entry), path.join(targetDir, entry));
	}
}

const nextConfig: NextConfig = {
	// opencut-wasm is bundled: its published entry imports a bundler-target .wasm
	// file that Node cannot load as an external package at build or runtime.
	serverExternalPackages: ["@huggingface/transformers"],
	outputFileTracingIncludes: {
		"/**": ["../../node_modules/opencut-wasm/**/*"],
	},
	...(process.env.BROADCUT_BUILD === "1" && {
		outputFileTracingRoot: path.resolve(__dirname),
		typescript: { ignoreBuildErrors: true },
		experimental: { cpus: 1, staticGenerationMaxConcurrency: 1 },
	}),
	webpack(config) {
		config.experiments = { ...config.experiments, asyncWebAssembly: true };
		config.plugins = [
			...(config.plugins ?? []),
			{
				apply(compiler: {
					hooks: {
						afterEmit: {
							tapPromise: (
								name: string,
								handler: () => Promise<void>,
							) => void;
						};
					};
				}) {
					compiler.hooks.afterEmit.tapPromise(
						"BroadCutCopyServerWasm",
						copyServerWasm,
					);
				},
			},
		];
		return config;
	},
	compiler: {
		removeConsole: process.env.NODE_ENV === "production",
	},
	reactStrictMode: true,
	productionBrowserSourceMaps: true,
	output: "standalone",
	images: {
		remotePatterns: [
			{
				protocol: "https",
				hostname: "plus.unsplash.com",
			},
			{
				protocol: "https",
				hostname: "images.unsplash.com",
			},
			{
				protocol: "https",
				hostname: "images.marblecms.com",
			},
			{
				protocol: "https",
				hostname: "lh3.googleusercontent.com",
			},
			{
				protocol: "https",
				hostname: "avatars.githubusercontent.com",
			},
			{
				protocol: "https",
				hostname: "api.iconify.design",
			},
			{
				protocol: "https",
				hostname: "api.simplesvg.com",
			},
			{
				protocol: "https",
				hostname: "api.unisvg.com",
			},
			{
				protocol: "https",
				hostname: "cdn.brandfetch.io",
			},
		],
	},
};

export default withContentCollections(nextConfig);
