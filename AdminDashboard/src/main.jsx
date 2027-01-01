import {StoreAdmin} from "./StoreAdmin";
import {Navigation,HeaderBell,ChannelBadge} from "../../Client-Side/src/Navigation";
import { Moderation } from "./Moderation";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  Route,
  Routes,
  Navigate,
  useNavigate,
} from "react-router-dom";
import { api, Context } from "../../Client-Side/src/shared";
import { Account } from "../../ProviderDashboard/src/Account";
import { Panel } from "../../ProviderDashboard/src/Panel";
import { Review, Audit } from "./Review";
import "../../Client-Side/src/style.css";
import "./admin.css";
function Admin() {
  const [me, set] = useState(null),
    [data, put] = useState(),
    [notice, show] = useState(""),
    nav = useNavigate();
  async function refresh() {
    const [d, m] = await Promise.all([
      api("directory"),
      api("me").catch(() => null),
    ]);
    set(m);
    put(d);
  }
  useEffect(() => {
    refresh().catch((e) => show(e.message));
  }, []);
  useEffect(() => {
    const id = setTimeout(() => show(""), 5000);
    return () => clearTimeout(id);
  }, [notice]);
  async function logout() {
    await api("logout", {});
    set(null);
    nav("/login");
  }
  return (
    <Context.Provider
      value={{
        me,
        data,
        refresh,
        nav,
        show,
        logout,
        admin: true,
        Review,
        Audit,
        Moderation, StoreAdmin,
      }}
    >
      <Navigation><header>
        <div className="bar wrap">
          <a href="/">
            <img src="/admin/hospicare_logo.jpg" width="132" alt="HospiCare" />
          </a>
          <strong>Administration</strong>
          {me?.role === "admin" && <a href="/provider/" target="_blank" rel="noopener">Provider portal ↗</a>}
          <a href="/">Patient site</a><HeaderBell/>
        </div>
      </header>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {data && (
        <Routes>
          {["login", "register", "forgot", "reset"].map((mode) => (
            <Route
              key={mode}
              path={"/" + mode}
              element={<Account mode={mode} key={mode} />}
            />
          ))}
          <Route
            path="/dashboard/*"
            element={
              me?.role === "admin" ? (
                <Panel />
              ) : (
                <Navigate replace to="/login" />
              )
            }
          />
          <Route
            path="*"
            element={
              <Navigate
                replace
                to={me?.role === "admin" ? "/dashboard" : "/login"}
              />
            }
          />
        </Routes>
      )}
    </Navigation></Context.Provider>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter basename="/admin">
    <Admin />
  </BrowserRouter>,
);
