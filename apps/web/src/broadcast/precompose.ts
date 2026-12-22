import { AddTrackCommand, BatchCommand, DeleteElementsCommand, InsertElementCommand } from "@/commands";
import { buildElementFromMedia } from "@/timeline/element-utils";
import { calculateTotalDuration, type SceneTracks } from "@/timeline";
import { mediaTimeFromSeconds, mediaTimeToSeconds } from "@/wasm";
import { processMediaAssets } from "@/media/processing";
import { buildScene } from "@/services/renderer/scene-builder";
import { SceneExporter } from "@/services/renderer/scene-exporter";
import type { EditorCore } from "@/core";

const seconds=(t:Parameters<typeof mediaTimeToSeconds>[0]["time"])=>mediaTimeToSeconds({time:t});
const time=(s:number)=>mediaTimeFromSeconds({seconds:Math.max(0,s)});

export async function precomposeSelection(editor:EditorCore,onProgress:(s:string)=>void) {
  const parent=editor.scenes.getActiveScene();
  const selected=editor.timeline.getElementsWithTracks({elements:editor.selection.getSelectedElements()});
  if(!selected.length || selected.some(x=>x.element.type==="audio"))
    throw new Error("Select one or more visual layers.");
  const start=Math.min(...selected.map(x=>seconds(x.element.startTime)));
  const refs=new Set(selected.map(x=>x.track.id+"|"+x.element.id));
  const filterTrack=(t:SceneTracks["main"])=>({...t,elements:t.elements
    .filter(e=>refs.has(t.id+"|"+e.id)).map(e=>({...e,startTime:time(seconds(e.startTime)-start)}))});
  const filterAny=(t:SceneTracks["overlay"][number])=>({...t,elements:t.elements
    .filter(e=>refs.has(t.id+"|"+e.id)).map(e=>({...e,startTime:time(seconds(e.startTime)-start)}))}) as typeof t;
  const tracks:SceneTracks={main:filterTrack(parent.tracks.main),
    overlay:parent.tracks.overlay.map(filterAny).filter(t=>t.elements.length),audio:[]};
  const duration=calculateTotalDuration({tracks});
  const project=editor.project.getActive(), {canvasSize,fps}=project.settings;
  const rootNode=buildScene({tracks,mediaAssets:editor.media.getAssets(),duration,canvasSize,
    background:{type:"color",color:"transparent"}});
  const exporter=new SceneExporter({width:canvasSize.width,height:canvasSize.height,fps,
    format:"webm",quality:"high",preserveAlpha:true});
  exporter.on("progress",p=>onProgress("Rendering pre-composition "+Math.round(p*100)+"%"));
  onProgress("Rendering pre-composition locally...");
  const buffer=await exporter.export({rootNode});
  if(!buffer) throw new Error("Pre-composition rendering failed.");
  const file=new File([buffer],"Pre-composition.webm",{type:"video/webm"});
  const processed=await processMediaAssets({files:[file]});
  if(!processed[0]) throw new Error("Could not save the pre-composition.");
  const asset=await editor.media.addMediaAsset({projectId:project.metadata.id,asset:processed[0]});
  if(!asset) throw new Error("Could not save the pre-composition.");
  if(editor.scenes.getActiveScene().id!==parent.id) throw new Error("The active composition changed.");
  const sceneId=await editor.scenes.createScene({name:"Pre-composition",isMain:false});
  editor.scenes.setScenes({scenes:editor.scenes.getScenes().map(s=>s.id===sceneId?{...s,tracks}:s)});
  const track=new AddTrackCommand({type:"video"});
  const element=buildElementFromMedia({mediaId:asset.id,mediaType:"video",name:asset.name,
    duration,startTime:time(start)});
  editor.command.execute({command:new BatchCommand([track,
    new DeleteElementsCommand({elements:selected.map(x=>({trackId:x.track.id,elementId:x.element.id}))}),
    new InsertElementCommand({element,placement:{mode:"explicit",trackId:track.getTrackId()}})])});
  onProgress("Pre-composition added. Its editable source is in Scenes. Changes require a new render.");
}
