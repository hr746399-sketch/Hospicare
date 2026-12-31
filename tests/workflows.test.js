import { platformChecks } from "./platform-checks.js";
import { PDFDocument } from "pdf-lib";
async function sample(i) {
  const doc = await PDFDocument.create();
  doc.addPage().drawText("Test " + i);
  return new Blob([await doc.save()]);
}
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
test(
  "Seeded local workflow",
  { skip: process.env.HC_TEST !== "demo" },
  async (t) => {
    const guest = client();
    await guest("visits", undefined, "GET", 401);
    const d = await guest("directory");
    assert.equal(d.doctor[0].password, undefined);
    const [p, doctor, hospital, lab, admin] = await Promise.all(
      ["patient", "doctor", "hospital", "lab", "admin"].map(login),
    );
    await p("accounts", undefined, "GET", 403);
    const date = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const id = d.doctor.find((x) => x.name === "Dr. Meera Shah")._id;
    const slots = await p("slots?role=doctor&id=" + id + "&date=" + date);
    const b = {
      date,
      id,
      hospitalId: d.doctor.find((x) => x._id === id).hospitalId,
      time: slots[0],
      role: "doctor",
    };
    const visit = await p("book", b, "POST", 201);
    await p("consultations/"+visit._id,undefined,"GET",404);
    await p("book", b, "POST", 409);
    assert.ok(
      (await hospital("visits")).visits.some((v) => v._id === visit._id),
    );
    await doctor("visits/" + visit._id, { status: "Approved" }, "PUT");
    await p("book", { ...b, time: slots[1], replace: visit._id });
    await p("visits/" + visit._id, { status: "Cancelled" }, "PUT");
    await p("consultations/"+visit._id,undefined,"GET",404);
    const v = await p("book", b, "POST", 201);
    await doctor("visits/" + v._id, { status: "Approved" }, "PUT");
    await doctor("prescriptions", {
      id: v._id,
      medicines: [{ name: "Demo", dosage: "Sample", duration: "Demo" }],
    });
    await doctor("visits/" + v._id, { status: "Completed" }, "PUT");
    assert.ok(
      (await p("visits")).prescriptions.some((x) => x.appointmentId === v._id),
    );
    await t.test("Visit messages, unread state and prescription PDF ownership",async()=>{
      const path="consultations/"+v._id;
      const other=client("doctor");
      await other("login",{role:"doctor",email:"doctor1@example.test",password:"DemoCare!2026"});
      await other(path,undefined,"GET",404);
      await guest(path,undefined,"GET",401);
      await hospital(path,undefined,"GET",403);
      await admin(path,undefined,"GET",403);
      await p(path,{text:"   "},"POST",400);
      await p(path,{text:"Visit question"},"POST",201);
      const messages=await doctor(path);
      assert.equal(messages.rows[0].text,"Visit question");
      assert.equal((await doctor("consultations")).find(x=>x.id===v._id).unread,1);
      assert.ok((await doctor("alerts")).counts.chat>0);
      await doctor(path+"/read",{through:messages.rows[0]._id},"PUT");
      assert.equal((await doctor("alerts")).counts.chat,0);
      assert.ok((await p(path)).rows[0].readAt, "The patient sees the doctor read receipt");
      assert.equal((await doctor("consultations")).find(x=>x.id===v._id).unread,0);
      await doctor(path,{text:"Visit reply"},"POST",201);
      assert.equal((await p(path)).rows.at(-1).sender,"doctor");
      const rx=(await p("visits")).prescriptions.find(x=>x.appointmentId===v._id);
      assert.ok(rx.header.hospital && rx.header.patient && rx.header.doctor);
      const pdf="prescriptions/"+rx._id+"/pdf";
      for(const user of [doctor,p])assert.ok((await user(pdf)).startsWith("%PDF"));
      await other(pdf,undefined,"GET",404);
      await admin(pdf,undefined,"GET",403);
      await guest(pdf,undefined,"GET",401);
    });
    const l = d.lab.find((x) => x.city === "Delhi");
    const times = await p("slots?role=lab&id=" + l._id + "&date=" + date);
    const book = await p(
      "book",
      {
        role: "lab",
        id: l._id,
        date,
        time: times.at(-1),
        test: l.testsAvailable[0],
        paymentMode:"online",
      },
      "POST",
      201,
    );
    assert.equal(book.paymentMode,"online");
    await lab("visits/" + book._id, { status: "Approved" }, "PUT");
    const f = new FormData();
    f.append("id", book._id);
    f.append("name", "Sample");
    f.append("file", await sample(1), "demo.pdf");
    await lab("reports", f);
    const key = "reports/" + (await p("visits")).reports.at(-1)._id;
    await doctor(key, undefined, "GET", 403);
    assert.ok((await p(key)).startsWith("%PDF"));
    const ngo = d.ngo.find((x) => x.city === "Delhi");
    assert.equal(ngo.password, undefined);
    await p("messages", { id: ngo._id, message: "Demo volunteer interest" });
    const n = client("ngo");
    await n("login", {
      role: "ngo",
      email: ngo.email,
      password: "DemoCare!2026",
    });
    assert.ok((await n("messages")).every((x) => x.ngoId._id === ngo._id));
    await n("visits", undefined, "GET", 403);
    await p(
      "preferences",
      { need: "doctor", city: "Delhi", speciality: "Cardiology" },
      "PUT",
    );
    assert.equal((await p("me")).user.speciality, "Cardiology");
    const schedule = await p(
      "hospitals/" + b.hospitalId + "/availability?date=" + date,
    );
    assert.ok(!schedule[id].includes(b.time));
    await t.test("Private chat, profile, billing, subscription and report gates",async()=>platformChecks({guest,p,doctor,hospital,lab,admin,id,v,book}));
    assert.ok(
      Object.keys(schedule).every(
        (k) => d.doctor.find((x) => x._id === k).hospitalId === b.hospitalId,
      ),
    );
    await p(
      "book",
      { ...b, hospitalId: d.hospital.find((x) => x._id !== b.hospitalId)._id },
      "POST",
      409,
    );
  },
);
test(
  "Verification and hospital affiliation",
  { skip: !process.env.HC_DEMO_LOG },
  async () => {
    const { readFile } = await import("node:fs/promises");
    const admin = await login("admin"),
      hospital = await login("hospital"),
      guest = client();
    const d = await guest("directory");
    const h = d.hospital.find((h) => h.city === "Delhi");
    for (const role of ["patient", "doctor", "hospital", "lab", "ngo"]) {
      const request = client(role),
        email = role + Date.now() + "@example.test",
        password = "Example1234!";
      const info = {
        role,
        email,
        password,
        name: "Sample applicant",
        phone: "9999999999",
        registrationNumber: "EX" + Date.now(),
        address: "Demo Road",
        state: "Delhi",
        city: "Test",
        about: "Test NGO",
        ngoType:"orphanage",
        hospitalType: "Clinic",
        contactPersonName: "Manager",
        latitude: 24,
        longitude: 71,
        testsAvailable: "Example",
        hospitalId: h._id,
        experience: 7,
        consultationFee: 490,
        speciality: "Test speciality",
        qualification: "Example",
      };
      await request("register", info);
      await request("login", { role, email, password });
      const id = (await request("me")).user._id;
      if(role==="ngo") assert.equal((await request("me")).user.ngoType,"orphanage");
      const path = "accounts/" + role + "/" + id;
      await request("visits", undefined, "GET", 403);
      await admin(
        path,
        { status: "Approved", note: "Missing evidence" },
        "PUT",
        409,
      );
      await request("verification/send", {});
      const line = (await readFile(process.env.HC_DEMO_LOG, "utf8"))
        .split("\n")
        .find((s) => s.includes(email));
      await request("verification/confirm", { code: line.split(" ").at(-1) });
      const { required } = await request("verification");
      async function files() {
        const f = new FormData();
        f.append("consent", "yes");
        for (const i of required.keys())
          f.append("proof", await sample(i), "demo.pdf");
        return f;
      }
      await request("verification", await files());
      if (role === "patient") {
        await admin(path, { status: "Rejected", note: "Resubmit" }, "PUT");
        assert.equal((await request("verification")).reviewNote, "Resubmit");
        await request("verification", await files());
      }
      const { submission } = await request("verification");
      const decision = {
        status: "Approved",
        submission,
        reviewed: true,
        note: "Reviewed test fixtures",
      };
      await admin(path, decision, "PUT", 409);
      for (const [i] of required.entries()) {
        const url = "evidence/" + role + "/" + id + "/" + submission + "/" + i;
        await request(url, undefined, "GET", 403);
        assert.ok((await admin(url)).startsWith("%PDF"));
      }
      if (role === "doctor") {
        await admin(path, decision, "PUT", 409);
        await hospital("affiliation/" + id, { confirm: true }, "PUT");
      }
      await admin(path, decision, "PUT");
      await admin(
        "evidence/" + role + "/" + id + "/" + submission + "/0",
        undefined,
        "GET",
        404,
      );
      if (role !== "patient")
        assert.ok((await guest("directory"))[role].some((x) => x._id === id));
      else await request("visits");
    }
  },
);

