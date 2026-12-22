"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import { useAssetsPanelStore } from "@/components/editor/panels/assets/assets-panel-store";
import { buildScriptCut } from "./script-cut";
import { buildVisualCut } from "./visual-cut";

export function AiPanel() {
  const editor = useEditor();
  const setTab = useAssetsPanelStore(s => s.setActiveTab);
  const [script, setScript] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [fileKey, setFileKey] = useState(0);
  const [voiceId, setVoiceId] = useState("");
  const [descriptions, setDescriptions] = useState("");
  const assets = editor.media.getAssets();
  async function cut() {
    setBusy(true);
    try {
      const count = await buildScriptCut({ editor, script, onProgress: setMessage });
      setMessage("Created a separate scene with " + count + " suggested cuts. Review it before export.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Script cut failed."); }
    finally { setBusy(false); }
  }
  return <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-sm">
    <h2 className="font-semibold">BroadCut AI</h2>
    <p className="text-xs text-muted-foreground">Local speech recognition runs on imported footage. No account is needed.</p>
    <h3 className="font-medium">Script to timeline</h3>
    <textarea className="min-h-24 rounded border p-2" placeholder="Paste the news script" value={script}
      disabled={busy} onChange={e => setScript(e.target.value)} />
    <input key={fileKey} type="file" accept=".txt,text/plain" disabled={busy} className="text-xs"
      onChange={async e => { const f = e.target.files?.[0]; if (f) setScript(await f.text()); setFileKey(v => v + 1); }} />
    <Button disabled={busy || !script.trim()} onClick={cut}>Create suggested cuts</Button>
    <h3 className="font-medium">Visual B-roll matching</h3>
    <p className="text-xs text-muted-foreground">Import B-roll and optionally a voice-over into Media. The visual scan runs locally and may take several minutes.</p>
    <label className="text-xs">Voice-over
      <select className="mt-1 w-full rounded border p-2" value={voiceId} disabled={busy} onChange={e => setVoiceId(e.target.value)}>
        <option value="">No voice-over</option>
        {assets.filter(a => (a.type === "audio" || a.type === "video") && a.duration && a.hasAudio !== false)
          .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
      </select>
    </label>
    <label className="text-xs">Optional English shot descriptions
      <textarea className="mt-1 min-h-16 w-full rounded border p-2" placeholder="One description per shot"
        value={descriptions} disabled={busy} onChange={e => setDescriptions(e.target.value)} />
    </label>
    <Button disabled={busy || !script.trim()} onClick={async () => {
      setBusy(true);
      try {
        const count = await buildVisualCut({ editor, script, descriptions, voiceId, onProgress: setMessage });
        setMessage("Created a visual scene with " + count + " suggested shots. Review timing and coverage.");
      } catch (e) { setMessage(e instanceof Error ? e.message : "Visual matching failed."); }
      finally { setBusy(false); }
    }}>Find visual B-roll</Button>
    <Button variant="outline" disabled={busy} onClick={() => setTab("captions")}>Generate AI captions</Button>
    <Button variant="outline" disabled={busy} onClick={() => setTab("broadcast")}>Logo detection and alpha tools</Button>
    <p role="status" className="text-xs text-muted-foreground">{message}</p>
  </div>;
}
