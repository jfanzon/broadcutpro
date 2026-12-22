"use client";
import { useState } from "react";
import { useEditor } from "@/editor/use-editor";
import { Button } from "@/components/ui/button";
import { BroadcastPanel } from "./broadcast-panel";
import { LowerThirdPanel } from "./lower-thirds-panel";
import { autoCutInPlace } from "./auto-cut-in-place";
import { create } from "zustand";

type Section="auto"|"lower"|"logo";
export const useBroadcastSection=create<{section:Section;setSection:(s:Section)=>void}>(set=>({
  section:"auto",setSection:section=>set({section})
}));
export function BroadcastWorkspace(){
  const {section,setSection}=useBroadcastSection();
  return <div className="flex h-full flex-col overflow-hidden">
    <div className="flex flex-wrap gap-1 border-b p-2">
      {([["auto","Auto cut"],["lower","Lower thirds"],["logo","Logo & alpha"]] as const).map(([id,label])=>
        <Button key={id} size="sm" variant={section===id?"secondary":"ghost"} onClick={()=>setSection(id)}>{label}</Button>)}
    </div>
    <div className="min-h-0 flex-1">{section==="auto"?<AutoCutPanel/>:section==="lower"?<LowerThirdPanel/>:<BroadcastPanel/>}</div>
  </div>;
}
function AutoCutPanel(){
  const editor=useEditor();
  const scene=useEditor(e=>e.scenes.getActiveScene());
  const [voice,setVoice]=useState(""),[track,setTrack]=useState(""),[blur,setBlur]=useState(true);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const tracks=[...scene.tracks.overlay,scene.tracks.main,...scene.tracks.audio];
  const voices=tracks.flatMap(t=>t.elements.filter(e=>(e.type==="audio"&&e.sourceType==="upload")||
    (e.type==="video"&&e.isSourceAudioEnabled!==false)).map(e=>({track:t,element:e})));
  const broll=tracks.filter(t=>t.type==="video"&&t.elements.some(e=>e.type==="video"));
  async function run(){
    const [trackId,elementId]=voice.split("|");setBusy(true);
    try {const n=await autoCutInPlace(editor,{trackId,elementId},track,blur,setMessage);
      setMessage("Added "+n+" B-roll cuts in the current composition. Review timing and blur coverage.");
    }catch(e){setMessage(e instanceof Error?e.message:"Auto cut failed.");}finally{setBusy(false);}
  }
  return <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-sm">
    <h2 className="font-semibold">Broadcast Essentials</h2>
    <p className="text-xs text-muted-foreground">Choose the voice-over layer and the video track containing your B-roll. The selected B-roll track is recut over the voice-over range. Other layers stay in place.</p>
    <label className="text-xs">Voice-over layer
      <select className="mt-1 w-full rounded border bg-input p-2" value={voice} disabled={busy} onChange={e=>setVoice(e.target.value)}>
        <option value="">Choose voice-over</option>
        {voices.map(({track:t,element:e})=><option key={t.id+"|"+e.id} value={t.id+"|"+e.id}>{t.name} / {e.name}</option>)}
      </select>
    </label>
    <label className="text-xs">B-roll track
      <select className="mt-1 w-full rounded border bg-input p-2" value={track} disabled={busy} onChange={e=>setTrack(e.target.value)}>
        <option value="">Choose B-roll track</option>
        {broll.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </label>
    <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={blur} disabled={busy} onChange={e=>setBlur(e.target.checked)}/> Blur upper-right logo and lower-third area on new cuts</label>
    <Button disabled={busy||!voice||!track} onClick={()=>void run()}>Auto cut in this composition</Button>
    <p role="status" className="text-xs text-muted-foreground">{message}</p>
  </div>;
}