import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, Images, Trash2 } from "lucide-react";
import { api, useApp, names } from "./shared";
import "./gallery.css";

function url(role,item,file) {
  return "/api/gallery/"+role+"/"+item._id+"/"+file;
}
export function Gallery({role,item,remove,busy}) {
  const files = item.gallery || [];
  const [index,setIndex] = useState(0);
  const dialog = useRef(null);
  if (!files.length) return null;
  const current = index % files.length;
  const name = item[names[role]];
  const move = delta => setIndex((current+files.length+delta)%files.length);
  return <section className="venue-gallery" aria-label="Location photos">
    {!remove && <h3><Images size={20}/> Listing photos <small>{files.length}</small></h3>}
    <div className="venue-strip">
      {files.map((file,i)=><div key={file}>
        <button type="button" className="venue-thumb" onClick={()=>{setIndex(i);dialog.current.showModal()}}>
          <img loading="lazy" src={url(role,item,file)} alt={name+" photo "+(i+1)}/>
        </button>
        {remove && <button disabled={busy} type="button" className="plain venue-remove" onClick={()=>remove(file)}>
          <Trash2 size={15}/> Remove</button>}
      </div>)}
    </div>
    <dialog className="venue-dialog" ref={dialog} aria-label={name+" photos"}
      onKeyDown={e=>{if(e.key==="ArrowLeft")move(-1);if(e.key==="ArrowRight")move(1)}}>
      <div className="split"><strong>{name}</strong>
        <button aria-label="Close photo" onClick={()=>dialog.current.close()}><X size={20}/></button></div>
      {files.map((file,i)=>i===current && <img key={file} loading="lazy" src={url(role,item,file)} alt={name+" photo "+(i+1)}/>)}
      <div className="split">
        <button aria-label="Previous photo" onClick={()=>move(-1)} disabled={files.length===1}><ChevronLeft/></button>
        <span aria-live="polite">{current+1} / {files.length}</span>
        <button aria-label="Next photo" onClick={()=>move(1)} disabled={files.length===1}><ChevronRight/></button>
      </div>
    </dialog>
  </section>;
}

export function GalleryManager(){
  const {me:{role,user},refresh,show} = useApp();
  const [busy,setBusy] = useState(false), [progress,setProgress] = useState(""),
    [error,setError] = useState(""), [files,select] = useState([]);
  const count = user.gallery?.length || 0;
  async function submit(e){
    e.preventDefault();
    if(busy || !files.length) return;
    if(files.length+count>12) return setError("Select up to "+(12-count)+" more photos.");
    const form = e.currentTarget;
    const failures=[];
    setError("");setBusy(true);
    try {
      for(const [i,file] of files.entries()){
        setProgress("Uploading "+(i+1)+" of "+files.length);
        const body = new FormData();
        body.append("file",file);
        try {await api("gallery",body)}
        catch(err){failures.push(file.name+" — "+err.message)}
      }
      form.reset();select([]);
      await refresh();
      if(failures.length) setError(failures.join(" "));
      if(files.length>failures.length) show((files.length-failures.length)+" photo(s) published.");
    } catch(err){setError(err.message)}
    finally {setBusy(false);setProgress("")}
  }
  async function remove(file){
    if(busy || !confirm("Remove this photo from your public listing?"))return;
    setBusy(true);setError("");
    try {await api("gallery/"+file,undefined,"DELETE");await refresh();show("Photo removed.")}
    catch(err){setError(err.message)}
    finally{setBusy(false)}
  }
  return <div className="card pad venue-editor">
    <div className="split"><strong>Public listing photos</strong><small>{count} / 12</small></div>
    <p>{role==="ngo"?"Show the building, rooms and facilities. Keep children, residents, documents and identifying information out of public photos.":"Show your entrance, rooms and facilities. Leave out patients, records and personal details."}</p>
    {count<12 && <form onSubmit={submit} className="form">
      <label>Choose one or more photos · JPG, PNG or WebP · 4 MB each
        <input type="file" multiple required accept="image/jpeg,image/png,image/webp" disabled={busy}
          onChange={e=>{select(Array.from(e.target.files));setError("")}}/>
      </label>
      <button disabled={busy || !files.length}>{progress || (files.length ? "Publish photos ("+files.length+")" : "Publish photos")}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    <Gallery role={role} item={user} remove={remove} busy={busy}/>
  </div>
}
