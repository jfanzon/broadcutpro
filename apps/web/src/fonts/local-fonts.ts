type LocalFont = {family:string; file:Blob};
const DB="broadcut-local-fonts";
function openDb():Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB,1);
    req.onupgradeneeded=()=>req.result.createObjectStore("fonts",{keyPath:"family"});
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
async function records():Promise<LocalFont[]> {
  const db=await openDb();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("fonts","readonly"), req=tx.objectStore("fonts").getAll();
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close();
  });
}
const loaded=new Set<string>();
async function register(font:LocalFont) {
  if(loaded.has(font.family)) return;
  const face=new FontFace(font.family,await font.file.arrayBuffer());
  await face.load(); document.fonts.add(face); loaded.add(font.family);
}
export async function loadLocalFonts() {
  const fonts=await records(); await Promise.allSettled(fonts.map(register));
  return fonts.map(f=>f.family);
}
export async function importLocalFont(file:File) {
  if(!/\.(ttf|otf|woff2?)$/i.test(file.name)) throw new Error("Choose a TTF, OTF, WOFF or WOFF2 font.");
  const family=file.name.replace(/\.[^.]+$/,"").replace(/["\\]/g,"").trim();
  if(!family) throw new Error("Font name is empty.");
  const font={family,file}; await register(font);
  const db=await openDb();
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("fonts","readwrite");tx.objectStore("fonts").put(font);
    tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);
  });
  window.dispatchEvent(new Event("broadcut-fonts-changed"));
  return family;
}