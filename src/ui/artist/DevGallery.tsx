import { useRef, useState } from "react";
import { artworkAssets, mapArtworkAssets, collections, validateBlueprint, type Blueprint } from "../../modules/design/artist";
import { ApiError, request } from "../api";
import { studioPost, type Project } from "./DesignerStudio";

type Target = { id:string; revision:number; edition:string };
type Package = { draft: Blueprint; images: Record<string,string>; revisionOf?:Target };
type Entry = {revisionOf?:Target; file:File; name:string; digest:string; kind:Blueprint["kind"]; credit:string; rights:string};
type Revision = { id:string; revision:number; edition?:string; draft?:Blueprint };
type Preview = { hide:number; publish:number; preview:string };
async function read(file:File):Promise<Package> {
  if (file.size>32*1024*1024) throw Error("Choose Studio packages up to 32 MB each.");
  const {draft,images,revisionOf} = JSON.parse(await file.text()) as Package;
  const checked = validateBlueprint({...draft,cleared:true},true);
  if (!checked.importDigest || checked.design.template !== "blank" || !checked.layers.length ||
      checked.layers.some(l=>l.hidden) || !images ||
      (revisionOf ? !revisionOf.id || !revisionOf.edition || !Number.isInteger(revisionOf.revision)
        : !checked.layers.flatMap(artworkAssets).every(id=>typeof images[id]==="string")))
    throw Error("Check artwork and source in " + file.name);
  return {draft:checked,images,revisionOf};
}
type NameChange = Target & { previousName:string; newName:string };

