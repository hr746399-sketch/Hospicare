import { createPortal } from "react-dom";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
} from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Bell, LogOut, EllipsisVertical, X } from "lucide-react";
import { api, useApp, names } from "./shared";
import { Avatar } from "./Workspace";
import "./navigation.css";

const Alerts = createContext(null);
export const notifyChange = () => window.dispatchEvent(new Event("hc-alerts"));
export function Navigation({ children }) {
  const { me, show } = useApp(),
    location = useLocation();
  const [slot, setSlot] = useState(null);
  const [snapshot, set] = useState(null);
  const id = me?.user._id;
  const enabled =
    me?.role === "admin" ||
    !!(
      me?.user.reviewPassed &&
      (me.user.verificationStatus || me.user.approvalStatus) === "Approved"
    );
  useLayoutEffect(() => {
    const header = document.querySelector("#root > header");
    if (!header) return;
    const measure = () =>
      document.documentElement.style.setProperty(
        "--bar-h",
        header.offsetHeight + "px",
      );
    const o = new ResizeObserver(measure);
    o.observe(header);
    measure();
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let live = true,
      timer,
      seq = 0;
    async function load() {
      if (!live || document.hidden) return;
      const n = ++seq;
      clearTimeout(timer);
      try {
        const data = await api("alerts");
        if (live && n === seq) set({ ...data, id });
      } catch (e) {
        if (live && n === seq)
          set((prev) => ({
            ...(prev?.id === id ? prev : {}),
            failed: true,
            id,
          }));
      }
      if (live && n === seq) timer = setTimeout(load, 12000);
    }
    load();
    window.addEventListener("hc-alerts", load);
    window.addEventListener("focus", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      live = false;
      clearTimeout(timer);
      window.removeEventListener("hc-alerts", load);
      window.removeEventListener("focus", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [enabled, id, location.pathname]);
  const data = enabled && snapshot?.id === id ? snapshot : null;
  const counts = data?.counts || {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  async function mark(sections) {
    if (!data?.until) return;
    try {
      await api("alerts/read", { until: data.until, sections }, "PUT");
      notifyChange();
    } catch (e) {
      show(e.message);
    }
  }
  return (
    <Alerts.Provider
      value={{
        slot,
        setSlot,
        counts,
        total,
        enabled,
        mark,
        failed: data?.failed,
      }}
    >
      {children}
    </Alerts.Provider>
  );
}
export function Badge({ n }) {
  return n > 0 ? (
    <span className="hc-count" aria-label={n + " unread"}>
      {n}
    </span>
  ) : null;
}
export function ChannelBadge({ channel }) {
  return <Badge n={useContext(Alerts).counts[channel]} />;
}
export function HeaderBell() {
  const { enabled, total, setSlot } = useContext(Alerts);
  const { me, logout } = useApp();
  if (!me) return null;
  return (
    <>
      <span className="hc-slot" ref={setSlot} />
      {enabled && (
        <Link
          to="/dashboard/notices"
          className="hc-bell"
          aria-label={"Notifications, " + total + " unread"}
        >
          <Bell size={21} />
          <Badge n={total} />
        </Link>
      )}
      {me.role !== "patient" && (
        <button
          type="button"
          className="plain hc-mobile-logout"
          aria-label="Sign out"
          title="Sign out"
          onClick={logout}
        >
          <LogOut size={21} />
        </button>
      )}
    </>
  );
}
function sectionName(k, role, tabs) {
  return k === "support" && role === "admin"
    ? "Provider chat"
    : k === "gallery" && role === "ngo"
      ? "Publish photos"
      : tabs[k] || k;
}
export function Sidebar({ links, tabs, tab, inbox }) {
  const {
    me: { role, user },
    logout,
  } = useApp();
  const { counts, total, slot } = useContext(Alerts);
  const dialog = useRef();
  const [small, setSmall] = useState(false);
  useLayoutEffect(() => {
    const query = window.matchMedia("screen and (max-width: 920px)");
    const update = () => setSmall(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const location = useLocation();
  useLayoutEffect(() => {
    dialog.current?.close();
  }, [location]);
  const aside = useRef();
  const count = (k) =>
    k === "chat" && inbox.list
      ? inbox.unread
      : k === "notices"
        ? total
        : counts[k];
  useLayoutEffect(() => {
    const element = aside.current;
    const header = document.querySelector("#root > header");
    function measure() {
      element.classList.toggle(
        "fits-screen",
        header.offsetHeight + element.offsetHeight + 24 <= window.innerHeight,
      );
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(header);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  const options = links.map((k) => (
    <NavLink
      key={k}
      to={"/dashboard/" + k}
      className={tab === k ? "selected" : ""}
    >
      {sectionName(k, role, tabs)}
      <Badge n={count(k)} />
    </NavLink>
  ));
  return (
    <>
      {small &&
        slot &&
        createPortal(
          <button
            type="button"
            className="plain hc-more"
            aria-label="Dashboard menu"
            title="Dashboard menu"
            aria-haspopup="dialog"
            aria-controls="hc-mobile-panel"
            onClick={() => {
              const menu = document.querySelector(
                'header button[aria-label="Menu"][aria-expanded="true"]',
              );
              menu?.click();
              dialog.current?.showModal();
            }}
          >
            <EllipsisVertical size={24} />
          </button>,
          slot,
        )}
      {small && (
        <dialog
          id="hc-mobile-panel"
          aria-labelledby="hc-menu-title"
          ref={dialog}
          onClick={(e) => {
            if (e.target === dialog.current) dialog.current.close();
          }}
        >
          <div className="hc-sheet">
            <div className="hc-sheet-title">
              <Avatar />
              <div>
                <strong id="hc-menu-title">Dashboard</strong>
                <small>{user[names[role]]}</small>
              </div>
              <button
                type="button"
                className="plain"
                aria-label="Close dashboard menu"
                onClick={() => dialog.current.close()}
              >
                <X size={22} />
              </button>
            </div>
            <div className="hc-options">{options}</div>
          </div>
        </dialog>
      )}
      <aside ref={aside}>
        <Avatar />
        <strong>{user[names[role]]}</strong>
        <small>{role.toUpperCase()} ACCOUNT</small>
        <div>
          {options}
          <button className="plain" onClick={logout}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
export function NotificationSummary({ tabs }) {
  const { counts, total, mark, failed } = useContext(Alerts),
    { me } = useApp();
  const direct = [
    "visits",
    "notices",
    "records",
    "community",
    ...(me.role==="patient"?["outreach","store"]:[]),
    ...(me.role === "admin" ? [] : ["membership"]),
  ];
  const available = direct.filter((k) => counts[k] > 0);
  return (
    <section className="card pad hc-summary">
      <div className="split">
        <h3>
          Unread & pending <Badge n={total} />
        </h3>
        {!failed && !!available.length && (
          <button className="outline" onClick={() => mark(available)}>
            Mark updates as read
          </button>
        )}
      </div>
      {failed ? (
        <button onClick={notifyChange}>Retry loading notifications</button>
      ) : (
        !total && <p>You’re all caught up.</p>
      )}
      {Object.entries(counts)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => (
          <Link
            key={k}
            onClick={(event) => {
              if (k === "notices") {
                event.preventDefault();
                document.getElementById("announcements")?.scrollIntoView();
              }
            }}
            to={k === "notices" ? "#announcements" : "/dashboard/" + k}
          >
            {k === "notices" ? "Announcements" : sectionName(k, me.role, tabs)}
            <Badge n={n} />
          </Link>
        ))}
      {total > 0 && (
        <small>
          Open a conversation to clear unread messages. Pending requests stay
          visible until reviewed.
        </small>
      )}
    </section>
  );
}
