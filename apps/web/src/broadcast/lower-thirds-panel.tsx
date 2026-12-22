"use client";
import { create } from "zustand";
import { Button } from "@/components/ui/button";
type Layer={compId:number;layerIndex:number;comp:string;name:string;text:string;expression:boolean};
type State={session:string;layers:Layer[];originals:Layer[];busy:boolean;message:string;
  set:(patch:Partial<Omit<State,"set"|"edit">>)=>void;edit:(i:number,text:string)=>void};
const useLowerThirds=create<State>((set)=>({
  session:"",layers:[],originals:[],busy:false,message:"",
  set:patch=>set(patch),edit:(i,text)=>set(s=>({layers:s.layers.map((l,j)=>i===j?{...l,text}:l)}))
}));
export function LowerThirdPanel(){
  const {session,layers,originals,busy,message,set}=useLowerThirds();
  async function load(file?:File){
    if(!file)return;
    set({busy:true,session:"",layers:[],originals:[],message:"Opening a local copy in After Effects..."});
    try{
      const form=new FormData();form.append("file",file);
      const res=await fetch("/api/aep",{method:"POST",body:form}), data=await res.json();
      if(!res.ok)throw new Error(data.error||"Could not open AEP.");
      set({session:data.session,layers:data.layers,originals:data.layers,
        message:data.layers.length?"Edit source text in the right panel.":"No text layers found."});
    }catch(e){set({message:e instanceof Error?e.message:"Could not open AEP."});}finally{set({busy:false});}
  }
  async function save(){
    set({busy:true,message:"Saving a new AEP copy..."});
    try{
      const edits=layers.filter((l,i)=>!l.expression&&l.text!==originals[i]?.text)
        .map(({compId,layerIndex,text})=>({compId,layerIndex,text}));
      const res=await fetch("/api/aep",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({session,edits})});
      if(!res.ok){const d=await res.json();throw new Error(d.error||"Save failed.");}
      const url=URL.createObjectURL(await res.blob()),a=document.createElement("a");
      a.href=url;a.download="BroadCut-LowerThirds.aep";a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
      set({session:"",message:"AEP copy saved. Render it in After Effects."});
    }catch(e){set({message:e instanceof Error?e.message:"Save failed."});}finally{set({busy:false});}
  }
  return <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-sm">
    <h2 className="font-semibold">Lower thirds</h2>
    <p className="text-xs text-muted-foreground">Open an AEP template. Its text controls appear in the right panel. Adobe After Effects must be installed locally.</p>
    <label className="text-xs">AEP template
      <input className="mt-1 block w-full" type="file" accept=".aep" disabled={busy}
        onChange={e=>{const f=e.target.files?.[0];e.target.value="";void load(f);}}/>
    </label>
    <Button disabled={busy||!session||!layers.some((l,i)=>!l.expression&&l.text!==originals[i]?.text)} onClick={()=>void save()}>Save edited AEP copy</Button>
    <p role="status" className="text-xs text-muted-foreground">{message}</p>
  </div>;
}
export function LowerThirdProperties(){
  const {layers,busy,edit}=useLowerThirds();
  return <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-sm">
    <h2 className="font-semibold">Lower-third text</h2>
    {!layers.length&&<p className="text-muted-foreground">Choose an AEP template in Broadcast Essentials.</p>}
    {layers.map((l,i)=><label key={l.compId+":"+l.layerIndex} className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">{l.comp} / {l.name}</span>
      <textarea className="rounded border bg-input p-2" value={l.text} disabled={busy||l.expression} onChange={e=>edit(i,e.target.value)}/>
      {l.expression&&<span className="text-xs text-muted-foreground">Expression controlled</span>}
    </label>)}
  </div>;
}