import type { ParamValues } from "@/params";

export type Grade = { exposure: number; contrast: number; saturation: number; warmth: number; vignette: number };
export const DEFAULT_GRADE: Grade = { exposure: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 0 };
export const GRADE_KEYS = ["exposure", "contrast", "saturation", "warmth", "vignette"] as const;

export function readGrade(params: ParamValues): Grade | undefined {
  if (params["broadcut.grade"] !== true) return undefined;
  const grade = { ...DEFAULT_GRADE };
  for (const key of GRADE_KEYS) {
    const value = params["broadcut." + key];
    if (typeof value === "number") grade[key] = Math.max(key === "vignette" ? 0 : -100, Math.min(100, value));
  }
  return grade;
}

export function gradeSource(source: CanvasImageSource, width: number, height: number, grade?: Grade): CanvasImageSource {
  if (!grade) return source;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  const warm = Math.max(0, grade.warmth) / 100;
  const cool = Math.max(0, -grade.warmth) / 100;
  ctx.filter = "brightness(" + (1 + grade.exposure / 150) + ") contrast(" + (1 + grade.contrast / 120) +
    ") saturate(" + (1 + grade.saturation / 100) + ") sepia(" + warm * 0.45 + ") hue-rotate(" + cool * 20 + "deg)";
  ctx.drawImage(source, 0, 0, width, height);
  ctx.filter = "none";
  if (grade.vignette > 0) {
    ctx.globalCompositeOperation = "source-atop";
    const radius = Math.hypot(width, height) / 2;
    const gradient = ctx.createRadialGradient(width / 2, height / 2, radius * 0.35, width / 2, height / 2, radius);
    gradient.addColorStop(0, "rgba(0,0,0,0)");
    gradient.addColorStop(1, "rgba(0,0,0," + grade.vignette / 125 + ")");
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  }
  return canvas;
}
