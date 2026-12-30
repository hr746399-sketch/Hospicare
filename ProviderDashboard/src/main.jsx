import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, Navigate, useNavigate, useLocation, Link } from "react-router-dom";
import { Building2 } from "lucide-react";
import { api, Context } from "../../Client-Side/src/shared";
import { Account } from "../../Client-Side/src/Account";
import { Panel } from "../../Client-Side/src/Panel";
import { Verification } from "../../Client-Side/src/Verification";
import "../../Client-Side/src/style.css";
import "./portal.css";

function Portal() {
  const [me,setMe] = useState(null), [data,setData] = useState(),
    [notice,show] = useState(""), [error,fail] = useState("");
  const nav = useNavigate(), loc = useLocation();
  async function refresh() {
    const [directory, account] = await Promise.all([api("directory"),api("me").catch(()=>null)]);
    setMe(account);
    setData(directory);
    fail("");
  }
  const load = () => refresh().catch(e => fail(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const timer = setTimeout(()=>show(""),4500);
    return () => clearTimeout(timer);
  },[notice]);
  useEffect(()=>{window.scrollTo(0,0)},[loc.pathname]);
  async function logout(){
    try {
      await api("logout",{});
      setMe(null);
      nav("/login",{replace:true});
    } catch(e) {show(e.message)}
  }
  const verified = me?.user.reviewPassed &&
    (me.user.verificationStatus || me.user.approvalStatus) === "Approved";
  return <Context.Provider value={{me,data,refresh,nav,show,logout,provider:true}}>
    <header><div className="wrap bar provider-bar">
      <Link className="logo" to="/"><img width="138" src="/hospicare_logo.jpg" alt="HospiCare"/></Link>
      <strong><Building2 size={18}/> Provider portal</strong>
    </div></header>
    {notice && <div className="toast" role="status">{notice}</div>}
    <main className={me ? "" : "provider-entry"}>
      {error ? <div className="empty">{error} <button onClick={load}>Retry</button></div>
       : !data ? <div className="empty">Loading portal…</div> :
      <Routes>
        {["login","register","forgot","reset"].map(mode=>
          <Route key={mode} path={"/"+mode} element={me ? <Navigate replace to="/dashboard"/> :
            <Account key={mode+loc.search} mode={mode}/>}/>)}
        <Route path="/dashboard/*" element={!me ? <Navigate replace to="/login"/> :
          verified ? <Panel key={me.user._id}/> : <Verification/>}/>
        <Route path="*" element={<Navigate replace to={me ? "/dashboard" : "/login"}/>}/>
      </Routes>}
    </main>
  </Context.Provider>
}
createRoot(document.getElementById("root")).render(<BrowserRouter basename="/provider"><Portal/></BrowserRouter>);
