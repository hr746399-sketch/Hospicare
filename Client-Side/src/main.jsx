import {Avatar} from "./Avatar";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  useNavigate,
  useLocation,
  Navigate,
} from "react-router-dom";
import {
  Menu,
  X,
  ArrowRight,
  HeartPulse,
  LogOut,
} from "lucide-react";
import { Context, api, names, labels } from "./shared";
import Home from "./components/Home/Home";
import HospitalDetail from "./components/Pages/Hospital/HospitalDetails";
import { Verification } from "./Verification";
import { Directory, Details, Book } from "./Explore";
import { Account } from "./Account";
import { Panel } from "./Panel";
import "./style.css";
const paths = {
  doctor: "/doctors",
  hospital: "/hospitals",
  lab: "/labs",
  ngo: "/community",
};
function Logo() {
  return (
    <Link to="/" className="logo">
      <img alt="HospiCare" src="/hospicare_logo.jpg" width="150" />{" "}
    </Link>
  );
}
function App() {
  const [position, setPosition] = useState(null);
  const [me, setMe] = useState(),
    [data, setData] = useState(),
    [menu, toggle] = useState(false),
    [notice, show] = useState(""),
    [error, fail] = useState("");
  const nav = useNavigate(),
    loc = useLocation();
  const authPage = /^\/(provider\/)?(login|register|forgot|reset)\/?$/i.test(loc.pathname);
  const legacyProvider = ["doctor","hospital","lab","ngo"].includes(new URLSearchParams(loc.search).get("role"));
  async function refresh() {
    try {
      const [d, m] = await Promise.all([
        api("directory"),
        api("me").catch(() => null),
      ]);
      setData(d);
      setMe(m);
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    toggle(false);
    scrollTo(0, 0);
  }, [loc]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => show(""), 4500);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  const logout = async () => {
    try {
      await api("logout", {});
      setMe(null);
      setPosition(null);
      nav("/");
    } catch (e) {
      show(e.message);
    }
  };
  const links = Object.entries(paths).map(([r, path]) => (
    <NavLink key={r} to={path}>
      {r === "doctor" ? "Find doctors" : labels[r]}
    </NavLink>
  ));
  if (me?.role === "admin")
    return (
      <div className="empty">
        <a href="/admin/">Open administration</a> ·{" "}
        <button onClick={logout}>Sign out</button>
      </div>
    );
  return (
    <Context.Provider
      value={{
        position,
        setPosition,
        me,
        data,
        refresh,
        show,
        nav,
        paths,
        logout,
      }}
    >
      <header>
        <div className="wrap bar">
          <Logo />
          {!authPage && <>
          <nav className={menu ? "open" : ""}>
            <NavLink to="/">Home</NavLink>
            {links}
            {!me && <Link to="/provider/login">Providers</Link>}
            <Link className="mobile" to="/register">
              Register
            </Link>
          </nav>
          <div className="actions">
            {me ? (
              <>
                <Link className="btn" to="/dashboard">
                  <Avatar size={28} />
                  My account
                </Link>
                <button
                  className="plain"
                  aria-label="Sign out"
                  onClick={logout}
                >
                  <LogOut size={19} />
                </button>
              </>
            ) : (
              <>
                <Link className="desktop" to="/login">
                  Sign in
                </Link>
                <Link className="btn desktop" to="/register">
                  Get started <ArrowRight size={17} />
                </Link>
                <Link className="btn mobile" to="/login">
                  Sign in
                </Link>
              </>
            )}
            <button
              className="mobile plain"
              aria-label="Menu"
              aria-expanded={menu}
              onClick={() => toggle(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div></>}
        </div>
      </header>
      {notice && (
        <div role="status" className="toast" onClick={() => show("")}>
          {notice}
        </div>
      )}
      <main>
        {error ? (
          <div className="empty">
            {error} <button onClick={refresh}>Retry</button>
          </div>
        ) : !data ? (
          <div className="empty">Loading HospiCare…</div>
        ) : (
          <Routes>
            <Route path="/" element={<Home />} />
            {Object.entries(paths).map(([r, path]) => (
              <Route
                key={path}
                path={path}
                element={<Directory key={r} role={r} />}
              />
            ))}
            <Route path="/hospitalDetails/:id" element={<HospitalDetail />} />
            <Route path="/details/hospital/:id" element={<HospitalDetail />} />
            <Route path="/details/:role/:id" element={<Details />} />
            <Route path="/book/:role/:id" element={<Book />} />
            {["login", "register", "forgot", "reset"].map((mode) => (
              <Route
                key={mode}
                path={"/" + mode}
                element={legacyProvider ? <Navigate replace to={"/provider/" + mode + loc.search} /> : <Account key={mode + loc.search} mode={mode} />}
              />
            ))}
            {["login", "register", "forgot", "reset"].map((mode) => (
              <Route key={"provider" + mode} path={"/provider/" + mode}
                element={<Account provider key={"provider" + mode + loc.search} mode={mode} />}
              />
            ))}
            <Route
              path="/dashboard/*"
              element={
                me ? (
                  me.role === "admin" ? (
                    <div className="empty">
                      <a href="/admin/">Open administration</a>
                    </div>
                  ) : !me.user.reviewPassed ||
                    (me.user.verificationStatus || me.user.approvalStatus) !==
                      "Approved" ? (
                    <Verification />
                  ) : (
                    <Panel key={me.user._id} />
                  )
                ) : (
                  <Navigate to="/login" replace />
                )
              }
            />
            <Route path="/patient-signup" element={<Navigate replace to="/register" />} />
            {["patient", "doctor", "lab", "hospital", "ngo"].flatMap((r) =>
              ["register", "login"].map((mode) => (
                <Route
                  key={r + mode}
                  path={"/" + r + "-" + mode}
                  element={<Navigate to={"/" + mode + "?role=" + r} replace />}
                />
              )),
            )}
            {Object.entries({
              "book-appointment": "doctors",
              "book-test": "labs",
              orphanage: "community",
              "hospital-registration-form": "register?role=hospital",
              "hospicare-login": "login",
              "hospicare-register": "register",
              "patient-panel": "dashboard",
              "doctor-dashboard": "dashboard",
              "hospital-panel": "dashboard",
              "lab-panel": "dashboard",
              admin: "login?role=admin",
            }).map(([p, to]) => (
              <Route
                key={p}
                path={"/" + p}
                element={<Navigate to={"/" + to} replace />}
              />
            ))}
            <Route
              path="*"
              element={
                <div className="empty">
                  Page not found. <Link to="/">Go home</Link>
                </div>
              }
            />
          </Routes>
        )}
      </main>
      {!authPage && <footer>
        <div className="wrap">
          <div className="bar">
            <Logo />
            {links}
            <Link to="/provider/register?role=doctor">Join as provider</Link>
          </div>
          <div className="bar small">
            <span>© 2026 HospiCare · Appointment management</span>
            <a href="/admin/">Administrator sign in</a>
          </div>
        </div>
      </footer>}
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
