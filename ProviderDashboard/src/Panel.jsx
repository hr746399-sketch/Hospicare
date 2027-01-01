import {BlogManager} from "./BlogManager";
import {VisitRequests} from "../../Client-Side/src/Outreach";
import {Sidebar,NotificationSummary,notifyChange} from "../../Client-Side/src/Navigation";
import { ngoTypes, ngoTypeLabel } from "../../ngo-types";
import { useVisitInbox, InboxNotice, Consultations, VisitChatLink, PrescriptionCard } from "../../Client-Side/src/Consultation";
import { Avatar, Billing, Chat, Membership, Monthly } from "../../Client-Side/src/Workspace";
import { GalleryManager } from "../../Client-Side/src/Gallery";
import Analytics from "../../Client-Side/src/Analytics";
import { Care } from "../../Client-Side/src/Care";
import { calendar } from "../../Client-Side/src/calendar";
import { useState, useEffect, useCallback } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { CalendarDays, RefreshCw, Download, LogOut } from "lucide-react";
import {
  apiRoot, api,
  Field,
  Form,
  Empty,
  Title,
  useApp,
  labels,
  names,
  Status,
  nice,
} from "../../Client-Side/src/shared";
const tabs = {
  analytics: "Analytics",
  audit: "Review history",
  store:"Meds Store",
  feedback: "Patient reviews",
  overview: "Overview",
  visits: "Appointments",
  chat: "Patient Chat",
  records: "Medical records",
  doctor: "Doctors",
  hospital: "Hospitals",
  patient: "Patients",
  lab: "Labs",
  ngo: "NGOs",
  community: "Community requests",
  posts:"Manage blogs", outreach:"Visit requests",
  notices: "Notifications",
  gallery: "Photo gallery",
  billing: "Revenue",
  support: "Admin chat",
  membership: "Subscription",
  monthly: "Advanced reports",
  profile: "Profile & settings",
};
const plural = {
  patient: ["visits", "records", "community"],
  doctor: ["chat", "visits", "patient", "records"],
  lab: ["visits", "records"],
  hospital: ["visits", "doctor"],
  ngo: ["community","posts","outreach"],
  admin: [
    "audit",
    "feedback","store",
    "visits",
    "hospital",
    "doctor",
    "lab",
    "patient",
    "ngo",
    "community",
  ],
};
const statusOf = (p) =>
  p.disabled
    ? "Blocked"
    : p.verificationStatus || p.approvalStatus || "Approved";
