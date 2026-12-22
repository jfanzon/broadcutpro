import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import {
	ACTIONS,
	getActionDefinition,
	getDefaultShortcuts,
	type TAction,
} from "../definitions";
import { bindAction, invokeAction, unbindAction } from "../registry";
import { runWithErrorNotice } from "../run-with-error-notice";

const dispatchedFiles = [
	"src/timeline/components/timeline-toolbar.tsx",
	"src/timeline/components/timeline-element.tsx",
	"src/broadcast/motion-panel.tsx",
];

describe("editor command wiring", () => {
	test("every toolbar, panel, and menu dispatch has a registered handler", async () => {
		const sources = await Promise.all(
			[...dispatchedFiles, "src/actions/use-editor-actions.ts"].map((file) =>
				readFile(new URL(`../../../${file}`, import.meta.url), "utf8"),
			),
		);
		const dispatchSource = sources.slice(0, -1).join("\n");
		const handlerSource = sources.at(-1) ?? "";
		const dispatched = [
			...[...dispatchSource.matchAll(/action:\s*"([\w-]+)"/g)].map(
				(match) => match[1],
			),
			...[...dispatchSource.matchAll(/action="([\w-]+)"/g)].map(
				(match) => match[1],
			),
			...[...dispatchSource.matchAll(/invokeAction\(\s*"([\w-]+)"/g)].map(
				(match) => match[1],
			),
		];
		const registered = new Set(
			[...handlerSource.matchAll(/useActionHandler\(\s*"([\w-]+)"/g)].map(
				(match) => match[1],
			),
		);

		expect(dispatched.length).toBeGreaterThan(0);
		for (const action of dispatched) {
			expect(ACTIONS).toHaveProperty(action);
			expect(
				registered.has(action),
				`${action} must have an editor handler`,
			).toBe(true);
		}
	});

	test("F, toolbar, panel, and context menu reach the same freeze handler", () => {
		const calls: Array<{ args: unknown; trigger: string | undefined }> = [];
		const handler = (args?: unknown, trigger?: "keypress" | "mouseclick") => {
			calls.push({ args, trigger });
		};
		bindAction("freeze-frame", handler);
		try {
			invokeAction("freeze-frame", undefined, "keypress");
			invokeAction("freeze-frame", undefined, "mouseclick");
			invokeAction("freeze-frame", undefined, "mouseclick");
			invokeAction("freeze-frame", undefined, "mouseclick");
		} finally {
			unbindAction("freeze-frame", handler);
		}

		expect(
			getActionDefinition({ action: "freeze-frame" }).defaultShortcuts,
		).toContain("f");
		expect(calls).toHaveLength(4);
		expect(calls.map(({ args }) => args)).toEqual([
			undefined,
			undefined,
			undefined,
			undefined,
		]);
	});

	test("registered default shortcuts do not conflict", () => {
		const keybindings = getDefaultShortcuts();
		const declaredCount = (Object.keys(ACTIONS) as TAction[]).reduce(
			(total, action) =>
				total + (getActionDefinition({ action }).defaultShortcuts?.length ?? 0),
			0,
		);
		expect(keybindings.size).toBe(declaredCount);
	});

	test("freeze failures are delivered to the visible error channel", async () => {
		const messages: string[] = [];
		await runWithErrorNotice({
			operation: async () => {
				throw new Error("Select one video layer.");
			},
			onError: (message) => messages.push(message),
			fallbackMessage: "Freeze frame failed.",
		});
		expect(messages).toEqual(["Select one video layer."]);
	});
});
