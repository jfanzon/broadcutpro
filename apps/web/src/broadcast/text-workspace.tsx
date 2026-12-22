"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { TextView } from "@/text/components/assets-view";
import { Captions } from "@/subtitles/components/assets-view";
import { MotionPanel } from "./motion-panel";
export function TextWorkspace(){
  const [tab,setTab]=useState<"text"|"captions"|"motion">("text");
  return <div className="flex h-full flex-col overflow-hidden">
    <div className="flex flex-wrap gap-1 border-b p-2">
      {([["text","Text"],["captions","Auto captions"],["motion","Animations"]] as const).map(([id,label])=>
        <Button key={id} size="sm" variant={tab===id?"secondary":"ghost"} onClick={()=>setTab(id)}>{label}</Button>)}
    </div><div className="min-h-0 flex-1">{tab==="text"?<TextView/>:tab==="captions"?<Captions/>:<MotionPanel textOnly/>}</div>
  </div>;
}