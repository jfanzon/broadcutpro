"use client";
import { useEffect, useState } from "react";
import { SYSTEM_FONTS } from "@/fonts/system-fonts";
import { importLocalFont, loadLocalFonts } from "@/fonts/local-fonts";

export function FontPicker({defaultValue,onValueChange,className}:{
  defaultValue?:string; onValueChange?:(value:string)=>void; className?:string;
}) {
  const [fonts,setFonts]=useState<string[]>([]),[error,setError]=useState("");
  useEffect(()=>{
    const refresh=()=>{void loadLocalFonts().then(setFonts).catch(()=>{});};
    refresh();window.addEventListener("broadcut-fonts-changed",refresh);
    return ()=>window.removeEventListener("broadcut-fonts-changed",refresh);
  },[]);
  const options=[...new Set([...(defaultValue?[defaultValue]:[]),...SYSTEM_FONTS,...fonts])].sort();
  return <div className={"flex flex-col gap-1 "+(className||"")}>
    <select className="w-full rounded border bg-input p-1 text-sm" value={defaultValue||"Arial"} onChange={e=>onValueChange?.(e.target.value)}>
      {options.map(f=><option key={f} value={f}>{f}</option>)}
    </select>
    <label className="cursor-pointer text-xs text-secondary-foreground">Import local font
      <input className="sr-only" type="file" accept=".ttf,.otf,.woff,.woff2" onChange={async e=>{
        const file=e.target.files?.[0];e.target.value="";if(!file)return;
        try {const family=await importLocalFont(file);setError("");onValueChange?.(family);}
        catch(err){setError(err instanceof Error?err.message:"Font import failed.");}
      }} />
    </label>
    {error&&<span className="text-xs text-destructive">{error}</span>}
  </div>;
}