import { createContext, useContext, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  HeartPulse,
  Stethoscope,
  Baby,
  Brain,
  Smile,
  Bone,
  Flower2,
  Sparkles,
} from "lucide-react";
export const Context = createContext(null);
export const useApp = () => useContext(Context);
export const apiRoot = import.meta.env.BASE_URL === "/" ? "/api/" : "/api" + import.meta.env.BASE_URL;
export async function api(route, body, method) {
  const file = body instanceof FormData;
  if(file)for(const item of body.values()){
    if(item instanceof File && item.size>(route==="verification"?1200*1024:4*1024*1024))throw Error(route==="verification"?"Use a file under 1,200 KB for each proof.":"Upload a file up to 4 MB.")
  }
  const res = await fetch(apiRoot + route, {
    method: method || (body ? "POST" : "GET"),
    headers: {
      "X-HospiCare": "1",
      ...(!file && body ? { "Content-Type": "application/json" } : {}),
    },
    body: file ? body : JSON.stringify(body),
  });
  const data = await res
    .json()
    .catch(() => ({ error: "Cannot reach the server." }));
  if (!res.ok) throw Error(data.error || "Please try again.");
  if(route!=="logout"&&(body||method)&&!route.startsWith("alerts/")&&!route.includes("/read")&&!route.startsWith("favourites/")) window.dispatchEvent(new Event("hc-alerts"));
  return data;
}
export const labels = {
  doctor: "Doctors",
  hospital: "Hospitals",
  lab: "Lab tests",
  ngo: "Community",
  patient: "Patients",
  admin: "Admin",
};
export const names = {
  doctor: "name",
  hospital: "hospitalName",
  patient: "fullName",
  lab: "labName",
  admin: "name",
  ngo: "name",
};
export const specials = [
  ["General Medicine", Stethoscope],
  ["Cardiology", HeartPulse],
  ["Dermatology", Sparkles],
  ["Paediatrics", Baby],
  ["Dentistry", Smile],
  ["Neurology", Brain],
  ["Orthopaedics", Bone],
  ["Gynaecology", Flower2],
];
export function Title({ children, to, action }) {
  return (
    <div className="heading">
      <h2>{children}</h2>
      {to && (
        <Link className="textlink" to={to}>
          {action || "View all"} <ArrowUpRight size={17} />
        </Link>
      )}
    </div>
  );
}
export function Form({
  submit,
  button,
  children,
  className = "",
  reset = false,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className={"form " + className}
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          await submit(Object.fromEntries(new FormData(form)));
          if (reset) form.reset();
        } catch (e) {
          setError(e.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? "Please wait…" : button}</button>
    </form>
  );
}
export function Field({
  name,
  label,
  type = "text",
  options,
  optional,
  ...props
}) {
  const attrs = { name, required: !optional, ...props };
  return (
    <label>
      {label ||
        name.replace(/([A-Z])/g, " $1").replace(/^./, (v) => v.toUpperCase())}
      {options ? (
        <select {...attrs}>
          <option value="">Select</option>
          {options.map((v) =>
            Array.isArray(v) ? (
              <option key={v[0]} value={v[0]}>
                {v[1]}
              </option>
            ) : (
              <option key={v}>{v}</option>
            ),
          )}
        </select>
      ) : type === "area" ? (
        <textarea {...attrs} />
      ) : (
        <input type={type} {...attrs} />
      )}
    </label>
  );
}
export const dateAt = (n) =>
  new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
export const nice = (d) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
export function Status({ value }) {
  return <span className={"status " + value}>{value}</span>;
}
export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}
