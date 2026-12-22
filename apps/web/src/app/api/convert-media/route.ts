import { mkdtemp, writeFile, readFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

export const runtime="nodejs";
export const maxDuration=3600;
const execute=promisify(execFile);
async function binary(name:string) {
  const bundled=path.join(process.cwd(),"ffmpeg",name+(process.platform==="win32"?".exe":""));
  try {await access(bundled);return bundled;} catch {return name;}
}
export async function POST(request:Request) {
  let dir:string|undefined;
  try {
    const form=await request.formData(), file=form.get("file");
    if(!(file instanceof File) || file.size>1024*1024*1024 || !file.size)
      return Response.json({error:"Choose a video under 1 GB."},{status:400});
    dir=await mkdtemp(path.join(tmpdir(),"broadcut-media-"));
    const input=path.join(dir,"input");
    await writeFile(input,Buffer.from(await file.arrayBuffer()));
    const probe=await execute(await binary("ffprobe"),["-v","error","-show_streams","-of","json",input],{maxBuffer:8*1024*1024});
    const streams=JSON.parse(probe.stdout).streams as Array<{codec_type:string;pix_fmt?:string;tags?:Record<string,string>}>;
    const video=streams.find(s=>s.codec_type==="video");
    if(!video) throw new Error("No video stream found.");
    const alpha=/(yuva|rgba|bgra|argb|abgr|gbrap|ya\d|ayuv|pal8)/i.test(video.pix_fmt||"") ||
      video.tags?.alpha_mode==="1";
    const ext=alpha?"webm":"mp4", output=path.join(dir,"output."+ext);
    const args=["-nostdin","-v","error","-y","-i",input,"-map","0:v:0","-map","0:a?"];
    if(alpha) args.push("-c:v","libvpx-vp9","-pix_fmt","yuva420p","-auto-alt-ref","0","-crf","24","-b:v","0","-c:a","libopus");
    else args.push("-c:v","libx264","-pix_fmt","yuv420p","-preset","veryfast","-crf","18","-c:a","aac","-movflags","+faststart");
    await execute(await binary("ffmpeg"),[...args,output],{maxBuffer:8*1024*1024});
    const data=await readFile(output);
    return new Response(new Uint8Array(data),{headers:{"Content-Type":alpha?"video/webm":"video/mp4","X-BroadCut-Extension":ext}});
  } catch(error) {
    return Response.json({error:error instanceof Error?error.message:"Local conversion failed."},{status:500});
  } finally {if(dir) await rm(dir,{recursive:true,force:true});}
}
