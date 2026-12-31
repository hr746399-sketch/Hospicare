import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
} from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bell, LogOut } from "lucide-react";
import { api, useApp, names } from "./shared";
import { Avatar } from "./Workspace";
import "./navigation.css";

const Alerts = createContext(null);
export const notifyChange = () => window.dispatchEvent(new Event("hc-alerts"));
export function Navigation({ children }) {
  const { me, show } = useApp(),
    location = useLocation();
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
      value={{ counts, total, enabled, mark, failed: data?.failed }}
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
  const { enabled, total } = useContext(Alerts);
  if (!enabled) return null;
  return (
    <Link
      to="/dashboard/notices"
      className="hc-bell"
      aria-label={"Notifications, " + total + " unread"}
    >
      <Bell size={21} />
      <Badge n={total} />
    </Link>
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
    } = useApp(),
    nav = useNavigate();
  const { counts, total } = useContext(Alerts);
  const rail = useRef(),
    aside = useRef();
  const count = (k) =>
    k === "chat" && inbox.list
      ? inbox.unread
      : k === "notices"
        ? total
        : counts[k];
  useLayoutEffect(() => {
    const frame = rail.current,
      element = aside.current,
      head = document.querySelector("#root > header");
    function measure() {
      const { left, width } = frame.getBoundingClientRect();
      element.style.left = left + "px";
      element.style.width = width + "px";
      const compact = window.innerWidth <= 920 || window.innerHeight < 560;
      const bottom = head.offsetHeight + element.offsetHeight + 20;
      const fallback = compact || bottom > window.innerHeight;
      frame.classList.toggle("compact-dock", fallback);
      document.documentElement.style.setProperty(
        "--dock-h",
        fallback ? "64px" : "0px",
      );
      document.documentElement.style.setProperty(
        "--rail-end",
        Math.ceil(left + width + 20) + "px",
      );
    }
    const resize = new ResizeObserver(measure);
    [frame, element, head].forEach((x) => resize.observe(x));
    window.addEventListener("resize", measure);
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
      document.documentElement.style.setProperty("--dock-h", "0px");
    };
  }, []);
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  return (
    <div ref={rail} className="hc-rail">
      <aside ref={aside}>
        <Avatar />
        <strong>{user[names[role]]}</strong>
        <small>{role.toUpperCase()} ACCOUNT</small>
        <div>
          {links.map((k) => (
            <NavLink
              key={k}
              to={"/dashboard/" + k}
              className={tab === k ? "selected" : ""}
            >
              {sectionName(k, role, tabs)}
              <Badge n={count(k)} />
            </NavLink>
          ))}
          <button className="plain" onClick={logout}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </aside>
      <div className="hc-switch">
        <Avatar />
        <select
          aria-label="Dashboard menu"
          value={tab}
          onChange={(e) => nav("/dashboard/" + e.target.value)}
        >
          {links.map((k) => (
            <option value={k} key={k}>
              {sectionName(k, role, tabs)}
              {count(k) ? " (" + count(k) + ")" : ""}
            </option>
          ))}
        </select>
        <button
          className="plain"
          aria-label="Sign out of dashboard"
          onClick={logout}
        >
          <LogOut size={18} />
        </button>
      </div>
    </div>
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
