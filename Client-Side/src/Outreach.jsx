import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Building2, BookOpen, ArrowRight } from "lucide-react";
import { api, apiRoot, useApp } from "./shared";
import "./outreach.css";

export function useCommunityList(path) {
  const [rows, set] = useState(),
    [error, fail] = useState(""),
    [revision, bump] = useState(0);
  useEffect(() => {
    let alive = true;
    const reload = () => bump((n) => n + 1);
    api(path)
      .then((x) => {
        if (alive) {
          set(x);
          fail("");
        }
      })
      .catch((e) => {
        if (alive) fail(e.message);
      });
    window.addEventListener("focus", reload);
    window.addEventListener("hc-community-refresh", reload);
    return () => {
      alive = false;
      window.removeEventListener("focus", reload);
      window.removeEventListener("hc-community-refresh", reload);
    };
  }, [path, revision]);
  return { rows, reload: () => bump((n) => n + 1), error };
}
export function blogPhoto(post, org, owner = false) {
  if (post.cover) {
    const base = owner ? apiRoot : "/api/organisations/" + org + "/";
    return base + "posts/" + post._id + "/cover/" + post.cover;
  }
  return post.photo ? "/api/gallery/ngo/" + org + "/" + post.photo : "";
}
export function BlogCard({ post, org, owner = false }) {
  const src = blogPhoto(post, org, owner);
  const [open, toggle] = useState(false);
  const Icon = post.category === "Facility" ? Building2 : BookOpen;
  return (
    <article className="card oc-post">
      {src && (
        <img
          key={src}
          src={src}
          loading="lazy"
          alt=""
          onError={(e) => (e.currentTarget.hidden = true)}
        />
      )}
      <div className="oc-copy">
        <small>
          <Icon size={16} />
          {post.category} ·{" "}
          {new Date(post.updatedAt).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </small>
        <h3>{post.title}</h3>
        <p>
          {open || post.content.length <= 180
            ? post.content
            : post.content.slice(0, 180) + "…"}
        </p>
        {post.content.length > 180 && (
          <button
            className="plain"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {open ? "Show less" : "Read more"}
            <ArrowRight size={15} />
          </button>
        )}
      </div>
    </article>
  );
}
export function OrganisationDetails({ item }) {
  const { rows, error, reload } = useCommunityList(
    "organisations/" + item._id + "/posts",
  );
  const { me } = useApp(),
    user = me?.user,
    eligible =
      me?.role === "patient" &&
      user.reviewPassed &&
      user.approvalStatus === "Approved";
  const [busy, lock] = useState(false),
    [message, fail] = useState(""),
    [sent, done] = useState("");
  async function request(e) {
    e.preventDefault();
    if (!eligible || busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    lock(true);
    fail("");
    try {
      await api("community-visits", { ...data, ngoId: item._id });
      done(data.date);
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="oc">
      <section>
        <h2>Facilities &amp; Programs</h2>
        {error ? (
          <p role="alert">
            {error} <button onClick={reload}>Retry</button>
          </p>
        ) : !rows ? (
          <p>Loading posts…</p>
        ) : !rows.length ? (
          <p>No posts from {item.name} yet.</p>
        ) : (
          <div className="oc-cards">
            {rows.map((p) => (
              <BlogCard key={p._id} org={item._id} post={p} />
            ))}
          </div>
        )}
      </section>
      <section>
        <h2>Get Involved</h2>
        <div className="oc-book">
          <div>
            <CalendarDays size={30} />
            <h3>Book a Visit</h3>
            <p>
              Choose a day to visit {item.name}. Please wait for confirmation
              before travelling.
            </p>
            {eligible && (
              <Link to="/dashboard/outreach">Track my visits →</Link>
            )}
          </div>
          {sent ? (
            <div role="status">
              <h3>Visit requested</h3>
              <p>{sent} · Pending confirmation</p>
              <button className="outline" onClick={() => done("")}>
                Request another date
              </button>
            </div>
          ) : (
            <form key={user?._id || "guest"} onSubmit={request}>
              <label>
                Your name
                <input
                  disabled={!eligible}
                  name="name"
                  autoComplete="name"
                  defaultValue={user?.fullName || ""}
                  maxLength={100}
                  required
                  placeholder="Your full name"
                />
              </label>
              <label>
                Phone / Email
                <input
                  disabled={!eligible}
                  name="contact"
                  defaultValue={user?.phone || user?.email || ""}
                  maxLength={160}
                  required
                  placeholder="Phone number or email"
                />
              </label>
              <label>
                Visit date
                <input
                  disabled={!eligible}
                  name="date"
                  placeholder="DD-MM-YYYY"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  pattern="[0-9]{2}-[0-9]{2}-[0-9]{4}"
                  title="DD-MM-YYYY"
                  onChange={(e) => {
                    const d = e.target.value.replace(/\D/g, "").slice(0, 8);
                    e.target.value = [d.slice(0, 2), d.slice(2, 4), d.slice(4)]
                      .filter(Boolean)
                      .join("-");
                  }}
                />
              </label>
              {eligible ? (
                <button disabled={busy}>
                  {busy ? "Sending…" : "Book Visit"}
                </button>
              ) : (
                <Link
                  className="btn"
                  to={
                    me
                      ? "/dashboard"
                      : "/login?next=" +
                        encodeURIComponent("/details/ngo/" + item._id)
                  }
                >
                  Book Visit
                </Link>
              )}
              <small>
                {!eligible
                  ? me
                    ? "Complete verification to request a visit."
                    : "Sign in as a patient before filling out the form."
                  : "Your name and contact will be shared with this organisation."}
              </small>
              {message && <p role="alert">{message}</p>}
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
export function VisitRequests() {
  const { me, show } = useApp(),
    ngo = me.role === "ngo";
  const { rows, error, reload } = useCommunityList("community-visits");
  const [busy, lock] = useState(false),
    [filter, select] = useState("All");
  async function change(row, status) {
    if (
      busy ||
      !window.confirm(
        status === "Cancelled"
          ? "Cancel this visit?"
          : status === "Confirmed"
            ? "Confirm this visit?"
            : "Decline this request?",
      )
    )
      return;
    lock(true);
    try {
      await api("community-visits/" + row._id, { status }, "PUT");
      show("Visit " + status.toLowerCase());
    } catch (e) {
      show(e.message);
    } finally {
      reload();
      lock(false);
    }
  }
  const list = rows?.filter((x) => filter === "All" || x.status === filter);
  return (
    <div className="oc oc-inbox">
      <label>
        Visit status
        <select value={filter} onChange={(e) => select(e.target.value)}>
          {["All", "Pending", "Confirmed", "Declined", "Cancelled"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {error ? (
        <p role="alert">
          {error} <button onClick={reload}>Retry</button>
        </p>
      ) : !rows ? (
        <p>Loading visits…</p>
      ) : !list.length ? (
        <p>No matching visits.</p>
      ) : (
        list.map((x) => (
          <article className="card pad" key={x._id}>
            <div className="split">
              <h3>
                {ngo ? x.name : x.ngoId?.name || "Organisation unavailable"}
              </h3>
              <strong>{x.status}</strong>
            </div>
            <p>
              <CalendarDays size={16} /> {x.date.split("-").reverse().join("-")}{" "}
              · {x.contact}
            </p>
            {ngo && x.status === "Pending" && (
              <div className="oc-buttons">
                <button disabled={busy} onClick={() => change(x, "Confirmed")}>
                  Confirm visit
                </button>
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => change(x, "Declined")}
                >
                  Decline
                </button>
              </div>
            )}
            {!ngo && ["Pending", "Confirmed"].includes(x.status) && (
              <button
                className="outline"
                disabled={busy}
                onClick={() => change(x, "Cancelled")}
              >
                Cancel visit
              </button>
            )}
          </article>
        ))
      )}
    </div>
  );
}
