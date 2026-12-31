import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, useApp } from "./shared";

function Editor({ path, reload }) {
  const {refresh}=useApp();
  const [mine, set] = useState(), [busy, lock] = useState(false), [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    api(path + "/mine").then(x => active && set(x)).catch(e => active && fail(e.message));
    return () => { active = false; };
  }, [path]);
  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    lock(true);
    fail("");
    try {
      set(await api(path, { rating: Number(form.get("rating")), comment: form.get("comment") }, "PUT"));
      reload();refresh();
    } catch (e) { fail(e.message); }
    finally { lock(false); }
  }
  return <>
    {error && <p role="alert">{error}</p>}
    {mine !== undefined && <form onSubmit={save} style={{display:"grid",gap:12,maxWidth:640}}>
      <strong aria-live="polite">Your review {mine && "· " + mine.status}</strong>
      <label>Rating
        <select name="rating" required defaultValue={mine?.rating || ""}>
          <option value="">Choose a rating</option>
          {[5,4,3,2,1].map(n => <option key={n} value={n}>{"★".repeat(n)} ({n}/5)</option>)}
        </select>
      </label>
      <label>Share your experience
        <textarea name="comment" required maxLength={800} rows={3} defaultValue={mine?.comment || ""} />
      </label>
      <small>Leave out names, contact details and medical information. Reviews appear without your account name after approval. Edits hide the previous version until approved again.</small>
      <button disabled={busy}>{busy ? "Saving…" : mine ? "Update review" : "Submit for approval"}</button>
    </form>}
  </>;
}

export function Feedback({ role, id }) {
  const { me } = useApp(), location = useLocation();
  const [page, go] = useState(0), [data, set] = useState(), [error, fail] = useState(""), [version, tick] = useState(0);
  const path = "feedback/" + role + "/" + id;
  useEffect(() => {
    let active = true;
    set(undefined);
    fail("");
    api(path + "?page=" + page).then(x => active && set(x)).catch(e => active && fail(e.message));
    return () => { active = false; };
  }, [path, page, version]);
  return <section className="card" style={{marginBlock:24,padding:24,overflowWrap:"anywhere"}}>
    <h2>Patient reviews</h2>
    {error && <p role="alert">{error}</p>}
    {data && <>
      <p><strong>{data.count ? "★ " + data.average.toFixed(1) + " / 5 · " + data.count + (data.count === 1 ? " review" : " reviews") : "No published reviews yet."}</strong></p>
      {data.rows.map(x => <article key={x._id}>
        <strong aria-label={x.rating + " out of 5"}>{"★".repeat(x.rating)}{"☆".repeat(5-x.rating)}</strong>
        <small> · {new Date(x.updatedAt).toLocaleDateString()}</small>
        <p style={{whiteSpace:"pre-wrap"}}>{x.comment}</p>
      </article>)}
      {page > 0 && <button onClick={() => go(page-1)}>Previous</button>}
      {(page+1)*10 < data.count && <button onClick={() => go(page+1)}>Next</button>}
    </>}
    {!me ? <Link to={"/login?next=" + encodeURIComponent("/details/" + role + "/" + id + location.search)}>Sign in to write a review</Link>
      : me.role === "patient" && me.user.reviewPassed && me.user.approvalStatus === "Approved"
        ? <Editor key={me.user._id} path={path} reload={() => { go(0); tick(v => v+1); }} />
        : <Link to="/dashboard">Complete patient verification to review</Link>}
  </section>;
}
