import { Link } from "react-router-dom";
import { useState, useEffect } from "react";
import { api, apiRoot, useApp } from "./shared";
import "./medicines.css";
export const rupees = (n) => "Rs. " + Number(n).toLocaleString("en-IN");
export function useShopData(path) {
  const [data, set] = useState(),
    [error, fail] = useState(""),
    [v, bump] = useState(0);
  const reload = () => bump((i) => i + 1);
  useEffect(() => {
    let live = true;
    api(path)
      .then((x) => {
        if (live) {
          set(x);
          fail("");
        }
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    window.addEventListener("focus", reload);
    window.addEventListener("hc-community-refresh", reload);
    return () => {
      live = false;
      window.removeEventListener("focus", reload);
      window.removeEventListener("hc-community-refresh", reload);
    };
  }, [path, v]);
  return { data, error, reload };
}
export function PatientOrderHistory() {
  const { data } = useShopData("store/status");
  return (
    <>
      {data && !data.enabled && (
        <p>Store not available. Your previous orders are shown below.</p>
      )}
      <MedicineOrders enabled={!!data?.enabled} />
    </>
  );
}
export function MedicineOrders({ onUpdate, enabled = true }) {
  const { me, show } = useApp(),
    admin = me.role === "admin";
  const { data, error, reload } = useShopData("store/orders");
  const [busy, lock] = useState(false),
    [filter, choose] = useState("All");
  async function act(o, status) {
    if (busy) return;
    const pay = ["pay", "check"].includes(status);
    if (
      !pay &&
      !confirm(
        status === "Cancelled"
          ? "Cancel this order and return items to stock?"
          : o.status === "Review"
            ? "Confirm that the prescription has been checked and approved by a pharmacist?"
            : status === "Delivered" && o.method === "COD"
              ? "Confirm delivery and cash collection?"
              : "Mark as " + status + "?",
      )
    )
      return;
    lock(true);
    try {
      const r = await api(
        "store/orders/" + o._id + (pay ? "/pay" : ""),
        pay ? { start: status === "pay" } : { status },
        pay ? "POST" : "PUT",
      );
      if (r.url) {
        window.location.assign(r.url);
        return;
      }
      show(r.message || "Order updated");
    } catch (e) {
      show(e.message);
    } finally {
      lock(false);
      reload();
      onUpdate?.();
    }
  }
  const list = data?.filter((x) => filter === "All" || x.status === filter);
  return (
    <section className="med med-orders">
      <div className="med-row">
        <h3>{admin ? "Manage orders" : "My medicine orders"}</h3>
        {!admin && <Link to="/meds">Meds Store →</Link>}
        <button className="outline" onClick={reload}>
          Refresh orders
        </button>
      </div>
      {admin && (
        <label>
          Filter orders
          <select value={filter} onChange={(e) => choose(e.target.value)}>
            {[
              "All",
              "Review",
              "Placed",
              "Packed",
              "Shipped",
              "Delivered",
              "Cancelled",
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : !list ? (
        <p>Loading orders…</p>
      ) : !list.length ? (
        <p>No orders here yet.</p>
      ) : (
        list.map((o) => {
          const next = {
            Review: "Placed",
            Placed: "Packed",
            Packed: "Shipped",
            Shipped: "Delivered",
          }[o.status];
          return (
            <article className="card pad" key={o._id}>
              <div className="med-row">
                <strong>
                  #{o._id.slice(0, 8).toUpperCase()} ·{" "}
                  {new Date(o.createdAt).toLocaleDateString("en-GB")}
                </strong>
                <b className="med-tag">
                  {o.status === "Review" ? "Prescription review" : o.status}
                </b>
              </div>
              {o.lines.map((x) => (
                <div className="med-row med-line" key={x.id}>
                  <span>
                    {x.demo ? "[Demo] " : ""}
                    {x.name} · {x.pack} × {x.qty}
                  </span>
                  <b>{rupees(x.price * x.qty)}</b>
                  {!admin && enabled && o.status === "Delivered" && (
                    <Link to={"/meds/item/" + x.id}>Review product</Link>
                  )}
                </div>
              ))}
              <div className="med-row">
                <b>Total {rupees(o.total)}</b>
                <span>
                  {o.method} ·{" "}
                  {o.paidAt
                    ? "Paid"
                    : o.method === "COD"
                      ? "Pay on delivery"
                      : "Unpaid"}
                </span>
              </div>
              <p>
                {o.name} · {o.phone}
                <br />
                {o.address} – {o.pin}
              </p>
              <div className="med-actions">
                {o.lines.some((x) => x.rx) && (
                  <a
                    className="btn outline"
                    href={apiRoot + "store/orders/" + o._id + "/proof"}
                    target="_blank"
                    rel="noopener"
                  >
                    View prescription
                  </a>
                )}
                {admin &&
                  next &&
                  (o.status === "Review" || o.method === "COD" || o.paidAt) && (
                    <button disabled={busy} onClick={() => act(o, next)}>
                      {o.status === "Review"
                        ? "Approve prescription"
                        : next === "Delivered" && o.method === "COD"
                          ? "Delivered & cash received"
                          : "Mark " + next}
                    </button>
                  )}
                {!admin &&
                  enabled &&
                  !o.paidAt &&
                  o.method === "Online" &&
                  o.status === "Placed" && (
                    <button disabled={busy} onClick={() => act(o, "pay")}>
                      {o.pending ? "Resume payment" : "Pay online"}
                    </button>
                  )}
                {o.pending && (
                  <button
                    className="outline"
                    disabled={busy}
                    onClick={() => act(o, "check")}
                  >
                    Verify payment
                  </button>
                )}
                {!o.pending &&
                  !o.paidAt &&
                  ["Review", "Placed"].includes(o.status) && (
                    <button
                      className="outline"
                      disabled={busy}
                      onClick={() => act(o, "Cancelled")}
                    >
                      Cancel order
                    </button>
                  )}
              </div>
              {o.pending && (
                <small>
                  After checkout, return here and select Verify payment.
                </small>
              )}
            </article>
          );
        })
      )}
    </section>
  );
}
