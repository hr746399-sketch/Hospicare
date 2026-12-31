import { useState, useEffect } from "react";
import { api, useApp } from "../../Client-Side/src/shared";

export function Moderation() {
  const { show } = useApp();
  const [status, filter] = useState("Pending"), [page, go] = useState(0);
  const [rows, set] = useState(), [busy, lock] = useState(false), [version, tick] = useState(0);
  useEffect(() => {
    let active = true;
    set(undefined);
    api("moderation?status=" + status + "&page=" + page)
      .then(x => { if (active) set(x); })
      .catch(e => { if (active) { show(e.message); set(null); } });
    return () => { active = false; };
  }, [page, status, version]);
  async function decide(item, decision) {
    lock(true);
    try {
      await api("moderation/" + item._id, { revision: item.revision, status: decision }, "PUT");
      show("Review " + decision.toLowerCase());
      if (page && rows.length === 1) go(page-1);
    } catch (e) { show(e.message); }
    finally { tick(v => v+1); lock(false); }
  }
  return <>
    <p>Check for personal and medical details before publishing.</p>
    <select aria-label="Review status" disabled={busy} value={status} onChange={e => { filter(e.target.value); go(0); }}>
      {["Pending","Published","Rejected"].map(s => <option key={s}>{s}</option>)}
    </select>
    <button disabled={busy} onClick={() => tick(v => v+1)}>Refresh</button>
    {rows === null && <p>Could not load reviews. Try refreshing.</p>}
    {rows?.length === 0 && <p>No reviews on this page.</p>}
    {rows?.slice(0,10).map(x => <article className="card" key={x._id} style={{padding:20,marginBlock:16,overflowWrap:"anywhere"}}>
      <strong>{x.title} · {x.role} · {x.rating}/5</strong>
      <p><a href={"/details/" + x.role + "/" + x.listing} target="_blank" rel="noopener">Open listing ↗</a></p>
      <p style={{whiteSpace:"pre-wrap"}}>{x.comment}</p>
      {x.status !== "Published" && <button disabled={busy} onClick={() => decide(x,"Published")}>Publish</button>}
      {x.status !== "Rejected" && <button disabled={busy} onClick={() => decide(x,"Rejected")}>{x.status === "Published" ? "Unpublish" : "Reject"}</button>}
    </article>)}
    {page > 0 && <button disabled={busy} onClick={() => go(page-1)}>Previous</button>}
    {rows?.length > 10 && <button disabled={busy} onClick={() => go(page+1)}>Next</button>}
  </>;
}
