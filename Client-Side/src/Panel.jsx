import {PatientOrderHistory} from "./MedicineOrders";
import {VisitRequests} from "./Outreach";
import {Cards} from "./Explore";
import {Sidebar,NotificationSummary,notifyChange} from "./Navigation";
import { useVisitInbox, InboxNotice, Consultations, VisitChatLink, PrescriptionCard } from "./Consultation";
import { Avatar, Billing } from "./Workspace";
import { Care } from "./Care";
import { calendar } from "./calendar";
import { useState, useEffect, useCallback } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";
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
} from "./shared";
const tabs = {
  overview: "Overview",
  favourites:"Favourites",
  visits: "Appointments",
  chat: "Chat with doctor",
  records: "Medical records",
  community: "Community requests",
  outreach:"Organisation visits",
  notices: "Notifications",
  store:"Medicine orders",
  billing: "Payments",
  profile: "Profile & settings",
};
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

  const links = Object.keys(tabs);
  const tab = useParams()["*"] || "overview";
  const inbox=useVisitInbox(true,tab);
  const load = useCallback(async () => {
    try {

      const [v,messages] = await Promise.all([api("visits"),api("messages")]);
      set({...v,messages});
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }, [u._id]);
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
  const {
    visits = [],
    messages = [],
    prescriptions = [],
    reports = [],
  } = result || {};
  const pending = visits.filter((x) => x.status === "Pending").length,
    done = visits.filter((x) => x.status === "Completed");
  const notices = visits
    .slice()
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 10);
  const stats = [
    ["visits", visits.length, "Appointments"],
    ["visits", pending, "Pending"],
    ["visits", done.length, "Completed"],
  ];
  if (!links.includes(tab)) return <Navigate replace to="/dashboard" />;
  return (
    <div className="wrap page panel">
      <Sidebar tabs={tabs} tab={tab} links={links} inbox={inbox}/>
      <section>
        <div className="split">
          <h2>{tabs[tab]}</h2>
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
        {tab==="notices"&&<NotificationSummary tabs={tabs}/>}
        {tab!=="chat" && links.includes("chat") && <InboxNotice inbox={inbox} doctor={r==="doctor"} overview={tab==="overview"}/>}
        {tab==="chat" && links.includes(tab) ? <Consultations inbox={inbox}/> : error ? (
          <p role="alert">{error}</p>
        ) : !result ? (
          "Loading…"
        ) : (
          <>
            {tab==="store"&&<PatientOrderHistory/>}
            {tab==="outreach"&&<VisitRequests/>}
            {tab==="favourites"&&<Favourites/>}
            {tab === "overview" && (
              <>
                <Care />
                <div className="grid stats">
                  {stats.map(([to, n, l]) => (
                    <Link className="card pad" key={l} to={"/dashboard/" + to}>
                      <small>{l}</small>
                      <h2>{n}</h2>
                    </Link>
                  ))}
                </div>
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
                {!data.notices.length && <Empty>No announcements.</Empty>}
                {data.notices.map((n) => (
                  <article className="card pad" key={n._id}>
                    {n.text}
                  </article>
                ))}
              </>
            )}
            {tab === "community" && (
              <>
                {!messages.length && <Empty>No community requests.</Empty>}
                {messages.map((m) => (
                  <article key={m._id} className="card pad">
                    <h3>{m.ngoId?.name}</h3>
                    {m.patientId?.fullName} · {m.patientId?.email}
                    <p>{m.message}</p>
                    {m.closed ? "Closed" : "Open"}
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
function Visits({ items, act, save, summary }) {
  const [filter, set] = useState(""),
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
          clinician = v.doctorId || v.labId;
        const actions = pending || active ? ["Cancelled"] : [];
        return (
          <article className="card pad" key={v._id}>
            <div className="split">
              <strong>
                {v.appointmentDate} · {v.appointmentTime} IST
              </strong>
              <Status value={v.status} />
            </div>
            <h3>
              {v.doctorId?.name || v.labId?.labName}
            </h3>
            <p>
              {[
                v.hospitalId?.hospitalName,
                v.test,
                v.consultationType,
                v.fee != null ? "₹" + v.fee : null,
                v.paidAt ? "Paid · "+v.paidVia : v.paymentMode==="online" ? "Online preferred" : "Pay at facility",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {v.status==="Completed" && <p><Link className="textlink" to="/dashboard/billing">View payments →</Link></p>}
            <VisitChatLink visit={v}/>
            {v.symptoms && <p>{v.symptoms}</p>}
            {!summary && (
              <>
                {actions.length > 0 && (
                  <div className="filters">
                    {active && /^\d{4}-/.test(v.appointmentDate) && (
                      <button className="outline" onClick={() => calendar(v)}>
                        <CalendarDays size={16} /> Add to calendar
                      </button>
                    )}
                    {clinician && (
                      <Link
                        to={
                          "/book/" +
                          (v.doctorId ? "doctor" : "lab") +
                          "/" +
                          clinician._id +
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
                        Cancel visit
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </article>
        );
      })}
    </>
  );
}
function Profile({ save }) {
  const {
      me: { role: r, user: u },
    } = useApp(),
    [revision, update] = useState(0);
  return (
    <>
      <Form
        key={revision}
        className="card pad"
        button="Save changes"
        submit={async (b) => {
          await save("profile", b, "PUT");
          update(revision + 1);
        }}
      >
        <small>{u.email}</small>
        <Field
          name="name"
          defaultValue={u[names[r]]}
          readOnly
        />
        <Field
          name="phone"
          type="tel"
          defaultValue={u.phone || u.phoneNumber}
        />
          <Field
            name="address"
            optional
            defaultValue={u.address}
          />
            <Field
              name="age"
              type="number"
              min="0"
              max="130"
              optional
              defaultValue={u.age}
            />
            <Field name="gender" optional defaultValue={u.gender} />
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

function Favourites(){
 const {data,favourites:{saved}}=useApp();
 const groups=Object.entries({doctor:"Doctors",hospital:"Hospitals",lab:"Labs",ngo:"NGOs & care homes"}).map(([role,label])=>({role,label,items:data[role].filter(x=>saved.includes(role+":"+x._id))})).filter(g=>g.items.length);
 return groups.length?groups.map(({role,label,items})=><div key={role}><Title>{label} ({items.length})</Title><Cards role={role} items={items} grid/></div>):<div className="card pad"><h3>No favourites yet</h3><p>Tap a heart on a listing to save it here.</p><Link className="btn" to="/">Explore providers</Link></div>
}
