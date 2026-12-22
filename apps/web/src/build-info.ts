const buildVersion = process.env.NEXT_PUBLIC_BROADCUT_VERSION ?? "development";
const buildCommit = process.env.NEXT_PUBLIC_BROADCUT_COMMIT ?? "working tree";
const buildTimestamp =
	process.env.NEXT_PUBLIC_BROADCUT_BUILD_TIMESTAMP ?? "not packaged";

export const BUILD_INFO = {
	version: buildVersion,
	commit: buildCommit,
	builtAt: buildTimestamp,
};

export const BUILD_STAMP = `BroadCut Pro ${buildVersion} · ${buildCommit} · ${buildTimestamp}`;
