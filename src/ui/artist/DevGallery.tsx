import { useRef, useState } from "react";
import { artworkAssets, collections, validateBlueprint, type Blueprint } from "../../modules/design/artist";
import { ApiError, request } from "../api";
import { studioPost, type Project } from "./DesignerStudio";

type Package = { draft: Blueprint; images: Record<string,string> };
type Entry = {file:File; name:string; digest:string; kind:Blueprint["kind"]; credit:string; rights:string};
type Revision = { id:string; revision:number };
type Preview = { hide:number; publish:number; preview:string };
async function read(file:File):Promise<Package> {
  if (file.size>32*1024*1024) throw Error("Choose Studio packages up to 32 MB each.");
  const {draft,images} = JSON.parse(await file.text()) as Package;
  const checked = validateBlueprint({...draft,cleared:true},true);
  if (!checked.importDigest || checked.design.template !== "blank" || !checked.layers.length ||
      checked.layers.some(l=>l.hidden) || !checked.layers.flatMap(artworkAssets).every(id=>typeof images?.[id]==="string"))
    throw Error("Check artwork and source in " + file.name);
  return {draft:checked,images};
}
export function DevGallery({back}:{back:()=>void}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [cleared,setCleared] = useState(false);
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [plan,setPlan] = useState<(Preview & {selection:Revision[]})>();
  const paused=useRef(false);
  const transferred=useRef(new Map<string,string>());
  async function run(work:()=>Promise<void>){
    paused.current=false;
    setBusy(true); setError(""); setStatus("");
    try {await work();}
    catch(e){setError((e as Error).message);setStatus("");}
    finally{setBusy(false);}
  }
  async function choose(files:File[]) {
    setPlan(undefined);setEntries([]);setCleared(false);transferred.current.clear();
    if(!files.length || files.length>200) throw Error("Choose 1 to 200 prepared imports.");
    const list:Entry[]=[];
    for(const file of files) {
      const {draft}=await read(file);
      const {name,kind,credit,rights,importDigest}=draft;
      if(list.some(e=>e.digest===importDigest)) throw Error("Duplicate source in " + file.name);
      list.push({file,name,kind,credit,rights,digest:importDigest!});
    }
    if(Object.keys(collections).some(k=>!list.some(e=>e.kind===k)))throw Error("Include at least one design for each collection.");
    setEntries(list);
  }
  async function stage(){
    setPlan(undefined);
    const {projects} = await request<{projects:Project[]}>("/api/admin/studio");
    const selection:Revision[]=[];
    for(const [i,entry] of entries.entries()) {
      const {draft,images} = await read(entry.file);
      const task=(i+1)+" of "+ entries.length+" · "+draft.name;
      setStatus(task);
      if(paused.current)throw Error("Paused. Continue with the same files.");
      const existing=projects.find(p=>p.draft.importDigest===entry.digest);
      if(existing) {
        if(existing.stage!=="review" || existing.revision!==2 || existing.live_id || existing.draft.name!==draft.name ||
          existing.draft.credit!==draft.credit || existing.draft.rights!==draft.rights || existing.kind!==draft.kind)
          throw Error("Check the existing Studio project for "+draft.name);
        selection.push({id:existing.id, revision:existing.revision});
        continue;
      }
      const ids=new Map<string,string>();
      for(const asset of new Set(draft.layers.flatMap(artworkAssets))) {
        const key=entry.digest+"/"+asset;
        while(!transferred.current.has(key)) {
          if(paused.current)throw Error("Paused. Continue with the same files.");
          try {
            const result=await studioPost<{id:string}>({action:"upload",image:images[asset]});
            transferred.current.set(key,result.id);
          }catch(e) {
            if(!(e instanceof ApiError) || e.status!==429) throw e;
            setStatus(task+" · Waiting for the next Studio upload window…");
            await new Promise(resolve=>setTimeout(resolve,15000));
          }
        }
        ids.set(asset,transferred.current.get(key)!);
      }
      for(const layer of draft.layers) {
        if(layer.asset)layer.asset=ids.get(layer.asset)!;
        if(layer.sequence)layer.sequence.sheets=layer.sequence.sheets.map(id=>ids.get(id)!);
      }
      selection.push(await studioPost<Revision>({action:"stage-dev-import",draft}));
    }
    const preview=await studioPost<Preview>({action:"preview-dev-gallery",selection});
    setPlan({...preview,selection});setStatus("Uploads saved privately. Review before replacing the gallery.");
  }
  async function publish(){
    if(!plan || !cleared)return;
    const {selection,preview}=plan;
    const result=await studioPost<Preview>({action:"replace-dev-gallery",selection,preview});
    setStatus("Published "+result.publish+" designs and hid "+result.hide+" original listings in DEV.");
    setPlan(undefined);setEntries([]);setCleared(false);
  }
  return <><header className="ds-top"><strong>Designer Studio · DEV gallery</strong>
    <button disabled={busy} onClick={back}>Back to library</button>
  </header>
  <main className="ds-library">
    <h1>Load reviewed Studio imports</h1>
    <p>Choose the prepared JSON files together. Studio saves each design privately first. Keep this tab open during upload.</p>
    <input type="file" aria-label="Prepared Studio files" multiple accept=".json" disabled={busy}
      onChange={e=>{const files=Array.from(e.target.files||[]);void run(()=>choose(files));}}/>
    <p role="status">{status}</p>{error && <p role="alert">{error}</p>}
    {!!entries.length && <>
      <h2>{entries.length} designs</h2>
      <p>{Object.entries(collections).map(([k,title])=>entries.filter(e=>e.kind===k).length+" "+title.toLowerCase()).join(" · ")}</p>
      <details><summary>Review names, credit and rights</summary>
        {entries.map(e=><p key={e.digest}>{e.name} · {collections[e.kind]} · {e.credit} · {e.rights}</p>)}
      </details>
      <label className="ds-check"><input type="checkbox" checked={cleared} disabled={busy}
        onChange={e=>setCleared(e.target.checked)}/>I reviewed the imports and confirmed commercial use, editing, retention and export rights for the artwork.</label>
      {busy && !plan && <button onClick={()=>{paused.current=true;}}>Pause upload</button>}
      {!plan && !busy && <button className="ds-primary" disabled={!cleared} onClick={()=>void run(stage)}>Upload or resume private imports</button>}
      {plan && <><p>Existing saved and sent designs will keep working. Published artwork is public.</p>
        <button className="ds-primary" disabled={busy || !cleared} onClick={()=>void run(publish)}>
          Publish {plan.publish} designs and hide {plan.hide} originals in DEV
        </button></>}
    </>}
  </main></>;
}