function DesignNames({back}:{back:()=>void}) {
  const [plan, setPlan] = useState<{selection:NameChange[]; preview:string}>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function review(file:File) {
    setBusy(true);
    setPlan(undefined);
    setStatus("Checking the published editions…");
    try {
      if (file.size > 256_000) throw Error("Choose a name list up to 256 KB.");
      const rows = JSON.parse(await file.text());
      if (!Array.isArray(rows) || !rows.length || rows.length > 200)
        throw Error("Choose a list of 1 to 200 design names.");
      const selection = rows.map(({id, revision, edition, previousName, newName}) => {
        if (typeof previousName !== "string" || typeof newName !== "string")
          throw Error("Include the previous and new name for each design.");
        return {id, revision, edition, previousName, newName};
      });
      const {preview} = await studioPost<Preview>({action:"preview-dev-revisions", selection});
      setPlan({selection,preview});
      setStatus("Review the name changes below before publishing.");
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  async function publish() {
    if (!plan) return;
    setBusy(true);
    setStatus("Publishing design names…");
    try {
      const result = await studioPost<Preview>({action:"publish-dev-revisions", ...plan});
      setStatus("Published " + result.publish + " design names in DEV. Previous editions are retained.");
      setPlan(undefined);
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <main className="ds-library">
    <button disabled={busy} onClick={back}>Back to DEV gallery</button>
    <h1>Update design names in DEV</h1>
    <p>Choose a JSON list for your published imports. Artwork, descriptions and saved designs stay unchanged.</p>
    <input type="file" aria-label="Design name list" accept=".json" disabled={busy}
      onChange={e=>{const file=e.target.files?.[0]; e.target.value=""; if(file) void review(file);}}/>
    <p role="status">{status}</p>
    {plan && <>
      <button className="ds-primary" disabled={busy} onClick={()=>void publish()}>
        Publish {plan.selection.length} design names in DEV
      </button>
      <ol>{plan.selection.map(row=><li key={row.id}>{row.previousName} → <strong>{row.newName}</strong></li>)}</ol>
    </>}
  </main>;
}

export function DevGallery({back}:{back:()=>void}) {
  const [names, setNames] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const revising = !!entries[0]?.revisionOf;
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
      const {draft,revisionOf}=await read(file);
      const {name,kind,credit,rights,importDigest}=draft;
      if(list.some(e=>e.digest===importDigest)) throw Error("Duplicate source in " + file.name);
      if (list.length && !!list[0].revisionOf !== !!revisionOf)
        throw Error("Choose either new imports or corrections in a batch.");
      list.push({file,name,kind,credit,rights,digest:importDigest!,revisionOf});
    }
    if(!list[0].revisionOf && Object.keys(collections).some(k=>!list.some(e=>e.kind===k)))throw Error("Include at least one design for each collection.");
    setEntries(list);
  }
  async function upload(task:string, keys:string[], images:Record<string,string>, digest:string, csrfToken:string) {
    const pending=keys.filter(k=>!transferred.current.has(digest+"/"+k));
    while (pending.length) {
      const group:string[]=[];
      let size=0;
      for(const key of pending) {
        const len=images[key].length;
        if(size+len>2_000_000 || group.length===10)break;
        group.push(key);
        size+=len;
      }
      if(!group.length) throw Error("Check the size of the artwork in "+task);
      for(let attempts=0;;) {
        if(paused.current)throw Error("Paused. Continue with the same files.");
        try {
          const {ids}=await studioPost<{ids:string[]}>({
            action:"upload-dev-sheets", image:group.map(k=>images[k]), selection:group,
          },csrfToken);
          if(ids.length!==group.length)throw Error("Check the uploaded artwork.");
          group.forEach((k,i)=>transferred.current.set(digest+"/"+k,ids[i]));
          pending.splice(0,group.length);
          setStatus(task);
          break;
        } catch(e) {
          if(!(e instanceof ApiError))throw e;
          if(e.code==="daily_storage_limit")throw Error(task+" · "+e.message+" Resume with the same files.");
          const limited=e.status===429;
          if(!limited && (![0,502,503,504].includes(e.status) || ++attempts>4))throw e;
          setStatus(task+(limited?" · Waiting for the next Studio upload window…":" · Retrying the interrupted upload…"));
          await new Promise(resolve=>setTimeout(resolve,limited ? 15000 : 1000*2**attempts));
        }
      }
    }
  }
  async function stage(){
    setPlan(undefined);
    // Keep the CSRF token only for this transfer. A resume or the separate
    // publish action obtains it afresh. The server verifies every request.
    const {csrfToken}=await request<{csrfToken:string}>("/api/session");
    if(!csrfToken) throw Error("Sign in again to continue the upload.");
    const {projects} = await request<{projects:Project[]}>("/api/admin/studio");
    const selection:Revision[]=[];
    for(const [i,entry] of entries.entries()) {
      const {draft,images,revisionOf} = await read(entry.file);
      if(draft.importDigest!==entry.digest || draft.name!==entry.name || draft.credit!==entry.credit ||
          draft.rights!==entry.rights || draft.kind!==entry.kind ||
          JSON.stringify(revisionOf)!==JSON.stringify(entry.revisionOf)) throw Error("Review the changed selection again.");
      const task=(i+1)+" of "+ entries.length+" · "+draft.name;
      setStatus(task);
      if(paused.current)throw Error("Paused. Continue with the same files.");
      const existing=projects.find(p=>p.draft.importDigest===entry.digest);
      if(revisionOf) {
        if(!existing || existing.stage!=="published" || existing.archived || existing.trashed ||
            existing.live_id!==revisionOf.edition || existing.id!==revisionOf.id ||
            existing.revision!==revisionOf.revision || existing.kind!==draft.kind ||
            existing.draft.name!==draft.name || existing.draft.credit!==draft.credit ||
            existing.draft.source!==draft.source || existing.draft.rights!==draft.rights)
          throw Error("Review the published version of "+draft.name);
      } else if(existing) {
        if(existing.stage!=="review" || existing.revision!==2 || existing.live_id || existing.draft.name!==draft.name ||
          existing.draft.credit!==draft.credit || existing.draft.rights!==draft.rights || existing.kind!==draft.kind)
          throw Error("Check the existing Studio project for "+draft.name);
        selection.push({id:existing.id, revision:existing.revision});
        continue;
      }
      const prior=new Set(existing?.draft.layers.flatMap(artworkAssets));
      const keys=[...new Set(draft.layers.flatMap(artworkAssets))].filter(k=>!prior.has(k));
      if(keys.some(k=>typeof images[k]!=="string"))throw Error("Missing artwork in "+draft.name);
      await upload(task,keys,images,entry.digest,csrfToken);
      for(const layer of draft.layers)
        mapArtworkAssets(layer,id=>prior.has(id) ? id : transferred.current.get(entry.digest+"/"+id)!);
      selection.push(revisionOf ? {id:revisionOf.id,revision:revisionOf.revision,edition:revisionOf.edition,draft}
        : await studioPost<Revision>({action:"stage-dev-import",draft},csrfToken));
    }
    const preview=await studioPost<Preview>({action:revising?"preview-dev-revisions":"preview-dev-gallery",selection},csrfToken);
    setPlan({...preview,selection});setStatus(revising?"Corrections saved privately. Review before publishing new editions.":"Uploads saved privately. Review before replacing the gallery.");
  }
  async function publish(){
    if(!plan || !cleared)return;
    const {selection,preview}=plan;
    const result=await studioPost<Preview>({action:revising?"publish-dev-revisions":"replace-dev-gallery",selection,preview});
    setStatus(revising?"Published "+result.publish+" corrected editions in DEV. Previous editions are retained.":"Published "+result.publish+" designs and hid "+result.hide+" original listings in DEV.");
    setPlan(undefined);setEntries([]);setCleared(false);
  }
  if (names) return <DesignNames back={()=>setNames(false)}/>;
  return <><header className="ds-top"><strong>Designer Studio · DEV gallery</strong>
    <button disabled={busy} onClick={back}>Back to library</button>
  </header>
  <main className="ds-library">
    <h1>Load reviewed Studio imports</h1>
    {!entries.length && <button disabled={busy} onClick={()=>setNames(true)}>Update design names</button>}
    <p>Choose the prepared JSON files together. Upload corrections separately from new imports.
      Studio keeps the current gallery live until you publish. Keep this tab open during upload.</p>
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
          {revising ? "Publish "+plan.publish+" corrected editions in DEV" :
            "Publish "+plan.publish+" designs and hide "+plan.hide+" originals in DEV"}
        </button></>}
    </>}
  </main></>;
}
