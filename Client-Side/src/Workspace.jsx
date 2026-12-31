import { useState, useEffect, useRef } from "react";
import { api, apiRoot, useApp, names } from "./shared";
import { Link } from "react-router-dom";
import "./workspace.css";

const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
const date = (t) =>
  new Date(t).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function useRequest(path, period = 0) {
  const [state, set] = useState({}),
    [version, bump] = useState(0);
  useEffect(() => {
    if (!path) return;
    let active = true,
      timer;
    async function load() {
      try {
        const data = await api(path);
        if (active) set({ path, data });
      } catch (e) {
        if (active) set({ path, error: e.message });
      }
      if (active && period) timer = setTimeout(load, period);
    }
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, version, period]);
  return [
    state.path === path ? state.data : null,
    () => bump((n) => n + 1),
    state.path === path && state.error,
  ];
}
function useAction(refresh) {
  const [busy, lock] = useState(false),
    { show } = useApp();
  return [
    busy,
    async (fn) => {
      if (busy) return;
      lock(true);
      try {
        await fn();
      } catch (e) {
        show(e.message);
      } finally {
        lock(false);
        refresh?.();
      }
    },
  ];
}
export function Avatar({ edit = false }) {
  const {
    me: { role, user },
    refresh,
    show,
  } = useApp();
  const [busy, run] = useAction();
  const pic = user.avatar ? (
    <img
      className="hc-avatar"
      src={apiRoot + "avatar?v=" + user.avatar}
      alt="My profile"
    />
  ) : (
    <span className="hc-avatar">
      {(user[names[role]] || role).slice(0, 1).toUpperCase()}
    </span>
  );
  if (!edit)
    return (
      <Link
        className="hc-head"
        aria-label="Edit profile photo"
        to="/dashboard/profile"
      >
        {pic}
      </Link>
    );
  return (
    <div className="card pad hc-block">
      <h3>Dashboard photo</h3>
      <p>Private to this account. Your public listing stays separate.</p>
      <form
        className="hc-row"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            body = new FormData(form);
          run(async () => {
            await api("avatar", body);
            form.reset();
            await refresh();
            show("Photo updated.");
          });
        }}
      >
        {pic}
        <label>
          JPG, PNG or WebP · 4 MB max
          <input
            type="file"
            required
            accept="image/jpeg,image/png,image/webp"
            name="file"
          />
        </label>
        <button disabled={busy}>Save photo</button>
        {user.avatar && (
          <button
            type="button"
            className="outline"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api("avatar", undefined, "DELETE");
                await refresh();
              })
            }
          >
            Remove photo
          </button>
        )}
      </form>
    </div>
  );
}

