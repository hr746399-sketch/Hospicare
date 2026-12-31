import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MessageCircle, Download, Printer, Send } from "lucide-react";
import { api, apiRoot, useApp } from "./shared";
import "./consultation.css";

export function VisitChatLink({ visit, doctor = false }) {
  if (!visit.doctorId || !["Approved", "Completed"].includes(visit.status))
    return null;
  return (
    <Link
      className="btn outline noprint rx-chat-link"
      to={"/dashboard/chat?visit=" + visit._id}
    >
      <MessageCircle size={17} />
      {doctor ? "Chat with patient" : "Chat with doctor"}
    </Link>
  );
}
export function Consultations() {
  const { me } = useApp(),
    patient = me.role === "patient";
  const [params, change] = useSearchParams();
  const [list, set] = useState(),
    [error, fail] = useState("");
  const doctor = params.get("doctor"),
    id = params.get("visit");
  useEffect(() => {
    let active = true,
      timer;
    async function refresh() {
      try {
        const result = await api("consultations");
        if (active) {
          set(result);
          fail("");
        }
      } catch (e) {
        if (active) {
          fail(e.message);
          set(undefined);
        }
      }
      if (active) timer = setTimeout(refresh, 12000);
    }
    refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  if (!list) return <p role="status">{error || "Opening conversations…"}</p>;
  const room = id ? list.find((x) => x.id === id) : null;
  const match = doctor ? list.filter((x) => x.doctorId === doctor) : list;
  return (
    <section className="card pad rx-chat">
      {doctor && <Link to="/dashboard/chat">← All conversations</Link>}
      {!match.length ? (
        <>
          <p>
            Chat is available after the doctor approves an appointment.
            Completed visits stay available for follow-up.
          </p>
          {patient && (
            <Link
              className="btn"
              to={doctor ? "/book/doctor/" + doctor : "/doctors"}
            >
              Book a visit
            </Link>
          )}
        </>
      ) : (
        <label>
          Choose a visit
          <select
            value={room?.id || ""}
            onChange={(e) => change({ visit: e.target.value })}
          >
            <option value="">Select a conversation</option>
            {match.map((v) => (
              <option key={v.id} value={v.id}>
                {v.unread ? "(" + v.unread + " new) " : ""}
                {v.name} · {v.date} · {v.time}
              </option>
            ))}
          </select>
        </label>
      )}
      {id && !room && <p>This visit is unavailable for chat.</p>}
      {room ? (
        <Thread key={room.id} room={room} role={me.role} />
      ) : (
        match.map((v) => (
          <button
            type="button"
            key={v.id}
            className="rx-room"
            onClick={() => change({ visit: v.id })}
          >
            <span>
              <strong>{v.name}</strong>
              <br />
              {v.date} · {v.time} IST · {v.hospital}
            </span>
            {v.unread > 0 ? <b>{v.unread} new</b> : <MessageCircle size={20} />}
          </button>
        ))
      )}
    </section>
  );
}
function Thread({ room, role }) {
  const path = "consultations/" + room.id;
  const [messages, set] = useState([]),
    [draft, write] = useState(""),
    [busy, lock] = useState(false);
  const [error, fail] = useState(""),
    [version, reload] = useState(0),
    [older, more] = useState(false);
  const box = useRef(),
    lastRead = useRef(),
    scroll = useRef(true),
    oldest = useRef("");
  function merge(rows) {
    set((prev) =>
      Array.from(
        new Map([...prev, ...rows].map((m) => [m._id, m])).values(),
      ).sort((a, b) => a._id.localeCompare(b._id)),
    );
  }
  useEffect(() => {
    let active = true,
      timer;
    async function poll() {
      try {
        if (!document.hidden) {
          const result = await api(path);
          if (!active) return;
          if (!oldest.current) {
            more(result.older);
            oldest.current = result.rows[0]?._id || "";
          }
          merge(result.rows);
          fail("");
          const through = result.rows.at(-1)?._id;
          if (through && through !== lastRead.current) {
            await api(path + "/read", { through }, "PUT");
            lastRead.current = through;
          }
        }
      } catch (e) {
        if (active) {
          fail(e.message);
          if (/unavailable|expired|sign in/i.test(e.message)) set([]);
        }
      }
      if (active) timer = setTimeout(poll, 5000);
    }
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, version]);
  useEffect(() => {
    if (box.current && scroll.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [messages]);
  async function earlier() {
    lock(true);
    try {
      const result = await api(path + "?before=" + oldest.current);
      scroll.current = false;
      merge(result.rows);
      oldest.current = result.rows[0]?._id;
      more(result.older);
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  async function send(e) {
    e.preventDefault();
    if (!draft.trim() || busy) return;
    lock(true);
    try {
      await api(path, { text: draft.trim() });
      write("");
      scroll.current = true;
      reload((i) => i + 1);
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <div>
        <h3>{room.name}</h3>
        <small>
          {room.hospital} · {room.date} · {room.time} IST
        </small>
      </div>
      <small>
        Private visit chat · Updates every 5 seconds. Replies may take time. Do
        not use for emergencies.
      </small>
      {older && (
        <button className="outline" disabled={busy} onClick={earlier}>
          Load earlier messages
        </button>
      )}
      <div
        className="hc-log"
        ref={box}
        role="log"
        onScroll={(e) => {
          const x = e.currentTarget;
          scroll.current = x.scrollHeight - x.scrollTop - x.clientHeight < 60;
        }}
      >
        {!messages.length && !error && (
          <p>Start the conversation about this visit.</p>
        )}
        {messages.map((m) => (
          <article key={m._id} className={m.sender === role ? "hc-out" : ""}>
            <small>
              {m.sender === role ? "You" : room.name} ·{" "}
              {new Date(m.createdAt).toLocaleString("en-IN")}
            </small>
            <div>{m.text}</div>
          </article>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={send}>
        <label>
          Message
          <textarea
            rows={3}
            maxLength={2000}
            value={draft}
            disabled={busy}
            onChange={(e) => write(e.target.value)}
            required
          />
        </label>
        <button disabled={busy || !draft.trim()}>
          <Send size={16} />
          Send message
        </button>
      </form>
    </>
  );
}

export function PrescriptionCard({ rx, visit }) {
  const h = rx.header || {},
    url = apiRoot + "prescriptions/" + rx._id + "/pdf";
  return (
    <article className="card pad rx-sheet">
      <small>
        {h.hospital || visit?.hospitalId?.hospitalName || "HospiCare"}
      </small>
      <h3>
        Prescription · {new Date(rx.createdAt).toLocaleDateString("en-IN")}
      </h3>
      <p>
        {h.doctor || rx.doctorId?.name} ·{" "}
        {h.patient || visit?.patientId?.fullName}
      </p>
      {rx.diagnosis && (
        <p>
          <b>Diagnosis</b> · {rx.diagnosis}
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>Medicine</th>
            <th>Dose / frequency</th>
            <th>Duration</th>
            <th>Instructions</th>
          </tr>
        </thead>
        <tbody>
          {rx.medicines.map((m, i) => (
            <tr key={m._id || i}>
              <td data-col="Medicine">
                {[m.name, m.strength, m.form].filter(Boolean).join(" · ")}
              </td>
              <td data-col="Dose / frequency">
                {[m.dosage, m.frequency].filter(Boolean).join(" · ")}
              </td>
              <td data-col="Duration">{m.duration}</td>
              <td data-col="Instructions">{m.instructions || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {[
        [rx.tests, "Tests"],
        [rx.notes, "Advice"],
        [rx.followUp, "Follow-up"],
      ].map(
        ([value, key]) =>
          value && (
            <p key={key}>
              <b>{key}</b> · {value}
            </p>
          ),
      )}
      <div className="hc-row noprint">
        <a className="btn" href={url + "?download=1"}>
          <Download size={16} />
          Download PDF
        </a>
        <a className="btn outline" href={url} target="_blank" rel="noopener">
          <Printer size={16} />
          Open / Print
        </a>
      </div>
    </article>
  );
}
