import path from "node:path";
import { env, pipeline, RawImage } from "@huggingface/transformers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let classifier: Promise<any> | undefined;
function getClassifier() {
  if (!classifier) {
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.localModelPath = path.join(process.cwd(), "models") + path.sep;
    env.useBrowserCache = false;
    classifier = pipeline("zero-shot-image-classification", "Xenova/clip-vit-base-patch32", {
      dtype: "q8", local_files_only: true,
    }).catch((error: unknown) => { classifier = undefined; throw error; });
  }
  return classifier;
}
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get("image");
    const labels = JSON.parse(String(form.get("labels") || "[]"));
    if (!(file instanceof File) || file.size > 2 * 1024 * 1024 ||
      !Array.isArray(labels) || labels.length < 2 || labels.length > 24 ||
      !labels.every(x => typeof x === "string" && x.length > 0 && x.length <= 300))
      return Response.json({ error: "Invalid image or descriptions." }, { status: 400 });
    const classify = await getClassifier();
    const image = await RawImage.fromBlob(file);
    const tokens = classify.tokenizer(labels.map((label: string) => "This is a photo of " + label), { padding: true, truncation: true });
    const { pixel_values } = await classify.processor(image);
    const output = await classify.model({ ...tokens, pixel_values });
    const scores = Array.from(output.logits_per_image.data as Float32Array);
    return Response.json({ scores });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Visual matching failed." }, { status: 500 });
  }
}