export function Chat({ accounts }) {
  const { me } = useApp(),
    admin = me.role === "admin";
  const [room, select] = useState(""),
    [inbox, , err] = useRequest(admin ? "inbox" : null, 8000);
  const rooms = Object.entries(accounts)
    .filter(([role]) => ["doctor", "hospital", "ngo", "lab"].includes(role))
    .flatMap(([role, list]) =>
      list
        .filter((u) => u.reviewPassed && !u.disabled)
        .map((u) => ({
          key: role + "-" + u._id,
          label:
            u[names[role]] +
            " · " +
            role +
            " · " +
            (u.city || u.email) +
            " · " +
            u._id.slice(-6),
        })),
    );
  const recent = new Map(inbox?.map((v, i) => [v._id, { ...v, i }]));
  rooms.sort(
    (a, b) =>
      (recent.get(a.key)?.i ?? Infinity) - (recent.get(b.key)?.i ?? Infinity),
  );
  return (
    <div className="card pad hc-block">
      {admin && (
        <label>
          Select a provider · recent conversations first
          <select value={room} onChange={(e) => select(e.target.value)}>
            <option value="">Choose a conversation</option>
            {rooms.map((x) => (
              <option key={x.key} value={x.key}>
                {recent.get(x.key)?.unread
                  ? recent.get(x.key).unread+" unread · "
                  : ""}
                {x.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {err && <p role="alert">{err}</p>}
      {(!admin || room) && <Thread key={room} admin={admin} room={room} />}
    </div>
  );
}
function Thread({ admin, room }) {
  const path = "support?room=" + encodeURIComponent(room);
  const [before, page] = useState(""),
    [rows, reload, error] = useRequest(
      path + "&before=" + before,
      before ? 0 : 5000,
    );
  const [busy, run] = useAction(reload),
    box = useRef();
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [rows?.at(-1)?._id]);
  useEffect(()=>{
    if(!rows?.length||!box.current)return;
    const observer=new IntersectionObserver(entries=>{
      const ids=entries.filter(e=>e.isIntersecting&&!document.hidden).map(e=>e.target.dataset.unread);
      if(ids.length)api("support/read?room="+encodeURIComponent(room),{ids},"PUT")
        .then(()=>{window.dispatchEvent(new Event("hc-alerts"));reload()}).catch(()=>{});
    });
    box.current.querySelectorAll("[data-unread]").forEach(el=>observer.observe(el));
    return ()=>observer.disconnect();
  },[rows,room]);
  return (
    <>
      <p>
        Messages refresh every 5 seconds. Messages are shared with the admin
        team. Leave out patient records and payment details.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="hc-row">
        {rows?.length === 50 && (
          <button className="outline" onClick={() => page(rows[0]._id)}>
            Earlier messages
          </button>
        )}
        {before && <button onClick={() => page("")}>Latest</button>}
      </div>
      <div className="hc-log" ref={box} role="log">
        {rows?.length === 0 && <p>No messages here yet.</p>}
        {rows?.map((m) => (
          <article key={m._id} data-unread={m.admin!==admin&&!m.readAt?m._id:undefined} className={m.admin === admin ? "hc-out" : ""}>
            <small>
              {m.admin ? "Admin" : "Provider"} ·{" "}
              {new Date(m.createdAt).toLocaleString()}
            </small>
            <div>{m.text}</div>
          </article>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget,
            text = form.elements.message.value;
          run(async () => {
            await api(path, { text });
            form.reset();
            page("");
          });
        }}
      >
        <label>
          Message
          <textarea
            name="message"
            required
            disabled={busy}
            maxLength={1500}
            rows={3}
          />
        </label>
        <button disabled={busy}>Send message</button>
      </form>
    </>
  );
}
export function Billing() {
  const { me, show } = useApp(),
    patient = me.role === "patient";
  const [data, reload, error] = useRequest("billing");
  const [busy, run] = useAction(reload);
  const [month, set] = useState("");
  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);
  if (!data) return <p>{error || "Loading bills…"}</p>;
  const rows = data.bills.filter((v) => v.appointmentDate.startsWith(month));
  const sum = (arr) => arr.reduce((s, x) => s + (x.fee || 0), 0);
  const paid = sum(rows.filter((v) => v.paidAt));
  return (
    <div className="hc-block">
      <div className="hc-row">
        <label>
          Visit month
          <input
            type="month"
            value={month}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button className="outline" onClick={() => set("")}>
          All months
        </button>
        <button onClick={reload}>Refresh bills</button>
      </div>
      <div className="hc-stats">
        {[
          ["Billed", sum(rows)],
          [patient ? "Paid" : "Collected", paid],
          ["Outstanding", sum(rows) - paid],
        ].map(([label, n]) => (
          <div className="card pad" key={label}>
            <small>{label}</small>
            <h3>{money(n)}</h3>
          </div>
        ))}
      </div>
      <p>
        Completed visits only. Unpriced tests are excluded from totals.{" "}
        {me.role === "hospital" &&
          "Totals include affiliated consultations, before any revenue split."}
      </p>
      {!data.ready && (
        <p className="info">
          Online payments are not configured. Pay at the facility.
        </p>
      )}
      {data.test && (
        <p className="info">Test checkout only · No real payments</p>
      )}
      {!rows.length && <p>No completed visits in this period.</p>}
      {rows.map((v) => {
        const path = "billing/" + v._id + "/";
        const online = (start) =>
          run(async () => {
            const result = await api(path + "online", { start });
            if (result.url) window.location.assign(result.url);
            else show(result.message);
          });
        return (
          <article key={v._id} className="card pad hc-block">
            <div className="split">
              <strong>
                {v.doctorId?.name || v.labId?.labName || "Visit"}{" "}
                {v.hospitalId?.hospitalName}
              </strong>
              <strong>{v.fee == null ? "Awaiting fee" : money(v.fee)}</strong>
            </div>
            <small>
              {v.appointmentDate} · {v.appointmentTime} · Ref {v._id.slice(-8)}{" "}
              ·{" "}
              {v.paymentMode === "online"
                ? "Online preferred"
                : "Facility preferred"}
            </small>
            <p>
              {v.paidAt
                ? "Paid · " + v.paidVia + " · recorded " + date(v.paidAt)
                : v.pending
                  ? "Checkout open · Verify after payment"
                  : v.fee === 0
                    ? "No charge"
                    : v.fee == null
                      ? "Waiting for price"
                      : "Payment due"}
            </p>
            {v.fee == null && v.labId && ["lab", "admin"].includes(me.role) && (
              <form
                className="hc-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fee = Number(e.currentTarget.elements.fee.value);
                  if (confirm("Set the final bill to " + money(fee) + "?"))
                    run(() => api(path + "quote", { fee }, "PUT"));
                }}
              >
                <label>
                  Lab fee (₹)
                  <input
                    name="fee"
                    type="number"
                    min="1"
                    max="100000"
                    required
                  />
                </label>
                <button disabled={busy}>Set fee</button>
              </form>
            )}
            {!v.paidAt && v.fee > 0 && (
              <div className="hc-row">
                {patient && data.ready && (
                  <button disabled={busy} onClick={() => online(true)}>
                    {v.pending ? "Resume checkout" : "Pay online"}
                  </button>
                )}
                {v.pending && (
                  <button disabled={busy} onClick={() => online(false)}>
                    Verify payment
                  </button>
                )}
                {!patient && !v.pending && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Confirm you received " +
                            money(v.fee) +
                            " at the facility?",
                        )
                      )
                        run(() => api(path + "cash", {}, "PUT"));
                    }}
                  >
                    Record facility payment
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
export function Membership() {
  const { me, show } = useApp(),
    admin = me.role === "admin";
  const [data, reload, error] = useRequest("membership"),
    [busy, run] = useAction(reload);
  if (!data) return <p>{error || "Loading plan…"}</p>;
  const { plan, member, members } = data;
  const active = new Date(member?.until) > new Date();
  return (
    <div className="hc-block">
      <article className="card pad">
        <h3>
          Advanced reports ·{" "}
          {plan.enabled ? "Subscription enabled" : "Free access"}
        </h3>
        <p>
          Monthly breakdowns and CSV exports. Basic billing, care and messages
          stay available.
        </p>
        {admin ? (
          <form
            className="hc-row"
            key={JSON.stringify(plan)}
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget.elements;
              const enabled = form.mode.value === "on",
                price = Number(form.price.value);
              if (
                enabled &&
                !plan.enabled &&
                !confirm(
                  "Restrict advanced reports for providers without a subscription?",
                )
              )
                return;
              run(async () => {
                await api("membership", { enabled, price }, "PUT");
                show("Plan saved.");
              });
            }}
          >
            <label>
              Subscription
              <select name="mode" defaultValue={plan.enabled ? "on" : "off"}>
                <option value="off">Disabled · all features open</option>
                <option value="on">Enabled</option>
              </select>
            </label>
            <label>
              Price for 30 days (₹)
              <input
                required
                name="price"
                type="number"
                min="0"
                max="100000"
                defaultValue={plan.price}
              />
            </label>
            <button disabled={busy}>Save plan</button>
          </form>
        ) : (
          <>
            {active && (
              <p>Active until {new Date(member.until).toLocaleString()}</p>
            )}
            {plan.enabled &&
              !active &&
              (member?.decision === "Pending" ? (
                <p>Pending approval · {money(member.price)}</p>
              ) : (
                <>
                  <p>
                    {member?.decision === "Declined" &&
                      "Previous request declined. "}
                    30 days · {money(plan.price)}. Confirm any payment
                    separately with the admin team in chat. No automatic
                    renewal.
                  </p>
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(() => api("membership", { price: plan.price }))
                    }
                  >
                    Request subscription
                  </button>
                </>
              ))}
            {(!plan.enabled || active) && (
              <Link className="btn" to="/dashboard/monthly">
                Open reports
              </Link>
            )}
          </>
        )}
      </article>
      {admin && (
        <>
          <h3>Provider requests</h3>
          <p>
            Check payment separately before activation. Requests keep their
            original price.
          </p>
          {!members.length && <p>No requests yet.</p>}
          {members.map((m) => {
            const current =
              m.decision === "Active" && new Date(m.until) > new Date();
            const decide = (decision) =>
              run(() =>
                api(
                  "membership/" + m._id,
                  { decision, requested: m.requested },
                  "PUT",
                ),
              );
            return (
              <article className="card pad" key={m._id}>
                <strong>
                  {m.title} · {m._id.split("-")[0]} · {m._id.slice(-6)}
                </strong>
                <p>
                  {money(m.price)} · {date(m.requested)} ·{" "}
                  {current
                    ? "Active until " + date(m.until)
                    : m.decision === "Active"
                      ? "Expired"
                      : m.decision}
                </p>
                <div className="hc-row">
                  {m.decision === "Pending" && (
                    <>
                      <button
                        disabled={busy || !plan.enabled}
                        onClick={() => decide("Active")}
                      >
                        Activate 30 days
                      </button>
                      <button
                        disabled={busy}
                        className="outline"
                        onClick={() => decide("Declined")}
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {current && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        confirm("Revoke this subscription?") &&
                        decide("Revoked")
                      }
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </>
      )}
    </div>
  );
}
export function Monthly() {
  const { me } = useApp(),
    ngo = me.role === "ngo";
  const [rows, reload, error] = useRequest("monthly", 30000);
  if (!rows)
    return (
      <div className="card pad">
        <p>{error || "Opening reports…"}</p>
        {error && (
          <div className="hc-row">
            <Link to="/dashboard/membership">Subscription</Link>
            <button onClick={reload}>Retry</button>
          </div>
        )}
      </div>
    );
  function download() {
    const cols = ngo
      ? ["count", "closed"]
      : ["count", "billed", "received", "online"];
    const csv = [
      ["month", ...cols],
      ...rows.map((x) => [
        /^\d{4}-\d{2}$/.test(x._id) ? x._id : "Unknown",
        ...cols.map((k) => Number(x[k])),
      ]),
    ]
      .map((r) => r.join(","))
      .join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    link.download = "HospiCare-monthly.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <div className="hc-block">
      <p>
        {ngo
          ? "Community requests by month"
          : "Completed visits by service month · amounts in INR"}
      </p>
      <button disabled={!rows.length} onClick={download}>
        Export CSV
      </button>
      {!rows.length && <p>No activity yet.</p>}
      {rows.map((x) => (
        <article key={x._id} className="card pad">
          <h3>
            {x._id} · {x.count} {ngo ? "requests" : "visits"}
          </h3>
          {ngo ? (
            <p>Closed · {x.closed}</p>
          ) : (
            <p>
              Billed {money(x.billed)} · Collected {money(x.received)} · Online{" "}
              {money(x.online)} · Outstanding {money(x.billed - x.received)}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
