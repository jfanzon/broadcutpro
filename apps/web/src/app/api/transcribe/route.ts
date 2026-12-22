import { spawn } from "node:child_process";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let dir: string | undefined;
  try {
    const length = Number(request.headers.get("content-length") || 0);
    if (length > 512 * 1024 * 1024) return Response.json({ error: "Audio is too large." }, { status: 413 });
    const audio = Buffer.from(await request.arrayBuffer());
    if (audio.length < 44 || audio.toString("ascii", 0, 4) !== "RIFF" || audio.length > 512 * 1024 * 1024)
      return Response.json({ error: "Expected a WAV audio file." }, { status: 400 });
    const query = new URL(request.url).searchParams;
    const language = query.get("language") || "auto";
    if (!/^(auto|[a-z]{2,3})$/.test(language)) return Response.json({ error: "Invalid language." }, { status: 400 });
    const engine = path.join(process.cwd(), "whisper");
    const exe = path.join(engine, "whisper-cli.exe");
    const model = path.join(engine, "ggml-small-q5_1.bin");
    await fs.access(exe); await fs.access(model);
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "BroadCutSpeech-"));
    const wav = path.join(dir, "audio.wav"), output = path.join(dir, "transcript");
    await fs.writeFile(wav, audio);
    await new Promise<void>((resolve, reject) => {
      const child = spawn(exe, ["-m", model, "-f", wav, "-l", language, "-oj", "-of", output, ...(query.get("translate") === "1" ? ["-tr"] : [])],
        { cwd: engine, windowsHide: true, stdio: "ignore" });
      const abort = () => { child.kill(); reject(new Error("Transcription cancelled.")); };
      request.signal.addEventListener("abort", abort, { once: true });
      child.on("error", reject);
      child.on("exit", code => {
        request.signal.removeEventListener("abort", abort);
        if (code === 0) resolve(); else reject(new Error("Local speech recognition failed (" + code + ")."));
      });
    });
    const result = JSON.parse(await fs.readFile(output + ".json", "utf8"));
    const seconds = Math.max(0, (audio.length - 44) / 32000);
    const segments = (result.transcription ?? []).map((s: { text: string; offsets: { from: number; to: number } }) => ({
      text: s.text, start: Math.max(0, s.offsets.from / 1000), end: Math.min(seconds, s.offsets.to / 1000),
    })).filter((s: { start: number; end: number; text: string }) => s.end > s.start && s.text.trim());
    return Response.json({ text: segments.map((s: { text: string }) => s.text).join(" ").trim(),
      segments, language: result.result?.language || language });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Local speech recognition failed." }, { status: 500 });
  } finally {
    if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
