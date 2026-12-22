"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useEditor } from "@/editor/use-editor";
import { DEFAULT_GRADE, GRADE_KEYS, readGrade, type Grade } from "./grade";

const presets: Record<string, Grade> = {
  Neutral: DEFAULT_GRADE,
  Broadcast: { exposure: 4, contrast: 12, saturation: 5, warmth: 0, vignette: 0 },
  Cinematic: { exposure: -5, contrast: 22, saturation: -12, warmth: 12, vignette: 28 },
  Monochrome: { exposure: 0, contrast: 20, saturation: -100, warmth: 0, vignette: 15 },
  Warm: { exposure: 3, contrast: 5, saturation: 8, warmth: 40, vignette: 0 },
};

export function GradeControls() {
  const editor = useEditor();
  const selected = useEditor(e => e.selection.getSelectedElements());
  const item = useEditor(e => e.timeline.getElementsWithTracks({ elements: e.selection.getSelectedElements() })[0]?.element);
  const [message, setMessage] = useState("");
  const visual = selected.length === 1 && item && (item.type === "video" || item.type === "image");
  const grade = visual ? readGrade(item.params) ?? DEFAULT_GRADE : DEFAULT_GRADE;
  function apply(next: Grade, enabled = true) {
    if (!visual || !item) { setMessage("Select a video or image on the timeline first."); return; }
    const params: Record<string, number | string | boolean> = { ...item.params, "broadcut.grade": enabled };
    for (const key of GRADE_KEYS) params["broadcut." + key] = next[key];
    editor.timeline.updateElements({ updates: [{ ...selected[0], patch: { params } }] });
    setMessage("Applied to selected clip.");
  }
  return <div className="flex flex-col gap-2 border-b p-3">
    <h3 className="font-semibold">BroadCut color and lens effects</h3>
    <p className="text-xs text-muted-foreground">Select a video or image on the timeline.</p>
    <div className="flex flex-wrap gap-1">{Object.entries(presets).map(([name, value]) =>
      <Button key={name} size="sm" variant="outline" onClick={() => apply(value, name !== "Neutral")}>{name}</Button>)}</div>
    {GRADE_KEYS.map(key => <label key={key} className="text-xs capitalize">
      {key} {grade[key]}
      <input className="w-full" type="range" min={key === "vignette" ? 0 : -100} max="100" step="1"
        disabled={!visual} value={grade[key]} onChange={e => apply({ ...grade, [key]: Number(e.target.value) })} />
    </label>)}
    <p role="status" className="text-xs text-muted-foreground">{message}</p>
  </div>;
}


