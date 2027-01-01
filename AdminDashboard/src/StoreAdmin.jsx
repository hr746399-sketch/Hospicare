import { useState } from "react";
import { api, useApp } from "../../Client-Side/src/shared";
import {
  MedicineOrders,
  rupees,
  useShopData,
} from "../../Client-Side/src/MedicineOrders";
export function StoreAdmin() {
  const { data, error, reload } = useShopData("store/manage"),
    { show } = useApp();
  const [mode, tab] = useState("Inventory"),
    [editing, edit] = useState(null),
    [busy, lock] = useState(false),
    [problem, fail] = useState("");
  if (error || !data)
    return (
      <p>
        {error || "Loading store…"} <button onClick={reload}>Retry</button>
      </p>
    );
  async function change(path, body, method = "PUT") {
    if (busy) return;
    lock(true);
    fail("");
    try {
      await api("store/" + path, body, method);
      edit(null);
      reload();
      show("Store updated");
    } catch (e) {
      fail(e.message);
      show(e.message);
    } finally {
      lock(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    const b = new FormData(e.currentTarget);
    if (!b.get("file")?.size) b.delete("file");
    if (editing._id) b.set("id", editing._id);
    b.set("revision", editing.revision);
    change("items", b, "POST");
  }
  return (
    <div className="med med-admin">
      <div className="med-row card pad">
        <div>
          <strong>Store {data.enabled ? "enabled" : "disabled"}</strong>
          <p>
            {data.items.filter((x) => x.visible).length} listed · Razorpay{" "}
            {data.ready ? (data.test ? "test" : "live") : "not configured"}
          </p>
        </div>
        <button
          role="switch"
          aria-checked={data.enabled}
          disabled={busy}
          onClick={() => change("enabled", { enabled: !data.enabled })}
        >
          {data.enabled ? "Disable store" : "Enable store"}
        </button>
      </div>
      <div className="med-actions">
        {["Inventory", "Orders", "Reviews"].map((k) => (
          <button
            key={k}
            className={mode === k ? "" : "outline"}
            onClick={() => {
              tab(k);
              edit(null);
              fail("");
            }}
          >
            {k}
            {k === "Reviews"
              ? " (" +
                data.reviews.filter((x) => x.status === "Pending").length +
                ")"
              : ""}
          </button>
        ))}
      </div>
      {problem && <p role="alert">{problem}</p>}
      {mode === "Orders" ? (
        <MedicineOrders onUpdate={reload} />
      ) : mode === "Reviews" ? (
        <>
          {!data.reviews.length && <p>No product reviews yet.</p>}
          {data.reviews.map((x) => (
            <article key={x._id} className="card pad">
              <strong>
                {data.items.find((y) => y._id === x.item)?.name} · ★ {x.rating}{" "}
                · {x.status}
              </strong>
              <p>{x.comment}</p>
              <div className="med-actions">
                {["Published", "Rejected"].map((status) => (
                  <button
                    key={status}
                    disabled={busy || x.status === status}
                    className={status === "Rejected" ? "outline" : ""}
                    onClick={() =>
                      change("moderate/" + x._id, {
                        status,
                        updatedAt: x.updatedAt,
                      })
                    }
                  >
                    {status === "Published" ? "Publish" : "Reject"}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </>
      ) : editing ? (
        <form
          key={editing._id || "new"}
          className="card pad med-form"
          onSubmit={submit}
        >
          <h3>{editing._id ? "Edit product" : "New product"}</h3>
          {editing.demo && (
            <small>
              This remains a demo product. Add a new listing for real inventory.
            </small>
          )}
          <label>
            Product name
            <input
              required
              name="name"
              maxLength={90}
              defaultValue={editing.name}
            />
          </label>
          <label>
            Category
            <input
              required
              list="med-types"
              name="category"
              maxLength={50}
              defaultValue={editing.category}
            />
          </label>
          <datalist id="med-types">
            {[...new Set(data.items.map((x) => x.category))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </datalist>
          <label>
            Pack size
            <input
              required
              name="pack"
              maxLength={70}
              defaultValue={editing.pack}
            />
          </label>
          <label>
            Description
            <textarea
              required
              name="description"
              maxLength={800}
              defaultValue={editing.description}
            />
          </label>
          <label>
            Price (INR)
            <input
              required
              name="price"
              type="number"
              min="1"
              max="100000"
              defaultValue={editing.price}
            />
          </label>
          <label>
            Available stock
            <input
              required
              name="stock"
              type="number"
              min="0"
              max="1000000"
              defaultValue={editing.stock}
            />
          </label>
          <label>
            Prescription
            <select name="rx" defaultValue={String(editing.rx ?? true)}>
              <option value="true">Required</option>
              <option value="false">Not required</option>
            </select>
          </label>
          <label>
            Visibility
            <select
              name="visible"
              defaultValue={String(editing.visible ?? true)}
            >
              <option value="true">Listed</option>
              <option value="false">Hidden</option>
            </select>
          </label>
          <label>
            Product photo (optional)
            <input
              type="file"
              name="file"
              accept="image/jpeg,image/png,image/webp"
            />
          </label>
          <div className="med-actions">
            <button disabled={busy}>Save product</button>
            <button
              type="button"
              className="outline"
              onClick={() => edit(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="med-actions">
            <button onClick={() => edit({ revision: data.revision })}>
              Add product
            </button>
            {data.items.some((x) => x.demo && x.visible) && (
              <button
                className="outline"
                disabled={busy}
                onClick={() => change("hide-samples", {})}
              >
                Hide demo products
              </button>
            )}
            {!data.items.length && (
              <button
                className="outline"
                disabled={busy}
                onClick={() => change("samples", {}, "POST")}
              >
                Load 9 demo products
              </button>
            )}
          </div>
          {data.items.map((x) => (
            <article className="med-row card pad" key={x._id}>
              <div>
                <strong>
                  {x.name} · {x.pack}
                </strong>
                <p>
                  {x.category} · {rupees(x.price)} · {x.stock} available{" "}
                  {x.rx ? " · Rx" : ""} {!x.visible ? " · Hidden" : ""}{" "}
                  {x.demo ? " · Demo" : ""}
                </p>
              </div>
              <button
                className="outline"
                onClick={() => {
                  edit({ ...x, revision: data.revision });
                  window.scrollTo(0, 0);
                }}
              >
                Edit
              </button>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
