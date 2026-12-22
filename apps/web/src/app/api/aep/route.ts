import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const base = path.join(os.tmpdir(), "BroadCutPro", "aep");
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Edit = { compId: number; layerIndex: number; text: string };

async function findAfterEffects(): Promise<string> {
  if (process.env.BROADCUT_AFTERFX) return process.env.BROADCUT_AFTERFX;
  const adobe = path.join(process.env.ProgramFiles || "C:\\Program Files", "Adobe");
  const entries = await fs.readdir(adobe).catch(() => [] as string[]);
  for (const name of entries.filter(n => n.startsWith("Adobe After Effects ")).sort().reverse()) {
    const exe = path.join(adobe, name, "Support Files", "AfterFX.exe");
    try { await fs.access(exe); return exe; } catch {}
  }
  throw new Error("Adobe After Effects is required for AEP editing.");
}

async function runScript(dir: string, edits: Edit[] | null) {
  const exe = await findAfterEffects();
  const id = randomUUID();
  const script = path.join(dir, id + ".jsx");
  const result = path.join(dir, id + ".json");
  const output = path.join(dir, "BroadCut-LowerThirds.aep");
  const config = JSON.stringify({ input: path.join(dir, "input.aep"), output, result, edits })
    .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const worker = await fs.readFile(path.join(process.cwd(), "public", "after-effects-worker.jsx"), "utf8");
  await fs.writeFile(script, "\uFEFFvar config = " + config + ";\n" + worker.replace(/^\uFEFF/, ""), "utf8");
  const child = spawn(exe, ["-r", script], { stdio: "ignore", detached: true });
  let launchError: Error | null = null;
  child.on("error", e => { launchError = e; });
  child.unref();
  for (let n = 0; n < 180; n++) {
    if (launchError) throw launchError;
    let raw: string | null = null;
    try { raw = await fs.readFile(result, "utf8"); } catch {}
    if (raw) {
      let data;
      try { data = JSON.parse(raw.replace(/^\uFEFF/, "")); } catch {}
      if (data) {
        if (!data.ok) throw new Error(data.error || "After Effects could not complete the operation.");
        return { data, output };
      }
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw new Error("After Effects did not respond. Save and close open AE projects, and enable script file access in AE preferences if needed.");
}

export async function POST(request: Request) {
  try {
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".aep"))
        return Response.json({ error: "Choose an AEP project." }, { status: 400 });
      if (file.size > 300 * 1024 * 1024)
        return Response.json({ error: "AEP exceeds the 300 MB limit." }, { status: 400 });
      const session = randomUUID(), dir = path.join(base, session);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, "input.aep"), Buffer.from(await file.arrayBuffer()));
      const { data } = await runScript(dir, null);
      return Response.json({ session, layers: data.layers });
    }
    const body = await request.json();
    if (typeof body.session !== "string" || !uuid.test(body.session) || !Array.isArray(body.edits) ||
      body.edits.length > 2000 || !body.edits.every((e: Edit) => Number.isInteger(e.compId) &&
      Number.isInteger(e.layerIndex) && e.layerIndex > 0 && typeof e.text === "string" && e.text.length <= 10000))
      return Response.json({ error: "Invalid text changes." }, { status: 400 });
    const dir = path.join(base, body.session);
    const { output } = await runScript(dir, body.edits);
    const bytes = await fs.readFile(output);
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    return new Response(bytes, { headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="BroadCut-LowerThirds.aep"',
    } });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "After Effects operation failed." }, { status: 500 });
  }
}

