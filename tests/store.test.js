import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:5000/api/";
function client(role = "patient") {
  const prefix =
    role === "patient" ? "" : role === "admin" ? "admin/" : "provider/";
  let cookie = "";
  return async (route, b, method = b ? "POST" : "GET", code = 200) => {
    const file = b instanceof FormData;
    const res = await fetch(base + prefix + route, {
      method,
      headers: {
        cookie,
        "X-HospiCare": "1",
        ...(!file ? { "Content-Type": "application/json" } : {}),
      },
      body: file ? b : JSON.stringify(b),
    });
    if (res.headers.has("set-cookie"))
      cookie = res.headers.get("set-cookie").split(";")[0];
    const value = res.headers.get("content-type")?.includes("json")
      ? await res.json()
      : await res.text();
    assert.equal(
      res.status,
      code,
      route + " " + JSON.stringify(value).slice(0, 120),
    );
    return value;
  };
}
test(
  "Meds Store access, stock, orders, ratings and prescription approval",
  { skip: process.env.HC_TEST !== "demo" },
  async () => {
    const g = client(),
      p = client(),
      a = client("admin"),
      d = client("doctor");
    for (const [req, role] of [
      [a, "admin"],
      [p, "patient"],
      [d, "doctor"],
    ])
      await req("login", {
        role,
        email: role + "@example.test",
        password: "DemoCare!2026",
      });
    const state = "store/enabled",
      cart = "store/basket",
      orders = "store/orders",
      manage = "store/manage";
    assert.deepEqual(await g("store"), { enabled: false });
    await p(state, { enabled: true }, "PUT", 403);
    await d(manage, undefined, "GET", 403);
    await p(cart, undefined, "GET", 409);
    await a("store/samples", {});
    await a(state, { enabled: true }, "PUT");
    const items = (await g("store")).items;
    assert.equal(items.length, 9);
    const { price, _id: id, stock } = items[0];
    const rev = "store/reviews/" + id;
    await g(cart, { id, qty: 1 }, "PUT", 401);
    await p(rev, { rating: 5, comment: "nice" }, "PUT", 403);
    await p(cart, { id, saved: true }, "PUT");
    assert.deepEqual((await p(cart)).wishlist, [id]);
    await p(cart, { id, qty: stock + 1 }, "PUT", 409);
    await p(cart, { id, qty: 2 }, "PUT");
    const b = {
      token: (await p(cart)).token,
      total: price * 2,
      method: "COD",
      name: "Demo",
      phone: "9000000001",
      address: "Test lane",
      pin: "110001",
    };
    await p(orders, { ...b, total: 1 }, "POST", 409);
    await a(state, { enabled: false }, "PUT");
    await p(orders, b, "POST", 409);
    await a(state, { enabled: true }, "PUT");
    const item = orders + "/" + (await p(orders, b, "POST", 201)).id;
    await p(orders, b, "POST", 409);
    assert.equal((await g("store")).items[0].stock, stock - 2);
    await p(item, { status: "Delivered" }, "PUT", 403);
    await a(item, { status: "Delivered" }, "PUT", 409);
    for (const status of ["Packed", "Shipped", "Delivered"])
      await a(item, { status }, "PUT");
    assert.ok((await p(orders))[0].paidAt);
    await p(rev, { rating: 4, comment: "Secure packaging" }, "PUT");
    assert.equal((await g("store")).reviews.length, 0);
    const review = (await a(manage)).reviews[0];
    await a(
      "store/moderate/" + review._id,
      { status: "Published", updatedAt: review.updatedAt },
      "PUT",
    );
    assert.equal((await g("store")).reviews[0].rating, 4);
    const rx = items.find((x) => x.rx);
    await p(cart, { id: rx._id, qty: 1 }, "PUT");
    const payload = { ...b, total: rx.price, token: (await p(cart)).token };
    await p(orders, payload, "POST", 400);
    const f = new FormData();
    for (const [k, v] of Object.entries(payload)) f.set(k, v);
    f.append(
      "file",
      new Blob([await readFile("Client-Side/public/hospital01.jpg")]),
      "sample.jpg",
    );
    const url = orders + "/" + (await p(orders, f, "POST", 201)).id;
    await g(url + "/proof", undefined, "GET", 401);
    await d(url + "/proof", undefined, "GET", 403);
    await a(url + "/proof");
    await a(url, { status: "Packed" }, "PUT", 409);
    await a(url, { status: "Placed" }, "PUT");
    await p(url, { status: "Cancelled" }, "PUT");
    await p(url, { status: "Cancelled" }, "PUT", 409);
    assert.equal((await g("store")).items.find((x) => x.rx).stock, rx.stock);
    const fresh = {
      name: "Test supply",
      price: 55,
      stock: 4,
      category: "Care",
      pack: "1 box",
      description: "Test only",
      rx: false,
      visible: true,
      revision: (await a(manage)).revision,
    };
    await a("store/items", fresh);
    await a("store/items", fresh, "POST", 409);
    const changed = await a(manage);
    await a("store/items", {
      ...fresh,
      id: changed.items.at(-1)._id,
      revision: changed.revision,
      visible: false,
    });
    assert.equal((await g("store")).items.length, 9);
    await a("store/hide-samples",{},"PUT");
    assert.equal((await g("store")).items.length,0);
    await a(state, { enabled: false }, "PUT");
    assert.equal((await p(orders)).length, 2);
  },
);
