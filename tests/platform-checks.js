import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
export async function platformChecks({
  guest,
  p,
  doctor,
  hospital,
  lab,
  admin,
  id,
  v,
  book,
}) {
  await guest("slots", undefined, "GET", 401);
  await guest(
    "hospitals/" + v.hospitalId + "/availability",
    undefined,
    "GET",
    401,
  );
  await p("support", undefined, "GET", 403);
  await doctor("support", { text: "Need help" });
  const room = "support?room=doctor-" + id;
  assert.equal((await admin(room)).at(-1).text, "Need help");
  await admin(room, { text: "Resolved" });
  assert.equal((await doctor("support")).at(-1).text, "Resolved");
  assert.deepEqual(await hospital(room), []);
  assert.equal((await admin("alerts")).counts.support,1);
  assert.equal((await admin("inbox"))[0].unread,1);
  await admin(room.replace("support?", "support/read?"),{ids:[(await admin(room))[0]._id]},"PUT");
  assert.equal((await admin("alerts")).counts.support,0);
  assert.equal((await doctor("alerts")).counts.support,1);
  const a=await p("alerts");
  assert.ok(a.counts.visits>0);
  await p("alerts/read",{sections:["visits"],until:a.until},"PUT");
  assert.equal((await p("alerts")).counts.visits,0);
  assert.ok((await doctor("alerts")).counts.visits>0);
  const photo = new FormData();
  photo.append(
    "file",
    new Blob([await readFile("Client-Side/public/doctor-01.webp")]),
    "profile.webp",
  );
  await p("avatar", photo);
  assert.ok((await p("me")).user.avatar);
  assert.ok((await p("avatar")).startsWith("RIFF"));
  await guest("avatar", undefined, "GET", 401);
  await p("avatar", undefined, "DELETE");
  assert.ok(!(await p("me")).user.avatar);
  if (!(await p("billing")).ready)
    await p("billing/" + v._id + "/online", { start: true }, "POST", 503);
  const bill = "billing/" + v._id;
  assert.equal(
    (await p("billing")).bills.find((b) => b._id === v._id).fee,
    v.fee,
  );
  await lab(bill + "/cash", {}, "PUT", 409);
  await p(bill + "/cash", {}, "PUT", 403);
  await doctor(bill + "/cash", {}, "PUT");
  await hospital(bill + "/cash", {}, "PUT", 409);
  assert.ok(
    (await hospital("billing")).bills.find((b) => b._id === v._id).paidAt,
  );
  await lab("visits/" + book._id, { status: "Completed" }, "PUT");
  await lab("billing/" + book._id + "/quote", { fee: 350 }, "PUT");
  await lab("billing/" + book._id + "/quote", { fee: 700 }, "PUT", 409);
  assert.equal((await admin("membership")).plan.enabled, false);
  assert.ok((await doctor("monthly")).some((row) => row.received >= v.fee));
  await doctor("membership", { enabled: true, price: 100 }, "PUT", 403);
  await admin("membership", { enabled: true, price: 100 }, "PUT");
  await doctor("monthly", undefined, "GET", 403);
  await doctor("membership", { price: 100 });
  const member = (await admin("membership")).members.find(
    (m) => m._id === "doctor-" + id,
  );
  const url = "membership/" + member._id;
  await admin(url, { decision: "Active", requested: member.requested }, "PUT");
  await doctor("monthly");
  await hospital("monthly", undefined, "GET", 403);
  await admin(url, { decision: "Revoked", requested: member.requested }, "PUT");
  await doctor("monthly", undefined, "GET", 403);
  await admin("membership", { enabled: false, price: 100 }, "PUT");
  await hospital("monthly");
}
