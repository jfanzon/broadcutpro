import { UpdateElementsCommand, BatchCommand } from "@/commands";
import { generateUUID } from "@/utils/id";
import { mediaTimeFromSeconds, mediaTimeToSeconds } from "@/wasm";
import type { EditorCore } from "@/core";
import type { ElementAnimations, ScalarAnimationChannel, ScalarAnimationKey } from "@/animation/types";
import type { TimelineElement, ElementRef } from "@/timeline";
import { isLeafChannelData } from "@/animation/channel-data";

export type MotionMode = "cut" | "fade-in" | "fade-out" | "fade-both" | "slide-in" | "zoom-in";
export type Ease = "linear" | "ease-in" | "ease-out" | "ease-in-out";
export type MotionPreset = { name: string; mode: MotionMode; seconds: number; ease: Ease };
export const MODES: MotionMode[] = ["cut","fade-in","fade-out","fade-both","slide-in","zoom-in"];
export const EASES: Ease[] = ["linear","ease-in","ease-out","ease-in-out"];
export const STOCK: MotionPreset[] = [
  {name:"Cut",mode:"cut",seconds:0.5,ease:"linear"},
  {name:"Fade in",mode:"fade-in",seconds:0.5,ease:"linear"},
  {name:"Fade out",mode:"fade-out",seconds:0.5,ease:"linear"},
  {name:"Fade in and out",mode:"fade-both",seconds:0.5,ease:"ease-in-out"},
  {name:"Slide in",mode:"slide-in",seconds:0.5,ease:"ease-out"},
  {name:"Zoom in",mode:"zoom-in",seconds:0.5,ease:"ease-out"},
];
export function validatePreset(value: unknown): MotionPreset {
  const p = value as Partial<MotionPreset>;
  if (!p || typeof p.name !== "string" || !p.name.trim() || !MODES.includes(p.mode as MotionMode) ||
      !EASES.includes(p.ease as Ease) || typeof p.seconds !== "number" || !Number.isFinite(p.seconds) ||
      p.seconds < 0.04 || p.seconds > 30) throw new Error("Invalid BroadCut transition preset.");
  return { name:p.name.slice(0,60), mode:p.mode!, seconds:p.seconds, ease:p.ease! };
}
function channel(points: [number, number][], ease: Ease): ScalarAnimationChannel {
  const keys: ScalarAnimationKey[] = points.map(([t,value], i) => ({
    id:generateUUID(), time:mediaTimeFromSeconds({seconds:t}), value,
    segmentToNext:ease === "linear" ? "linear" : "bezier", tangentMode:"flat",
  }));
  for (let i=0;i<keys.length-1;i++) {
    const a=keys[i], b=keys[i+1], dt=(b.time-a.time)/3, dv=(b.value-a.value)/3;
    if (ease === "linear") continue;
    a.rightHandle={dt:dt as typeof a.time,dv:ease==="ease-in"||ease==="ease-in-out" ? 0 : dv*2};
    b.leftHandle={dt:-dt as typeof b.time,dv:ease==="ease-out"||ease==="ease-in-out" ? 0 : -dv*2};
  }
  return {keys};
}
function numberParam(e: TimelineElement, key: string, fallback: number) {
  const v=e.params[key]; return typeof v === "number" ? v : fallback;
}
export function motionAnimations(e: TimelineElement, preset: MotionPreset, canvasWidth: number): ElementAnimations {
  const a={...e.animations}, d=mediaTimeToSeconds({time:e.duration});
  const t=Math.min(preset.seconds, d/2), opacity=numberParam(e,"opacity",1);
  if (preset.mode==="cut") { delete a.opacity; return a; }
  if (preset.mode==="fade-in") a.opacity=channel([[0,0],[t,opacity]],preset.ease);
  if (preset.mode==="fade-out") a.opacity=channel([[Math.max(0,d-t),opacity],[d,0]],preset.ease);
  if (preset.mode==="fade-both") a.opacity=channel([[0,0],[t,opacity],[d-t,opacity],[d,0]].filter((p,i,all)=>i===0||p[0]>all[i-1][0]) as [number,number][],preset.ease);
  if (preset.mode==="slide-in") {
    const x=numberParam(e,"transform.positionX",0);
    a["transform.positionX"]=channel([[0,x-canvasWidth],[t,x]],preset.ease);
  }
  if (preset.mode==="zoom-in") {
    for (const key of ["transform.scaleX","transform.scaleY"]) {
      const s=numberParam(e,key,1); a[key]=channel([[0,s*0.8],[t,s]],preset.ease);
    }
  }
  return a;
}
export function applyMotion(editor: EditorCore, preset: MotionPreset) {
  const refs=editor.selection.getSelectedElements();
  const items=editor.timeline.getElementsWithTracks({elements:refs});
  if (!items.length) throw new Error("Select a timeline layer first.");
  const width=editor.project.getActive().settings.canvasSize.width;
  editor.command.execute({command:new UpdateElementsCommand({updates:items.map(({element,track})=>({
    trackId:track.id,elementId:element.id,patch:{animations:motionAnimations(element,preset,width)}
  }))})});
}
export function applyGraphEase(editor: EditorCore, ease: Ease) {
  const refs=editor.selection.getSelectedElements();
  const items=editor.timeline.getElementsWithTracks({elements:refs});
  if (!items.length) throw new Error("Select a layer with keyframes first.");
  const updates=items.map(({element,track})=>{
    const animations={...element.animations};
    for (const [path,data] of Object.entries(animations)) {
      if (!data) continue;
      const fix=(c: any) => {
        if (!c?.keys?.every((k: any)=>typeof k.value==="number" && "segmentToNext" in k)) return c;
        const points=c.keys.map((k: any)=>[mediaTimeToSeconds({time:k.time}),k.value] as [number,number]);
        const curve=channel(points,ease);
        return {...c,keys:curve.keys.map((k,i)=>({...k,id:c.keys[i].id}))};
      };
      animations[path]=isLeafChannelData(data) ? fix(data) : Object.fromEntries(Object.entries(data).map(([k,c])=>[k,fix(c)]));
    }
    return {trackId:track.id,elementId:element.id,patch:{animations}};
  });
  editor.command.execute({command:new UpdateElementsCommand({updates})});
}