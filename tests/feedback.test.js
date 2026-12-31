import test from "node:test";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:5000/api/";
function client(role = "patient") {
  const prefix = role === "patient" ? "" : role === "admin" ? "admin/" : "provider/";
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
const login = async (role) => {
  const request = client(role);
  await request("login", {
    role,
    email: role + "@example.test",
    password: "DemoCare!2026",
  });
  assert.equal((await request("me")).role, role);
  return request;
};

test("Moderated patient feedback for all listing types", { skip: process.env.HC_TEST !== "demo" }, async () => {
  const guest = client(), p = await login("patient"), admin = await login("admin");
  const d = await guest("directory");
  await p("moderation", undefined, "GET", 403);
  for (const role of ["doctor","hospital","lab","ngo"]) {
    const id = d[role][0]._id, path = "feedback/" + role + "/" + id;
    const fav="favourites/"+role+"/"+id;
    await guest(fav,{saved:true},"PUT",401);
    await admin(fav,{saved:true},"PUT",403);
    await p(fav,{saved:true},"PUT");
    await p(fav,{saved:true},"PUT");
    assert.deepEqual((await p("me")).user.favourites,[role+":"+id]);
    await p(fav,{saved:false},"PUT");
    assert.deepEqual((await p("me")).user.favourites,[]);
    const rating=async()=>(await guest("directory"))[role].find(x=>x._id===id).rating;
    const review = { rating: 4, comment: "Friendly team" };
    await guest(path, review, "PUT", 401);
    await p(path, { ...review, rating: 6 }, "PUT", 400);
    await p(path, { ...review, comment: " " }, "PUT", 400);
    await p(path, review, "PUT");
    assert.equal((await guest(path)).count, 0);
    assert.equal((await p(path + "/mine")).status, "Pending");
    const row = (await admin("moderation")).find(x => x.listing === id);
    const action = "moderation/" + row._id;
    const decision = { revision: row.revision, status: "Published" };
    await p(action, decision, "PUT", 403);
    await admin(action, decision, "PUT");
    assert.deepEqual(await rating(),{average:4,count:1});
    const result = await guest(path);
    assert.equal(result.average, 4);
    assert.equal(result.count, 1);
    assert.deepEqual(Object.keys(result.rows[0]).sort(), ["_id","comment","rating","updatedAt"]);
    await p(path, { ...review, rating: 5 }, "PUT");
    assert.equal((await guest(path)).count, 0);
    assert.equal((await rating()).count,0);
    assert.ok((await admin("alerts")).counts.feedback>0);
    await admin(action, decision, "PUT", 409);
    const edited = (await admin("moderation")).find(x => x._id === row._id);
    await admin(action, { revision: edited.revision, status: "Rejected" }, "PUT");
    assert.equal((await p(path + "/mine")).status, "Rejected");
    assert.equal((await guest(path)).count, 0);
  }
});