function download(rows) {
  const csv = rows
    .map((row) =>
      row
        .map(
          (val) =>
            '"' +
            String(val ?? "")
              .replace(/^[=+@\-\s]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv" }));
  a.download = "HospiCare.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function Panel() {
  const { Audit, Moderation, StoreAdmin } = useApp();
  const {
    me: { role: r, user: u },
    data,
    refresh,
    nav,
    show,
    logout,
  } = useApp();
  const [result, set] = useState(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const tab = useParams()["*"] || (r === "ngo" ? "community" : "overview");
  const inbox=useVisitInbox(r==="doctor",tab);
  const load = useCallback(async () => {
    try {
      if (
        ["doctor", "lab", "hospital"].includes(r) &&
        statusOf(u) !== "Approved"
      ) {
        set({
          accounts:
            r === "hospital"
              ? { doctor: [] }
              : r === "doctor"
                ? { patient: [] }
                : {},
        });
        fail("");
        return;
      }
      const [v, a, m] = await Promise.all([
        r === "ngo" ? { visits: [] } : api("visits"),
        ["admin", "hospital"].includes(r) ? api("accounts") : {},
        ["admin", "patient", "ngo"].includes(r) ? api("messages") : [],
      ]);
      if (r === "doctor")
        a.patient = Array.from(
          new Map(
            v.visits
              .filter((x) => x.patientId)
              .map((x) => [x.patientId._id, x.patientId]),
          ).values(),
        );
      set({ ...v, accounts: a, messages: m });
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }, [r, statusOf(u)]);
  useEffect(() => {
    load();
    const handle = () => {
      load();
      refresh();
    };
    window.addEventListener("focus", handle);
    return () => window.removeEventListener("focus", handle);
  }, [load,tab]);
  useEffect(()=>{if(tab==="notices") refresh().catch(e=>show(e.message));},[tab]);
  async function save(route, b, method = "POST") {
    await api(route, b, method);
    await Promise.all([load(), refresh()]);
    show("Changes saved.");
  }
  async function act(...args) {
    if (busy) return;
    lock(true);
    try {
      await save(...args);
    } catch (e) {
      show(e.message);
    } finally {
      lock(false);
    }
  }
  const links = [
    ...(r === "ngo" ? [] : ["overview"]),
    ...(r==="ngo"?["gallery"]:[]),
    ...plural[r],
    ...(["admin", "doctor", "hospital", "lab"].includes(r)
      ? ["analytics"]
      : []),
    ...(r!=="ngo"?["billing"]:[]),
    "support","membership","monthly",
    ...(["hospital","lab","doctor"].includes(r) ? ["gallery"] : []),
    "notices",
    "profile",
  ];
  const {
    visits = [],
    accounts = {},
    messages = [],
    prescriptions = [],
    reports = [],
  } = result || {};
  const pending = visits.filter((x) => x.status === "Pending").length,
    done = visits.filter((x) => x.status === "Completed");
  const total = done.reduce((s, x) => s + (x.fee || 0), 0);
  const notices = visits
    .slice()
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 10);
  const stats = [
    ["visits", visits.length, "Appointments"],
    ["visits", pending, "Pending"],
    ["visits", done.length, "Completed"],
    ...Object.keys(accounts).map((k) => [k, accounts[k].length, tabs[k]]),
  ];
  return (
    <div className="wrap page panel">
      <Sidebar tabs={tabs} tab={tab} links={links} inbox={inbox}/>
      <section>
        <div className="split">
          <h2>{tab==="support" && r==="admin"?"Provider chat":tabs[tab]}</h2>
          <button
            className="plain"
            onClick={() => {
              load();
              notifyChange(); inbox.refresh();
              window.dispatchEvent(new Event("hc-community-refresh"));
              refresh();
            }}
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>
        {statusOf(u) !== "Approved" && (
          <p className="info">Directory listing · {statusOf(u)}</p>
        )}
        {r === "doctor" && !u.availableSlots?.length && (
          <p className="info">
            <Link to="/dashboard/profile">Set your weekly hours</Link> to enable
            bookings.
          </p>
        )}
        {r==="ngo" && ["community","overview"].includes(tab) && (
          <div className="ngo-tools">
            <div><strong>{ngoTypeLabel(u.ngoType)}</strong><br/><small>Manage your listing photo and gallery.</small></div>
            <Link className="btn" to="/dashboard/posts">Manage blogs</Link>
            <Link to="/dashboard/outreach">Visit requests</Link>
            <Link className="btn" to="/dashboard/gallery">Publish photos</Link>
            <Link to="/dashboard/profile">Edit organisation type</Link>
          </div>
        )}
        {tab==="notices"&&<NotificationSummary tabs={tabs}/>}
        {tab!=="chat" && links.includes("chat") && <InboxNotice inbox={inbox} doctor={r==="doctor"} overview={tab==="overview"}/>}
        {r==="ngo"&&tab==="posts"?<BlogManager/>:r==="ngo"&&tab==="outreach"?<VisitRequests/>:tab==="gallery" && links.includes(tab) ? <>
          {r==="ngo" && <ListingPhoto save={save}/>}
          <GalleryManager/>
        </> : tab==="chat" && links.includes(tab) ? <Consultations inbox={inbox}/> : error ? (
          <p role="alert">{error}</p>
        ) : !result ? (
          "Loading…"
        ) : (
          <>
            {tab === "analytics" && links.includes("analytics") && (
              <Analytics visits={visits} />
            )}
            {tab === "audit" && r === "admin" && <Audit />}
            {tab==="store"&&r==="admin"&&<StoreAdmin/>}
            {tab === "feedback" && r === "admin" && <Moderation />}
            {tab === "overview" && r !== "ngo" && (
              <>
                <div className="grid stats">
                  {stats.map(([to, n, l]) => (
                    <Link className="card pad" key={l} to={"/dashboard/" + to}>
                      <small>{l}</small>
                      <h2>{n}</h2>
                    </Link>
                  ))}
                </div>
                {["hospital", "admin", "doctor"].includes(r) && (
                  <div className="info">
                    Completed consultation fees · ₹
                    {total.toLocaleString("en-IN")} · <Link to="/dashboard/billing">View collections</Link>
                    <p>
                      {Object.entries(
                        done.reduce((a, v) => {
                          const key = v.appointmentDate.slice(0, 7);
                          a[key] = (a[key] || 0) + (v.fee || 0);
                          return a;
                        }, {}),
                      ).map(([month, n]) => (
                        <small key={month}>
                          {month} · ₹{n}　
                        </small>
                      ))}
                    </p>
                  </div>
                )}
                {r === "admin" && (
                  <>
                    <Title>Awaiting review</Title>
                    <div className="filters">
                      {["doctor", "hospital", "lab", "ngo", "patient"].map(
                        (k) => (
                          <Link
                            className="outline btn"
                            key={k}
                            to={"/dashboard/" + k}
                          >
                            {k==="support" && r==="admin"?"Provider chat":tabs[k]} ·{" "}
                            {
                              accounts[k].filter(
                                (x) => statusOf(x) === "Pending",
                              ).length
                            }
                          </Link>
                        ),
                      )}
                    </div>
                  </>
                )}
                <Title to="/dashboard/visits">Upcoming requests & visits</Title>
                <Visits
                  items={visits
                    .filter(
                      (x) =>
                        ["Pending", "Approved"].includes(x.status) &&
                        Date.parse(
                          x.appointmentDate +
                            "T" +
                            x.appointmentTime +
                            ":00+05:30",
                        ) >= Date.now(),
                    )
                    .reverse()
                    .slice(0, 4)}
                  summary
                />
              </>
            )}
            {tab === "visits" && (
              <Visits items={visits} act={act} save={save} />
            )}
            {Object.hasOwn(accounts, tab) && (
              <Accounts key={tab} role={tab} items={accounts[tab]} act={act} />
            )}

            {tab === "records" && (
              <>
                <button className="outline noprint" onClick={() => print()}>
                  Print records / Save PDF
                </button>
                {!reports.length && !prescriptions.length && (
                  <Empty>No records available.</Empty>
                )}
                {prescriptions.map(x=><PrescriptionCard key={x._id} rx={x} visit={visits.find(v=>v._id===x.appointmentId)}/>)}
                {reports.map((x) => (
                  <article key={x._id} className="card pad">
                    <small>
                      {x.labId?.labName} ·{" "}
                      {new Date(x.createdAt).toLocaleDateString()}
                    </small>
                    <h3>
                      {x.reportName} ·{" "}
                      {
                        visits.find((v) => v.patientId?._id === x.patientId)
                          ?.patientId?.fullName
                      }
                    </h3>
                    <p>{x.remarks}</p>
                    <a href={apiRoot + "reports/" + x._id}>Download report</a>
                  </article>
                ))}
              </>
            )}

            {tab === "profile" && <><Avatar edit/><Profile save={save} /></>}
            {tab === "billing" && links.includes(tab) && <Billing/>}
            {tab === "support" && <Chat accounts={accounts}/>}
            {tab === "membership" && <Membership/>}
            {tab === "monthly" && <Monthly/>}
            {tab === "notices" && (
              <>
                <Title>Visit updates</Title>
                {!notices.length && <Empty>No visit updates.</Empty>}
                {notices.map((v) => (
                  <article className="card pad" key={v._id}>
                    <div className="split">
                      <Link to="/dashboard/visits">
                        {v.doctorId?.name || v.labId?.labName} ·{" "}
                        {v.appointmentDate} · {v.appointmentTime}
                      </Link>
                      <Status value={v.status} />
                    </div>
                    <small>
                      Updated {new Date(v.updatedAt).toLocaleString()}
                    </small>
                  </article>
                ))}
                <div id="announcements"><Title>Announcements</Title></div>
                {r === "admin" && (
                  <Form
                    button="Publish to everyone"
                    submit={(b) => save("notices", b)}
                    reset
                  >
                    <Field
                      name="text"
                      type="area"
                      label="Public announcement"
                      maxLength={400}
                    />
                  </Form>
                )}
                {!data.notices.length && <Empty>No announcements.</Empty>}
                {data.notices.map((n) => (
                  <article className="card pad" key={n._id}>
                    {n.text}
                    {r === "admin" && (
                      <p>
                        <button
                          className="outline"
                          onClick={() =>
                            act("notices/" + n._id, undefined, "DELETE")
                          }
                        >
                          Remove
                        </button>
                      </p>
                    )}
                  </article>
                ))}
              </>
            )}
            {(tab === "community" || (r === "ngo" && tab === "overview")) && (
              <>
                {!messages.length && <Empty>No community requests.</Empty>}
                {messages.map((m) => (
                  <article key={m._id} className="card pad">
                    <h3>{m.ngoId?.name}</h3>
                    {m.patientId?.fullName} · {m.patientId?.email}
                    <p>{m.message}</p>
                    {m.closed ? (
                      "Closed"
                    ) : ["admin", "ngo"].includes(r) ? (
                      <button
                        onClick={() => act("messages/" + m._id, {}, "PUT")}
                      >
                        Mark resolved
                      </button>
                    ) : (
                      "Open"
                    )}
                  </article>
                ))}
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
function Accounts({ role, items, act }) {
  const { Review } = useApp();
  const { me, data } = useApp(),
    [q, set] = useState(""),
    [filter, choose] = useState("");
  const list = items.filter(
    (x) =>
      (!filter || filter === statusOf(x)) &&
      [x[names[role]], x.city, x.email, x.phone, x.speciality, role==="ngo"?ngoTypeLabel(x.ngoType):""]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const block = ["patient", "lab"].includes(role) ? "Blocked" : "Rejected";
  return (
    <>
      <div className="filters">
        <input
          placeholder="Search records"
          aria-label="Search records"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <select
          aria-label="Account status"
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All statuses</option>
          <option>Pending</option>
          <option>Approved</option>
          <option>{block}</option>
        </select>
        <button
          className="outline"
          onClick={() =>
            download([
              ["Name", "Email", "Phone", "Status"],
              ...list.map((x) => [
                x[names[role]],
                x.email,
                x.phone || x.phoneNumber,
                statusOf(x),
              ]),
            ])
          }
        >
          Export CSV
        </button>
        <button className="outline" onClick={() => print()}>
          Print / PDF
        </button>
      </div>
      {!list.length && <Empty>No matching records.</Empty>}
      {list.map((x) => (
        <article className="card pad" key={x._id}>
          <div className="split">
            <h3>{x[names[role]]}</h3>
            <Status value={statusOf(x)} />
          </div>
          <p>
            {[x.email, x.phone || x.phoneNumber, x.speciality, x.city, role==="ngo"?ngoTypeLabel(x.ngoType):""]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <details>
            <summary>View details</summary>
            <p>
              {[
                x.address,
                x.qualification,
                x.about,
                x.contactPersonName,
                x.testsAvailable?.join(", "),
                data.hospital.find((h) => h._id === x.hospitalId)?.hospitalName,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {(x.registrationNumber || x.medicalRegistrationNumber) && (
              <p>
                Registration ·{" "}
                {x.registrationNumber || x.medicalRegistrationNumber}
              </p>
            )}
            <small>ID · {x._id}</small>
          </details>
          {me.role === "admin" && Review && (
            <Review
              key={x.submission || statusOf(x)}
              role={role}
              x={x}
              act={act}
            />
          )}
          {me.role === "hospital" && (
            <div className="filters">
              <strong>
                {x.hospitalConfirmed ? "Affiliated" : "Awaiting affiliation"}
              </strong>
              <button
                onClick={() => {
                  if (confirm("Confirm this change to hospital affiliation?"))
                    act(
                      "affiliation/" + x._id,
                      { confirm: !x.hospitalConfirmed },
                      "PUT",
                    );
                }}
              >
                {x.hospitalConfirmed
                  ? "Revoke affiliation"
                  : "Confirm affiliation"}
              </button>
            </div>
          )}
        </article>
      ))}
    </>
  );
}
function Visits({ items, act, save, summary }) {
  const {
      me: { role: r },
    } = useApp(),
    [filter, set] = useState(""),
    [q, search] = useState("");
  const list = items.filter(
    (x) =>
      (!filter || x.status === filter) &&
      [
        x.patientId?.fullName,
        x.doctorId?.name,
        x.labId?.labName,
        x.appointmentDate,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <>
      {!summary && (
        <div className="filters">
          <input
            aria-label="Search appointments"
            placeholder="Name or YYYY-MM-DD"
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Filter status"
            onChange={(e) => set(e.target.value)}
          >
            <option value="">All statuses</option>
            {["Pending", "Approved", "Completed", "Rejected", "Cancelled"].map(
              (v) => (
                <option key={v}>{v}</option>
              ),
            )}
          </select>
          <button
            className="outline"
            onClick={() =>
              download([
                ["Date", "Time", "Patient", "Doctor or lab", "Status", "Fee"],
                ...list.map((x) => [
                  x.appointmentDate,
                  x.appointmentTime,
                  x.patientId?.fullName,
                  x.doctorId?.name || x.labId?.labName,
                  x.status,
                  x.fee,
                ]),
              ])
            }
          >
            <Download size={16} /> CSV
          </button>
          <button className="outline" onClick={() => print()}>
            Print / PDF
          </button>
        </div>
      )}
      {!list.length && <Empty>No appointments to show.</Empty>}
      {list.map((v) => {
        const pending = v.status === "Pending",
          active = v.status === "Approved",
          patient = r === "patient",
          provider = v.doctorId || v.labId;
        const actions = patient
          ? pending || active
            ? ["Cancelled"]
            : []
          : pending
            ? ["Approved", "Rejected"]
            : active
              ? ["Completed"]
              : [];
        return (
          <article className="card pad" key={v._id}>
            <div className="split">
              <strong>
                {v.appointmentDate} · {v.appointmentTime} IST
              </strong>
              <Status value={v.status} />
            </div>
            <h3>
              {patient ? "" : v.patientId?.fullName + " · "}
              {v.doctorId?.name || v.labId?.labName}
            </h3>
            <p>
              {[
                v.hospitalId?.hospitalName,
                v.test,
                v.consultationType,
                v.fee != null ? "₹" + v.fee : null,
                v.paidAt ? "Paid · "+v.paidVia : v.paymentMode==="online" ? "Online preferred" : "Pay at facility",
                !patient && v.patientId?.phone,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {v.status==="Completed" && <p><Link className="textlink" to="/dashboard/billing">View revenue →</Link></p>}
            {r==="doctor" && <VisitChatLink visit={v} doctor/>}
            {v.symptoms && <p>{v.symptoms}</p>}
            {!summary && (
              <>
                {actions.length > 0 && (
                  <div className="filters">
                    {patient && active && /^\d{4}-/.test(v.appointmentDate) && (
                      <button className="outline" onClick={() => calendar(v)}>
                        <CalendarDays size={16} /> Add to calendar
                      </button>
                    )}
                    {patient && provider && (
                      <Link
                        to={
                          "/book/" +
                          (v.doctorId ? "doctor" : "lab") +
                          "/" +
                          provider._id +
                          "?replace=" +
                          v._id
                        }
                      >
                        Reschedule
                      </Link>
                    )}
                    {actions.map((status) => (
                      <button
                        key={status}
                        className={
                          ["Cancelled", "Rejected"].includes(status)
                            ? "outline"
                            : ""
                        }
                        onClick={() => {
                          if (confirm("Change appointment to " + status + "?"))
                            act("visits/" + v._id, { status }, "PUT");
                        }}
                      >
                        {
                          {
                            Approved: "Confirm",
                            Rejected: "Reject",
                            Cancelled: "Cancel visit",
                            Completed: "Mark complete",
                          }[status]
                        }
                      </button>
                    ))}
                  </div>
                )}
                {(active || v.status === "Completed") &&
                  ["doctor", "lab"].includes(r) && (
                    <Record visit={v} save={save} lab={r === "lab"} />
                  )}
              </>
            )}
          </article>
        );
      })}
    </>
  );
}
function Record({ visit, save, lab }) {
  const [n, set] = useState(1);
  return (
    <details>
      <summary>{lab ? "Upload report" : "Add prescription"}</summary>
      <Form
        reset
        button="Save to patient records"
        submit={async (b) => {
          if (lab) {
            const f = new FormData();
            for (const [k, v] of Object.entries({ ...b, id: visit._id }))
              f.append(k, v);
            await save("reports", f);
          } else {
            await save("prescriptions", {
              id: visit._id,
              notes: b.notes, tests: b.tests, diagnosis:b.diagnosis, followUp:b.followUp,
              medicines: Array.from({ length: n }, (_, i) => ({
                name: b["name" + i],
                dosage: b["dose" + i],
                strength:b["strength"+i],form:b["form"+i],
                frequency:b["frequency"+i],instructions:b["instructions"+i],
                duration: b["duration" + i],
              })),
            });
            set(1);
          }
        }}
      >
        {lab ? (
          <>
            <Field name="name" label="Report name" defaultValue={visit.test} />
            <Field
              name="file"
              type="file"
              label="Report PDF · max 4 MB"
              accept="application/pdf"
            />
          </>
        ) : (
          <>
            <strong>{visit.hospitalId?.hospitalName} · {visit.patientId?.fullName}</strong>
            <Field name="diagnosis" type="area" maxLength={500} optional/>
            {Array.from({ length: n }, (_, i) => (
              <fieldset className="rx-drug" key={i}>
                <legend>Medicine {i+1}</legend>
                <Field name={"name" + i} label="Medicine" maxLength={160}/>
                <Field name={"strength"+i} label="Strength" maxLength={80} optional/>
                <Field name={"form"+i} label="Dosage form" maxLength={60} optional/>
                <Field name={"dose" + i} label="Dose" maxLength={160}/>
                <Field name={"frequency"+i} label="Frequency" maxLength={100} optional/>
                <Field name={"duration" + i} label="Duration" maxLength={160}/>
                <Field name={"instructions"+i} label="Instructions" type="area" maxLength={320} optional/>
              </fieldset>
            ))}
            <button
              type="button"
              className="outline"
              disabled={n>=30} onClick={() => set(n + 1)}
            >
              Add medicine
            </button>
            {n > 1 && (
              <button
                type="button"
                className="plain"
                onClick={() => set(n - 1)}
              >
                Remove last
              </button>
            )}
          </>
        )}
        {!lab&&<Field name="tests" label="Tests / investigations" type="area" maxLength={700} optional/>}
        <Field name="notes" label={lab?"Notes":"Advice / notes"} type="area" maxLength={1000} optional />
        {!lab&&<Field name="followUp" label="Follow-up date or interval" maxLength={160} optional/>}
      </Form>
    </details>
  );
}
function ListingPhoto({save}) {
  const {me:{user},show}=useApp();
  const [busy,lock]=useState(false);
  const current=/^[a-f0-9]{48}\.webp$/.test(user.ngoImage);
  return <section className="card pad ngo-cover">
    <h3>Public listing photo</h3>
    <p>This photo appears on your Community card. Use your logo or a photo of the premises. Leave out children, residents and personal records.</p>
    {current && <img alt="Current listing" src={"/api/photo/ngo/"+user._id+"/"+user.ngoImage}/>}
    <Form reset button={current?"Replace listing photo":"Publish listing photo"} submit={async b=>{
      if(busy)throw Error("Please wait for the current upload.");
      lock(true);
      try{const body=new FormData();body.append("file",b.file);await save("photo",body);}
      finally{lock(false);}
    }}><Field name="file" label="JPG, PNG or WebP · up to 4 MB" type="file" accept="image/jpeg,image/png,image/webp"/></Form>
    <div className="hc-row">
      <a href={"/details/ngo/"+user._id} target="_blank" rel="noopener">View public listing ↗</a>
      {current&&<button className="outline" disabled={busy} onClick={async()=>{
        if(!confirm("Remove the public listing photo?"))return;
        lock(true);
        try{await save("photo",undefined,"DELETE");}catch(e){show(e.message);}finally{lock(false);}
      }}>Remove listing photo</button>}
    </div>
  </section>;
}
function Profile({ save }) {
  const {
      me: { role: r, user: u },
    } = useApp(),
    [revision, update] = useState(0);
  const days = "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(
    " ",
  );
  return (
    <>
      {r==="ngo" && <ListingPhoto save={save}/>}
      {["hospital", "lab", "doctor"].includes(r) && (
        <Form
          reset
          className="card pad"
          submit={async (b) => {
            const f = new FormData();
            f.append("file", b.file);
            await save("photo", f);
          }}
          button="Update listing photo"
        >
          <Field
            name="file"
            label="Public listing photo · JPG, PNG or WebP up to 4 MB"
            type="file"
            accept="image/jpeg,image/png,image/webp"
          />
        </Form>
      )}
      <Form
        key={revision}
        className="card pad"
        button="Save changes"
        submit={async (b) => {
          b.availableSlots = days
            .filter((d) => b[d])
            .map((day) => ({
              day,
              startTime: b[day + "Start"],
              endTime: b[day + "End"],
            }));
          await save("profile", b, "PUT");
          update(revision + 1);
        }}
      >
        <small>{u.email}</small>
        {r==="ngo" && <Field name="ngoType" label="Organisation type" options={Object.entries(ngoTypes)} defaultValue={u.ngoType||"general"} />}
        <Field
          name="name"
          defaultValue={u[names[r]]}
          readOnly={r !== "admin"}
        />
        <Field
          name="phone"
          type="tel"
          defaultValue={u.phone || u.phoneNumber}
        />
        {["patient", "hospital", "lab"].includes(r) && (
          <Field
            name="address"
            optional={r === "patient"}
            defaultValue={u.address}
          />
        )}
        {r === "patient" && (
          <>
            <Field
              name="age"
              type="number"
              min="0"
              max="130"
              optional
              defaultValue={u.age}
            />
            <Field name="gender" optional defaultValue={u.gender} />
          </>
        )}
        {r === "lab" && (
          <Field
            name="testsAvailable"
            label="Tests (comma separated)"
            defaultValue={u.testsAvailable.join(", ")}
          />
        )}
        {r === "hospital" && (
          <>
            <Field name="services" optional defaultValue={u.services} />
            <Field
              type="number"
              step="any"
              min="-90"
              max="90"
              name="latitude"
              defaultValue={u.latitude}
            />
            <Field
              type="number"
              step="any"
              min="-180"
              max="180"
              name="longitude"
              defaultValue={u.longitude}
            />
          </>
        )}
        {r === "doctor" && (
          <>
            <Field name="about" type="area" optional defaultValue={u.about} />
            <Field
              name="consultationFee"
              type="number"
              min="0"
              defaultValue={u.consultationFee}
            />
            <h3>Weekly hours · IST</h3>
            <small>Select working days. Use half-hour increments.</small>
            {days.map((d) => {
              const slot = u.availableSlots.find((s) => s.day === d);
              return (
                <div className="hours" key={d}>
                  <label>
                    <input type="checkbox" name={d} defaultChecked={!!slot} />{" "}
                    {d}
                  </label>
                  <input
                    type="time"
                    step="1800"
                    name={d + "Start"}
                    aria-label={d + " start"}
                    defaultValue={slot?.startTime || "09:00"}
                  />
                  <input
                    type="time"
                    step="1800"
                    name={d + "End"}
                    aria-label={d + " end"}
                    defaultValue={slot?.endTime || "17:00"}
                  />
                </div>
              );
            })}
          </>
        )}
        <details>
          <summary>Change password</summary>
          <Field
            name="current"
            type="password"
            label="Current password"
            optional
            autoComplete="current-password"
          />
          <Field
            name="password"
            type="password"
            label="New password"
            optional
            autoComplete="new-password"
          />
        </details>
      </Form>
    </>
  );
}
