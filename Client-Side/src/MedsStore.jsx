import { useEffect, useState } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import {
  Heart,
  ShoppingCart,
  Search,
  Pill,
  Package,
  Star,
  Store,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { api, useApp } from "./shared";
import { MedicineOrders, rupees, useShopData } from "./MedicineOrders";

function Art({ item }) {
  return (
    <div className={"med-art tone" + (item.category.charCodeAt(0) % 4)}>
      {item.photo ? (
        <img
          loading="lazy"
          src={"/api/store/photo/" + item.photo}
          alt={item.name}
        />
      ) : (
        <div className="med-box">
          <Pill size={24} />
          <strong>{item.name}</strong>
          <small>{item.pack}</small>
        </div>
      )}
    </div>
  );
}
const available = (me) =>
  me?.role === "patient" &&
  me.user.reviewPassed &&
  me.user.approvalStatus === "Approved";
export function MedsStore() {
  const { me, show, nav } = useApp(),
    loc = useLocation(),
    page = useParams()["*"] || "home";
  const { data, error, reload } = useShopData("store");
  const [bag, setBag] = useState(),
    [bagError, fail] = useState(""),
    [busy, lock] = useState(false);
  const [q, search] = useState(""),
    [category, select] = useState("All"),
    [sort, order] = useState("Featured");
  const signed = available(me);
  async function refresh() {
    try {
      setBag(await api("store/basket"));
      fail("");
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    if (data?.enabled && signed) refresh();
    if (!data?.enabled) setBag(null);
  }, [data, signed]);
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) reload();
    }, 20000);
    return () => clearInterval(id);
  }, []);
  function login() {
    if (!signed) {
      nav(
        me
          ? "/dashboard"
          : "/login?next=" +
              encodeURIComponent(
                loc.pathname === "/meds" ? "/meds/" : loc.pathname,
              ),
      );
      return false;
    }
    return true;
  }
  async function run(task) {
    if (!login() || busy) return;
    lock(true);
    try {
      await task();
      await refresh();
    } catch (e) {
      show(e.message);
      reload();
      throw e;
    } finally {
      lock(false);
    }
  }
  if (error)
    return (
      <div className="wrap page">
        <p role="alert">{error}</p>
        <button onClick={reload}>Retry</button>
      </div>
    );
  if (!data) return <div className="wrap page">Loading Meds Store…</div>;
  if (!data.enabled)
    return (
      <div className="wrap page med med-empty">
        <Store size={42} />
        <h2>Store not available</h2>
        <p>The Meds Store is currently closed.</p>
        {signed && <Link to="/dashboard/store">View my existing orders</Link>}
        <button className="outline" onClick={reload}>
          Check again
        </button>
      </div>
    );
  const items = data.items,
    cart = bag?.cart || [],
    wishlist = (bag?.wishlist || []).filter((key) =>
      items.some((x) => x._id === key),
    ),
    count = cart.reduce((n, x) => n + x.qty, 0);
  const find = (id) => items.find((x) => x._id === id);
  const comments = (x) => data.reviews.filter((v) => v.item === x._id);
  const score = (x) => {
    const a = comments(x);
    return a.reduce((n, v) => n + v.rating, 0) / (a.length || 1);
  };
  const change = (b) =>
    run(() => api("store/basket", b, "PUT")).catch(() => {});
  function heart(x) {
    const active = wishlist.includes(x._id);
    return (
      <button
        className="med-heart"
        disabled={busy}
        aria-pressed={active}
        aria-label={
          (active ? "Remove from wishlist " : "Save to wishlist ") + x.name
        }
        onClick={() => change({ id: x._id, saved: !active })}
      >
        <Heart size={20} fill={active ? "currentColor" : "none"} />
      </button>
    );
  }
  function quantity(x) {
    const id = x._id,
      qty = cart.find((c) => c.id === id)?.qty || 0;
    return qty ? (
      <div className="med-step">
        <button
          aria-label={"Decrease " + x.name}
          disabled={busy}
          onClick={() => change({ id, qty: Math.min(x.stock, qty - 1) })}
        >
          {qty === 1 || !x.stock ? <Trash2 size={16} /> : <Minus size={16} />}
        </button>
        <b>{qty}</b>
        <button
          aria-label={"Increase " + x.name}
          disabled={busy || qty >= Math.min(99, x.stock)}
          onClick={() => change({ id, qty: qty + 1 })}
        >
          <Plus size={16} />
        </button>
      </div>
    ) : (
      <button
        disabled={busy || !x.stock}
        onClick={() => change({ id, qty: 1 })}
      >
        {x.stock ? "Add to cart" : "Out of stock"}
      </button>
    );
  }
  function info(x) {
    return (
      <>
        <small>
          {x.category}
          {x.demo ? " · Demo" : ""}
        </small>
        <h3>{x.name}</h3>
        <p>
          {x.pack} {x.rx && <strong> · Prescription required</strong>}
        </p>
        <span className="med-stars">
          <Star size={16} fill="currentColor" />
          {comments(x).length
            ? score(x).toFixed(1) + " (" + comments(x).length + ")"
            : "No reviews yet"}
        </span>
      </>
    );
  }
  function cards(list) {
    return !list.length ? (
      <p>No products to show.</p>
    ) : (
      <div className="med-grid">
        {list.map((x) => (
          <article key={x._id} className="card med-card">
            <Link to={"/meds/item/" + x._id}>
              <Art item={x} />
              <div className="med-text">{info(x)}</div>
            </Link>
            {heart(x)}
            <div className="med-row med-bottom">
              <b>{rupees(x.price)}</b>
              {quantity(x)}
            </div>
          </article>
        ))}
      </div>
    );
  }
  const query = q.trim().toLowerCase();
  const keys = (x) => (x.name + " " + x.category + " " + x.pack).toLowerCase();
  const matching = items.filter(
    (x) =>
      (category === "All" || category === x.category) &&
      keys(x).includes(query),
  );
  if (sort === "Lowest price") matching.sort((a, b) => a.price - b.price);
  if (sort === "Top rated") matching.sort((a, b) => score(b) - score(a));
  const related = !query
    ? []
    : items
        .filter(
          (x) =>
            !matching.includes(x) &&
            (category === "All" || x.category === category) &&
            (matching.some((m) => m.category === x.category) ||
              query
                .split(/\s+/)
                .some((t) => t.length > 1 && keys(x).includes(t))),
        )
        .slice(0, 4);
  const home = (
    <>
      <div className="med-banner">
        <div>
          <small>HOSPICARE / MEDS STORE</small>
          <h1>Find your essentials</h1>
          <p>Search by product name, pack or category.</p>
        </div>
        <label>
          <Search size={20} />
          <input
            aria-label="Search medicines"
            type="search"
            placeholder="Search medicines and more"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <div className="med-actions med-cats">
        {["All", ...new Set(items.map((x) => x.category))].map((k) => (
          <button
            key={k}
            aria-pressed={category === k}
            className={category === k ? "" : "outline"}
            onClick={() => select(k)}
          >
            {k}
          </button>
        ))}
      </div>
      <div className="med-row">
        <h2>
          {query ? "Search results" : "All products"} ({matching.length})
        </h2>
        <select
          aria-label="Sort products"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Featured", "Lowest price", "Top rated"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      {cards(matching)}
      {query && related.length > 0 && (
        <>
          <h2>Suggested for your search</h2>
          <p>
            Related by name or category. Check with your pharmacist before
            substituting a medicine.
          </p>
          {cards(related)}
        </>
      )}
    </>
  );
  function details(x) {
    if (!x) return <p>Product unavailable.</p>;
    const mine = bag?.mine?.find((v) => v.item === x._id);
    return (
      <>
        <div className="med-detail card">
          <Art item={x} />
          <div className="pad">
            {info(x)}
            <p>{x.description}</p>
            <strong>{x.stock ? x.stock + " in stock" : "Out of stock"}</strong>
            <div className="med-actions">
              <h2>{rupees(x.price)}</h2>
              {quantity(x)}
              {heart(x)}
            </div>
          </div>
        </div>
        <h2>Verified buyer reviews</h2>
        {comments(x).map((r, i) => (
          <article key={i} className="card pad">
            <b>
              <Star size={16} fill="#e68d00" color="#e68d00" /> {r.rating}/5
            </b>
            <p>{r.comment}</p>
          </article>
        ))}
        {!comments(x).length && <p>No published reviews yet.</p>}
        {signed && (
          <form
            key={mine?.updatedAt || x._id}
            className="card pad med-form"
            onSubmit={(e) => {
              e.preventDefault();
              const b = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                await api(
                  "store/reviews/" + x._id,
                  { ...b, rating: Number(b.rating) },
                  "PUT",
                );
                show("Review submitted for moderation.");
                reload();
              }).catch(() => {});
            }}
          >
            <h3>
              {mine ? "Your review · " + mine.status : "Review this product"}
            </h3>
            <small>
              Available after delivery. Keep your personal and medical details
              private.
            </small>
            <label>
              Rating
              <select name="rating" defaultValue={mine?.rating || 5}>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} stars
                  </option>
                ))}
              </select>
            </label>
            <label>
              Review
              <textarea
                name="comment"
                maxLength={600}
                required
                defaultValue={mine?.comment}
              />
            </label>
            <button disabled={busy}>Submit review</button>
          </form>
        )}
        {items.some((y) => y.category === x.category && y !== x) && (
          <>
            <h2>More in {x.category}</h2>
            {cards(items.filter((y) => y.category === x.category && y !== x))}
          </>
        )}
      </>
    );
  }
  const total = cart.reduce((n, c) => n + (find(c.id)?.price || 0) * c.qty, 0);
  const invalid = cart.some((c) => !find(c.id) || find(c.id).stock < c.qty);
  const content =
    page === "home" ? (
      home
    ) : page.startsWith("item/") ? (
      details(find(page.slice(5)))
    ) : !signed ? (
      <button onClick={login}>Sign in as a verified patient</button>
    ) : page === "wishlist" ? (
      <>
        <h2>My wishlist</h2>
        {cards(items.filter((x) => wishlist.includes(x._id)))}
      </>
    ) : page === "orders" ? (
      <MedicineOrders onUpdate={reload} />
    ) : page === "cart" ? (
      <>
        <h2>My cart</h2>
        {!cart.length ? (
          <p>Your cart is empty.</p>
        ) : (
          <div className="med-checkout">
            <div>
              {cart.map((c) => {
                const x = find(c.id);
                return (
                  <div key={c.id} className="med-row med-line">
                    {x ? (
                      <>
                        <div>
                          <strong>{x.name}</strong>
                          <p>
                            {x.pack} · {rupees(x.price)} each
                          </p>
                        </div>
                        {quantity(x)}
                        <b>{rupees(c.qty * x.price)}</b>
                      </>
                    ) : (
                      <button onClick={() => change({ id: c.id, qty: 0 })}>
                        Remove unavailable product
                      </button>
                    )}
                  </div>
                );
              })}
              <h3>Total · {rupees(total)}</h3>
              {invalid && (
                <p role="alert">
                  Stock changed. Reduce or remove unavailable items.
                </p>
              )}
            </div>
            {!invalid && (
              <Checkout
                key={bag.token}
                {...{ data, bag, find, total, busy, run, reload }}
              />
            )}
          </div>
        )}
      </>
    ) : (
      home
    );
  return (
    <div className="wrap page med">
      <div className="med-row med-head">
        <Link
          to="/meds"
          onClick={() => {
            search("");
            select("All");
          }}
        >
          <ShoppingBag /> Meds Store
        </Link>
        <div className="med-actions">
          {[
            ["wishlist", Heart, "Wishlist", wishlist.length],
            ["cart", ShoppingCart, "Cart", count],
            ["orders", Package, "Orders", 0],
          ].map(([path, Icon, name, n]) => (
            <Link
              key={path}
              to={"/meds/" + path}
              onClick={(e) => {
                if (!signed) {
                  e.preventDefault();
                  login();
                }
              }}
              className={page === path ? "active" : ""}
            >
              <Icon size={18} />
              {name}
              {n > 0 && <b>{n}</b>}
            </Link>
          ))}
        </div>
      </div>
      {data.items.some((x) => x.demo) && (
        <small>Demo products are fictional. Use test details only.</small>
      )}
      {bagError && (
        <p role="alert">
          {bagError} <button onClick={refresh}>Retry</button>
        </p>
      )}
      {content}
    </div>
  );
}
function Checkout({ data, bag, find, total, busy, run, reload }) {
  const {
    me: { user },
    nav,
    show,
  } = useApp();
  const [error, fail] = useState("");
  const rx = bag.cart.some((c) => find(c.id)?.rx),
    demo = bag.cart.some((c) => find(c.id)?.demo);
  const online = data.ready && (data.test || !demo);
  function order(e) {
    e.preventDefault();
    const b = new FormData(e.currentTarget);
    b.set("token", bag.token);
    b.set("total", total);
    fail("");
    run(async () => {
      const result = await api("store/orders", b);
      nav("/meds/orders");
      reload();
      show(rx ? "Submitted for prescription review." : "Order placed.");
      if (b.get("method") === "Online" && !rx) {
        const pay = await api("store/orders/" + result.id + "/pay", {
          start: true,
        });
        if (pay.url) window.location.assign(pay.url);
      }
    }).catch((e) => fail(e.message));
  }
  return (
    <form className="card pad med-form" onSubmit={order}>
      <h3>Delivery & payment</h3>
      <label>
        Full name
        <input
          name="name"
          autoComplete="name"
          defaultValue={user.fullName}
          maxLength={100}
          required
        />
      </label>
      <label>
        Mobile number
        <input
          name="phone"
          type="tel"
          defaultValue={user.phone}
          maxLength={18}
          required
        />
      </label>
      <label>
        Delivery address
        <textarea
          name="address"
          placeholder="House, street, city and state"
          autoComplete="street-address"
          required
          maxLength={400}
        />
      </label>
      <label>
        PIN code
        <input
          name="pin"
          inputMode="numeric"
          pattern="[1-9][0-9]{5}"
          autoComplete="postal-code"
          required
        />
      </label>
      {rx && (
        <label>
          Prescription photo required
          <input
            type="file"
            name="file"
            accept="image/jpeg,image/png,image/webp"
            required
          />
          <small>
            JPG, PNG or WebP up to 4 MB. Await pharmacist approval before
            payment or dispatch.
          </small>
        </label>
      )}
      <label>
        Payment method
        <select name="method">
          <option value="COD">Cash on delivery</option>
          <option disabled={!online} value="Online">
            Razorpay {online ? (data.test ? "(test)" : "") : "(unavailable)"}
          </option>
        </select>
      </label>
      {demo && <small>Demo order only. No real delivery.</small>}
      <button disabled={busy}>
        {busy ? "Placing order…" : "Place order · " + rupees(total)}
        <ArrowRight size={18} />
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
