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
  "Organisation posts, visitor privacy and visit decisions",
  { skip: process.env.HC_TEST !== "demo" },
  async () => {
    const guest = client(),
      p = client(),
      a = client("ngo"),
      b = client("ngo");
    for (const [req, role, email] of [
      [p, "patient", "patient"],
      [a, "ngo", "help0"],
      [b, "ngo", "help1"],
    ]) {
      await req("login", {
        role,
        email: email + "@example.test",
        password: "DemoCare!2026",
      });
    }
    const ngoId = (await a("me")).user._id,
      path = "organisations/" + ngoId + "/posts";
    const draft = {
      category: "Facility",
      title: "Library",
      content: "Open daily",
      published: false,
    };
    const post = await a("posts", draft, "POST", 201),
      url = "posts/" + post._id;
    assert.deepEqual(await guest(path), []);
    assert.deepEqual(await b("posts"), []);
    await b(url, draft, "PUT", 404);
    await b(url, undefined, "DELETE", 404);
    await p("posts", draft, "POST", 403);
    await a(url, { ...draft, photo: "elsewhere" }, "PUT", 400);
    await a(
      url,
      { ...draft, published: true, category: "Program", title: "Book club" },
      "PUT",
    );
    assert.equal((await guest(path))[0].title, "Book club");
    await a(url, draft, "PUT");
    assert.deepEqual(await guest(path), []);
    await a(url, undefined, "DELETE");
    assert.deepEqual(await a("posts"), []);
    const originalGallery = (await a("me")).user.gallery;
    const upload = async (name, published = false) => {
      const form = new FormData();
      for (const [key, value] of Object.entries({ ...draft, published }))
        form.set(key, String(value));
      form.set(
        "cover",
        new Blob([
          name ? await readFile("Client-Side/public/" + name) : "broken image",
        ]),
        name || "invalid.jpg",
      );
      return form;
    };
    const article = await a(
      "posts",
      await upload("hospital01.jpg"),
      "POST",
      201,
    );
    const route = "posts/" + article._id;
    const priv = route + "/cover/" + article.cover;
    const pub = "organisations/" + ngoId + "/" + priv;
    await a(priv);
    await b(priv, undefined, "GET", 404);
    await guest(pub, undefined, "GET", 404);
    await a(route, await upload(null), "PUT", 400);
    await a(route, { ...draft, published: true }, "PUT");
    await guest(pub);
    const fresh = await a(route, await upload("hospital04.webp", true), "PUT");
    assert.notEqual(fresh.cover, article.cover);
    await guest(pub, undefined, "GET", 404);
    const current = path + "/" + article._id + "/cover/" + fresh.cover;
    await guest(current);
    await a(route, { ...draft, published: true, removeCover: true }, "PUT");
    await guest(current, undefined, "GET", 404);
    assert.deepEqual((await a("me")).user.gallery, originalGallery);
    await a(route, undefined, "DELETE");
    const v = "community-visits",
      data = {
        ngoId,
        name: "Demo Visitor",
        contact: "visitor@example.test",
        date: "10-10-2090",
      };
    await guest(v, data, "POST", 401);
    await guest(v, undefined, "GET", 401);
    for (const x of [
      { date: "31-02-2090" },
      { date: "01-01-2000" },
      { contact: "xyz" },
    ])
      await p(v, { ...data, ...x }, "POST", 400);
    await p(v, data, "POST", 201);
    await p(v, data, "POST", 409);
    assert.equal((await a("alerts")).counts.outreach, 1);
    assert.deepEqual(await b(v), []);
    const row = (await a(v))[0];
    assert.equal(row.contact, data.contact);
    const action = v + "/" + row._id;
    await b(action, { status: "Confirmed" }, "PUT", 409);
    await p(action, { status: "Confirmed" }, "PUT", 400);
    await a(action, { status: "Confirmed" }, "PUT");
    assert.equal((await p(v))[0].status, "Confirmed");
    assert.equal((await a("alerts")).counts.outreach, 0);
    const alerts = await p("alerts");
    assert.equal(alerts.counts.outreach, 1);
    await p(
      "alerts/read",
      { sections: ["outreach"], until: alerts.until },
      "PUT",
    );
    assert.equal((await p("alerts")).counts.outreach, 0);
    await p(action, { status: "Cancelled" }, "PUT");
    await p(v, { ...data, contact: "+91 98765 43210" }, "POST", 201);
    await a(v + "/" + (await a(v))[0]._id, { status: "Declined" }, "PUT");
    assert.equal((await p(v))[0].status, "Declined");
  },
);
