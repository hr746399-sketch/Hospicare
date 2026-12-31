import {Navigation,HeaderBell,ChannelBadge} from "../../Client-Side/src/Navigation";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes, Navigate, useNavigate, useLocation, Link } from "react-router-dom";
import { Building2, MessageCircle } from "lucide-react";
import { api, Context } from "../../Client-Side/src/shared";
import { Account } from "./Account";
import { Panel } from "./Panel";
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
    <Navigation><header><div className="wrap bar provider-bar">
      <Link className="logo" to="/"><img width="138" src="/hospicare_logo.jpg" alt="HospiCare"/></Link>
      {me?.role==="doctor" ? (verified ?
        <Link className="btn doctor-inbox" to="/dashboard/chat"><MessageCircle size={18}/>Patient Chat<ChannelBadge channel="chat"/></Link> :
        <Link className="doctor-pending" to="/dashboard">Patient Chat · Verify account</Link>)
        : <strong><Building2 size={18}/> Provider portal</strong>}
    <HeaderBell/></div></header>
    {notice && <div className="toast" role="status">{notice}</div>}
    <main className={me ? "" : "provider-entry"}>
      {error ? <div className="empty">{error} <button onClick={load}>Retry</button></div>
       : !data ? <div className="empty">Loading portal…</div> :
      <Routes>
        {["login","register","forgot","reset"].map(mode=>
          <Route key={mode} path={"/"+mode} element={me ? <Navigate replace to="/dashboard"/> :
            <Account key={mode+loc.search} mode={mode}/>}/>)}
        <Route path="/dashboard/*" element={!me ? <Navigate replace to="/login"/> :
          verified ? <Panel key={me.user._id}/> : <>
            {me.role==="doctor" && <p className="info wrap">Patient Chat opens after account verification, hospital confirmation and approval.</p>}
            <Verification/></>}/>
        <Route path="*" element={<Navigate replace to={me ? "/dashboard" : "/login"}/>}/>
      </Routes>}
    </main>
  </Navigation></Context.Provider>
}
createRoot(document.getElementById("root")).render(<BrowserRouter basename="/provider"><Portal/></BrowserRouter>);