test("Isolated portal sign-in and public galleries", {skip:process.env.HC_TEST!=="demo"},async(t)=>{
  const guest=client(), portal=client("doctor");
  await guest("login",{role:"doctor"},"POST",403);
  await guest("register",{role:"hospital"},"POST",403);
  await portal("login",{role:"patient"},"POST",403);
  const patient=await login("patient"), doctor=await login("doctor");
  await patient("gallery",{},"POST",403);
  await doctor("gallery",{},"POST",400);
  const {readFile}=await import("node:fs/promises");
  const bytes=await readFile("Client-Side/public/doctor-01.webp");
  const other=await login("hospital");
  for(const role of ["ngo","lab","hospital","doctor"]){
    const owner=client(role);
    await owner("login",{role,email:(role==="ngo"?"help0":role)+"@example.test",password:"DemoCare!2026"});
    const id=(await owner("me")).user._id;
    const list=async()=> (await guest("directory"))[role].find(x=>x._id===id).gallery;
    const files=[];
    for(let i=0;i<2;i++){
      const f=new FormData(); f.append("file",new Blob([bytes]),"demo.webp");
      files.push((await owner("gallery",f,"POST",201)).file);
    }
    assert.deepEqual(await list(),files);
    if(role==="ngo")await t.test("NGO categories, cover replacement, deletion and independent gallery",async()=>{
      const listing=async()=> (await guest("directory")).ngo.find(x=>x._id===id);
      const user=(await owner("me")).user;
      const profile={phone:user.phone,name:user.name};
      assert.equal((await listing()).ngoType,"general");
      await owner("profile",{...profile,ngoType:"invalid"},"PUT",400);
      for(const ngoType of ["orphanage","old-age-home","general"]){
        await owner("profile",{...profile,ngoType},"PUT");
        assert.equal((await listing()).ngoType,ngoType);
      }
      await patient("photo",{},"POST",403);
      let old="";
      for(let n=0;n<2;n++){
        const f=new FormData(); f.append("file",new Blob([bytes]),"demo.webp");
        await owner("photo",f);
        const photo=(await listing()).ngoImage;
        assert.match(photo,/^[a-f0-9]{48}\.webp$/);
        const path="photo/ngo/"+id+"/"+photo;
        assert.ok((await guest(path)).startsWith("RIFF"));
        if(old)await guest(old,undefined,"GET",403);
        old=path;
      }
      await owner("photo",undefined,"DELETE");
      await guest(old,undefined,"GET",403);
      assert.equal((await listing()).ngoImage,undefined);
      assert.deepEqual(await list(),files);
    });
    for(const file of files){
      const url="gallery/"+role+"/"+id+"/"+file;
      assert.ok((await guest(url)).startsWith("RIFF"));
      if(role!=="hospital")await other("gallery/"+file,undefined,"DELETE",404);
      await owner("gallery/"+file,undefined,"DELETE");
      await guest(url,undefined,"GET",404);
    }
    assert.deepEqual(await list(),[]);
  }
});
