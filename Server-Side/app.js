import {medicineStore} from "./store.js";
import {outreach} from "./outreach.js";
import {alerts} from "./alerts.js";
import { ngoTypes } from "../ngo-types.js";
import { consultation, letterhead } from "./consultation.js";
import { features } from "./features.js";
import { feedback, Feedback } from "./feedback.js";
import { gallery } from "./gallery.js";
import { readablePdf } from "./pdf.js";
import { verification } from "./verification.js";
import { extras, googleEnabled } from "./extras.js";
import {
  accounts,
  entities,
  Appointment,
  Report,
  Prescription,
  Notice,
  Message,
  connect,
  uri,
  names,
  slots,
  days,
} from "./data.js";
import express from "express";
import session from "express-session";
import { MongoStore } from "connect-mongo";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import { randomBytes, randomInt } from "node:crypto";
import mailer from "nodemailer";
import multer from "multer";

import {saveFile,sendFile} from "./files.js";
import mongoose from "mongoose";
const { doctor: Doctor, hospital: Hospital, lab: Lab } = accounts;
const prod = process.env.HC_FUNCTION === "yes" || process.env.NODE_ENV === "production";
const app = express(),
  api = express.Router();
const port = Number(process.env.PORT || 5000);
if (
  prod &&
  (!process.env.MONGO_URI ||
    !process.env.SESSION_SECRET ||
    process.env.SESSION_SECRET.length < 32)
)
  throw Error("Set MONGO_URI and a strong SESSION_SECRET");
const portals = {patient:["patient"], provider:["doctor","hospital","lab","ngo"], admin:["admin"]};
const sessions = {};
const cookieName = portal => portal === "patient" ? "hc.sid" : "hc." + portal;
export async function initialize(){
await connect();
if (prod && (await accounts.admin.exists({ email: "admin@example.test" })))
  throw Error("Use a fresh production database without demo accounts");
  const store = MongoStore.create({ client: mongoose.connection.getClient() });
  for (const portal of Object.keys(portals)) sessions[portal] = session({
    name: cookieName(portal),
    secret: process.env.SESSION_SECRET || randomBytes(48).toString("hex"),
    resave: false,
    saveUninitialized: false,
    store,
    cookie: { secure: prod, httpOnly: true, sameSite: "lax", maxAge: 86400000 },
  });
}
export {app};
if (prod) app.set("trust proxy", 1);
app.use(
  helmet({
    strictTransportSecurity: prod ? undefined : false,
    contentSecurityPolicy: prod ? undefined : false,
  }),
);
for (const portal of ["provider", "admin", "patient"]) {
  app.use(portal === "patient" ? "/api" : "/api/" + portal, (req,res,next) => {
    req.portal = portal;
    // All OAuth flows use the same registered callback URL.
    if (req.path === "/google/callback") {
      const key = String(req.query.state).split(".")[0];
      if (Object.hasOwn(portals,key)) req.portal = key;
    }
    next();
  }, api);
}
api.use(
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET" && req.get("X-HospiCare") !== "1")
      return res.sendStatus(403);
    next();
  },
  express.json({ limit: "100kb" }),
  (req,res,next)=>sessions[req.portal](req,res,next),
);
api.post(["/login","/register","/forgot","/reset"], (req,res,next) => {
  check(portals[req.portal].includes(req.body?.role), "Invalid account type.");
  next();
});
api.get("/google", (req,res,next) => {
  check(portals[req.portal].includes(req.query.role), "Invalid account type.");
  next();
});
api.get("/health",(req,res)=>res.json({ok:true,database:mongoose.connection.readyState===1}))
function check(ok, message = "Access denied", status = 403) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function field(v, max = 160) {
  check(
    typeof v === "string" && v.trim() && v.length <= max,
    "Please check the required fields.",
    400,
  );
  return v.trim();
}
function organisationType(value) {
  check(typeof value==="string" && Object.hasOwn(ngoTypes,value),"Choose a valid organisation type.",400);
  return value;
}
function optional(v, max = 1000) {
  return v ? field(v, max) : "";
}
function emailOf(v) {
  const e = field(v).toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e), "Enter a valid email.", 400);
  return e;
}
function phoneOf(v) {
  check(
    /^\+?[0-9]{10,15}$/.test(field(v)),
    "Use 10 to 15 digits for phone.",
    400,
  );
  return v;
}
function passwordOf(v) {
  check(
    typeof v === "string" &&
      v.length >= 10 &&
      Buffer.byteLength(v) <= 72 &&
      /[A-Z]/.test(v) &&
      /[a-z]/.test(v) &&
      /\d/.test(v),
    "Use 10–72 characters with uppercase, lowercase and a number.",
    400,
  );
  return v;
}
function number(v) {
  check(
    v !== "" && Number.isInteger(+v) && +v >= 0 && +v <= 100000,
    "Check numeric values.",
    400,
  );
  return +v;
}
const safe =
  "-password -resetOTP -resetOTPExpiry -governmentId -registrationCertificate -degreeCertificate -googleId";
const state = (r) => (r === "doctor" ? "verificationStatus" : "approvalStatus");
function model(role) {
  check(
    typeof role === "string" && Object.hasOwn(accounts, role),
    "Invalid account type",
    400,
  );
  return accounts[role];
}
function gate(...roles) {
  return async (req, res, next) => {
    const { role, userId: id, version } = req.session;
    check(id && portals[req.portal].includes(role), "Please sign in again.", 401);
    check(!roles.length || roles.includes(role));
    const u = await model(role).findById(id).select(safe);
    check(
      u &&
        !u.get("disabled") &&
        u.isActive !== false &&
        (u.get("version") || 0) === version,
      "Session expired.",
      401,
    );
    if (
      role !== "admin" &&
      (!u.get("reviewPassed") || u.get(state(role)) !== "Approved") &&
      !["/me", "/profile", "/photo"].includes(req.path) &&
      !req.path.startsWith("/verification")
    )
      check(false, "Complete document verification first.");
    if (
      role === "doctor" &&
      u.get(state(role)) === "Approved" &&
      !["/me", "/profile", "/photo"].includes(req.path) &&
      !req.path.startsWith("/verification")
    )
      check(
        u.get("hospitalConfirmed") &&
          (await Hospital.exists({
            _id: u.hospitalId,
            approvalStatus: "Approved",
            reviewPassed: true,
          })),
        "Hospital affiliation inactive.",
      );
    req.user = u;
    req.role = role;
    next();
  };
}
const limited = rateLimit({
  windowMs: 900000,
  limit: 50,
  message: { error: "Too many attempts. Try later." },
});
medicineStore(api,{gate,check,field,limit:rateLimit({windowMs:900000,limit:30,keyGenerator:req=>req.user.id,message:{error:"Too many orders. Please retry later."}})});
consultation(api,{gate,check,field});
alerts(api,{gate,check});
features(api, {gate,check,field});
feedback(api, { gate, check, field, limited: rateLimit({
  windowMs: 900000, limit: 30, keyGenerator: req => req.user.id,
  message: { error: "Too many review attempts. Try later." },
}) });
verification(api, { gate, check, field, limited });
api.post("/register", limited, async ({ body: b }, res) => {
  const r = b.role,
    M = model(r),
    email = emailOf(b.email);
  if (r === "admin")
    check(
      process.env.ADMIN_SETUP_SECRET &&
        b.secret === process.env.ADMIN_SETUP_SECRET &&
        !(await M.exists({})),
    );
  check(!(await M.exists({ email })), "Email already registered.", 409);
  const password = passwordOf(b.password);
  const data = {
    [names[r]]: field(b.name),
    email,
    password: r === "lab" ? password : await bcrypt.hash(password, 12),
    [r === "hospital" || r === "lab" ? "phoneNumber" : "phone"]: phoneOf(
      b.phone,
    ),
  };
  if (["hospital", "lab"].includes(r))
    Object.assign(data, {
      address: field(b.address),
      city: field(b.city),
      state: field(b.state),
      registrationNumber: field(b.registrationNumber),
    });
  if (r === "ngo")
    Object.assign(data, {
      address: field(b.address),
      city: field(b.city),
      about: field(b.about, 1000),
      ngoType: organisationType(b.ngoType ?? "general"),
      registrationNumber: field(b.registrationNumber),
    });
  if (r === "hospital") {
    check(
      [b.latitude, b.longitude].every((v) => v !== "" && Number.isFinite(+v)) &&
        Math.abs(+b.latitude) <= 90 &&
        Math.abs(+b.longitude) <= 180,
      "Enter valid hospital coordinates.",
      400,
    );
    Object.assign(data, { latitude: +b.latitude, longitude: +b.longitude });
  }
  if (r === "hospital")
    Object.assign(data, {
      hospitalType: field(b.hospitalType),
      contactPersonName: field(b.contactPersonName),
      services: optional(b.services),
    });
  if (r === "lab")
    data.testsAvailable = field(b.testsAvailable, 1000)
      .split(",")
      .map((x) => field(x));
  if (r === "doctor") {
    check(
      await Hospital.exists({
        _id: field(b.hospitalId),
        approvalStatus: "Approved",
        reviewPassed: true,
      }),
      "Choose an approved hospital.",
      400,
    );
    Object.assign(data, {
      speciality: field(b.speciality),
      hospitalId: b.hospitalId,
      experience: number(b.experience),
      consultationFee: number(b.consultationFee),
      medicalRegistrationNumber: field(b.registrationNumber),
      qualification: field(b.qualification),
    });
  }
  await M.create(data);
  res.json({ ok: true });
});
api.post("/login", limited, async (req, res) => {
  const { role, email, password } = req.body;
  const u = await model(role).findOne({ email: emailOf(email) });
  check(
    u?.password &&
      typeof password === "string" &&
      (await bcrypt.compare(password, u.password)),
    "Incorrect email or password.",
    401,
  );
  await signIn(req, role, u);
  res.json({ ok: true });
});
async function signIn(req, role, u) {
  check(!u.get("disabled") && u.isActive !== false, "Account suspended.");
  await new Promise((ok, fail) =>
    req.session.regenerate((e) => (e ? fail(e) : ok())),
  );
  Object.assign(req.session, {
    role,
    userId: u.id,
    version: u.get("version") || 0,
  });
}
extras(api, { gate, limited, check, signIn });
gallery(api, { gate, check });
api.post("/logout", (req, res) =>
  req.session.destroy(() => res.clearCookie(cookieName(req.portal),{secure:prod,httpOnly:true,sameSite:"lax"}).json({ ok: true })),
);
api.get("/me", gate(), (req, res) =>
  res.json({ role: req.role, user: req.user }),
);
const Reset = mongoose.model(
  "Reset",
  new mongoose.Schema({
    email: String,
    role: String,
    hash: String,
    expires: { type: Date, expires: 0 },
    attempts: Number,
  }),
);
api.post("/forgot", limited, async ({ body: b }, res) => {
  const M = model(b.role),
    q = { role: b.role, email: emailOf(b.email) };
  check(
    process.env.EMAIL_USER && process.env.EMAIL_PASS,
    "Email recovery requires mail setup.",
    503,
  );
  if (await M.exists({ email: q.email })) {
    const code = String(randomInt(100000, 1000000));
    await Reset.deleteMany(q);
    await Reset.create({
      ...q,
      hash: await bcrypt.hash(code, 10),
      attempts: 0,
      expires: Date.now() + 600000,
    });
    await mailer
      .createTransport({
        service: "gmail",
        auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
      })
      .sendMail({
        to: q.email,
        from: process.env.EMAIL_USER,
        subject: "HospiCare password recovery",
        text: "Your one-time code is " + code + ". Valid for 10 minutes.",
      });
  }
  res.json({ ok: true });
});
api.post("/reset", limited, async ({ body: b }, res) => {
  const M = model(b.role),
    email = emailOf(b.email),
    password = passwordOf(b.password);
  const item = await Reset.findOneAndUpdate(
    { email, role: b.role, expires: { $gt: new Date() }, attempts: { $lt: 5 } },
    { $inc: { attempts: 1 } },
  );
  check(
    item &&
      (await bcrypt.compare(field(b.code), item.hash)) &&
      (await Reset.findByIdAndDelete(item.id)),
    "Invalid or expired code.",
    400,
  );
  await M.updateOne(
    { email },
    {
      $set: { password: await bcrypt.hash(password, 12) },
      $inc: { version: 1 },
    },
  );
  res.json({ ok: true });
});
api.put(
  "/profile",
  gate(),
  async ({ user: u, role: r, body: b, session: s }, res) => {
    const M = model(r),
      data = {
        [names[r]]: field(b.name),
        [r === "hospital" || r === "lab" ? "phoneNumber" : "phone"]: phoneOf(
          b.phone,
        ),
      };
    if (r !== "admin")
      check(
        data[names[r]] === u.get(names[r]),
        "Verified names cannot be changed.",
        400,
      );
    if (r === "hospital" && b.latitude !== undefined) {
      check(
        [b.latitude, b.longitude].every(
          (v) => v !== "" && Number.isFinite(+v),
        ) &&
          Math.abs(+b.latitude) <= 90 &&
          Math.abs(+b.longitude) <= 180,
        "Check map coordinates.",
        400,
      );
      Object.assign(data, { latitude: +b.latitude, longitude: +b.longitude });
    }
    if (r === "patient" && b.age)
      check(number(b.age) <= 130, "Check your age.", 400);
    if (r === "patient")
      Object.assign(data, {
        address: optional(b.address),
        age: b.age ? number(b.age) : null,
        gender: optional(b.gender),
      });
    if (r === "doctor") {
      check(
        Array.isArray(b.availableSlots) && b.availableSlots.length <= 7,
        "Invalid hours",
        400,
      );
      for (const x of b.availableSlots)
        check(
          days.includes(x.day) &&
            [x.startTime, x.endTime].every((t) =>
              /^([01]\d|2[0-3]):(00|30)$/.test(t),
            ) &&
            x.startTime < x.endTime,
          "Use valid half-hour intervals.",
          400,
        );
      Object.assign(data, {
        about: optional(b.about),
        availableSlots: b.availableSlots,
        consultationFee: number(b.consultationFee),
      });
    }
    if (r === "lab")
      data.testsAvailable = field(b.testsAvailable, 1000)
        .split(",")
        .map((x) => field(x));
    if (r === "ngo" && b.ngoType !== undefined) data.ngoType = organisationType(b.ngoType);
    if (r === "hospital") data.services = optional(b.services);
    if (["lab", "hospital"].includes(r)) data.address = field(b.address);
    if (b.password) {
      const old = await M.findById(u.id);
      check(
        old.password &&
          typeof b.current === "string" &&
          (await bcrypt.compare(b.current, old.password)),
        "Check your current password.",
        400,
      );
      data.password = await bcrypt.hash(passwordOf(b.password), 12);
      data.version = s.version + 1;
    }
    await M.updateOne({ _id: u.id }, { $set: data }, { runValidators: true });
    if (data.version) s.version = data.version;
    res.json({ ok: true });
  },
);
const approved = {
  approvalStatus: "Approved",
  reviewPassed: true,
  disabled: { $ne: true },
};
outreach(api,{gate,field,check,approved,limit:rateLimit({
 windowMs:900000,limit:30,keyGenerator:req=>req.user.id,message:{error:"Too many requests. Please try again later."}
})});
const hospitalFields =
  "hospitalName hospitalImage gallery latitude longitude city state address services hospitalType phoneNumber";
const doctorFields =
  "gallery name speciality experience consultationFee hospitalId qualification about doctorImage availableSlots";
api.put("/preferences", gate("patient"), async ({ user, body }, res) => {
  check(
    ["doctor", "lab", "hospital", "ngo"].includes(body.need),
    "Choose the service you need.",
    400,
  );
  await accounts.patient.updateOne(
    { _id: user.id },
    {
      need: body.need,
      city: optional(body.city, 100),
      speciality: optional(body.speciality, 100),
    },
  );
  res.json({ ok: true });
});
api.get("/directory", async (req, res) => {
  const hospital = await Hospital.find(approved, hospitalFields);
  const doctor = await Doctor.find(
    {
      verificationStatus: "Approved",
      reviewPassed: true,
      hospitalConfirmed: true,
      disabled: { $ne: true },
      hospitalId: { $in: hospital.map((h) => h.id) },
    },
    doctorFields,
  );
  const lab = await Lab.find(
    approved,
    "labName address city state testsAvailable phoneNumber labImage gallery",
  );
  const ratings=await Feedback.aggregate([
    {$match:{status:"Published"}},
    {$group:{_id:{role:"$role",id:"$listing"},average:{$avg:"$rating"},count:{$sum:1}}}
  ]);
  const scores=new Map(ratings.map(x=>[x._id.role+":"+x._id.id,{average:x.average,count:x.count}]));
  const rated=(role,items)=>items.map(item=>({...item.toObject(),rating: scores.get(role+":"+item.id)||{average:0,count:0}}));
  res.json({
    googleEnabled,
    doctor:rated("doctor",doctor),
    hospital:rated("hospital",hospital),
    lab:rated("lab",lab),
    ngo: rated("ngo",await entities.ngo.find(
      approved,
      "name city address phone email about gallery ngoType ngoImage",
    )),
    notices: (await Notice.find().sort("-createdAt").limit(10).lean()).map(n =>
      n.text === "Demo directory · All providers and bookings are fictional. Use sample details only."
        ? {...n,text:"Demo directory · All listings and bookings are fictional. Use sample details only."} : n),
  });
});
async function provider(r, id) {
  check(["lab", "doctor"].includes(r), "Choose a doctor or lab.", 400);
  const p = await accounts[r].findOne({
    _id: field(id),
    [state(r)]: "Approved",
    reviewPassed: true,
    ...(r === "doctor" ? { hospitalConfirmed: true } : {}),
    disabled: { $ne: true },
  });
  check(
    p &&
      (r === "lab" ||
        (await Hospital.exists({ _id: p.hospitalId, ...approved }))),
    "This listing is unavailable.",
    404,
  );
  return p;
}
async function free(r, p, date) {
  check(
    /^\d{4}-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date),
    "Invalid date",
    400,
  );
  const taken = await Appointment.distinct("appointmentTime", {
    [r + "Id"]: p.id,
    appointmentDate: date,
    status: { $in: ["Pending", "Approved", "Completed"] },
  });
  return slots(p, date).filter((t) => !taken.includes(t));
}
api.get("/hospitals/:id/availability", gate("patient"), async ({ params, query }, res) => {
  check(
    await Hospital.exists({ _id: params.id, ...approved }),
    "Hospital unavailable.",
    404,
  );
  const docs = await Doctor.find(
    {
      hospitalId: params.id,
      hospitalConfirmed: true,
      reviewPassed: true,
      verificationStatus: "Approved",
      disabled: { $ne: true },
    },
    "availableSlots",
  );
  const date = field(query.date);
  check(
    /^\d{4}-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date),
    "Select a valid date.",
    400,
  );
  const visits = await Appointment.find(
    {
      hospitalId: params.id,
      appointmentDate: date,
      status: { $in: ["Pending", "Approved", "Completed"] },
    },
    "doctorId appointmentTime",
  );
  const taken = new Set(
    visits.map((v) => v.doctorId + ":" + v.appointmentTime),
  );
  res.json(
    Object.fromEntries(
      docs.map((d) => [
        d.id,
        slots(d, date).filter((t) => !taken.has(d.id + ":" + t)),
      ]),
    ),
  );
});
api.get("/slots", gate("patient"), async ({ query: q }, res) =>
  res.json(await free(q.role, await provider(q.role, q.id), field(q.date))),
);
api.post("/book", gate("patient"), async ({ body: b, user: u }, res) => {
  const r = b.role,
    p = await provider(r, b.id),
    date = field(b.date),
    time = field(b.time);
  check(
    (await free(r, p, date)).includes(time),
    "This slot is no longer available.",
    409,
  );
  if (r === "doctor")
    check(
      String(p.hospitalId) === b.hospitalId,
      "Doctor does not belong to this hospital.",
      409,
    );
  if (r === "lab")
    check(
      p.testsAvailable.includes(field(b.test)),
      "Choose a listed test.",
      400,
    );
  const key = ":" + date + ":" + time;
  const data = {
    patientId: u.id,
    [r + "Id"]: p.id,
    appointmentDate: date,
    appointmentTime: time,
    slotKey: p.id + key,
    patientKey: u.id + key,
    symptoms: optional(b.symptoms),
    consultationType: r === "lab" ? "Lab visit" : "In person",
    ...(r === "doctor"
      ? { hospitalId: p.hospitalId, fee: p.consultationFee }
      : { test: b.test }),
  };
  if (b.replace) {
    const old = await Appointment.findOneAndUpdate(
      {
        _id: field(b.replace),
        patientId: u.id,
        [r + "Id"]: p.id,
        status: { $in: ["Approved", "Pending"] },
      },
      { $set: { ...data, status: "Pending" } },
      { returnDocument: "after" },
    );
    check(old, "Unable to reschedule.", 409);
    return res.json(old);
  }
  data.paymentMode = b.paymentMode === "online" ? "online" : "facility";
  res.status(201).json(await Appointment.create(data));
});
const scope = (req) =>
  req.role === "admin" ? {} : { [req.role + "Id"]: req.user.id };
api.get(
  "/visits",
  gate("patient", "admin", "doctor", "lab", "hospital"),
  async (req, res) => {
    const clinical = ["patient", "doctor"].includes(req.role);
    const visits = await Appointment.find(
      scope(req),
      clinical ? "" : "-symptoms",
    )
      .populate("patientId", "fullName phone")
      .populate("doctorId", "name speciality")
      .populate("hospitalId", hospitalFields)
      .populate("labId", "labName address city")
      .sort("-appointmentDate -appointmentTime");
    const prescriptions = clinical
      ? await Prescription.find(scope(req)).populate("doctorId", "name")
      : [];
    const reports = ["patient", "lab"].includes(req.role)
      ? await Report.find(scope(req), "-reportFile").populate(
          "labId",
          "labName",
        )
      : [];
    res.json({ visits, prescriptions, reports });
  },
);
api.put(
  "/visits/:id",
  gate("patient", "admin", "doctor", "lab", "hospital"),
  async (req, res) => {
    const status = req.body.status,
      cancel = status === "Cancelled";
    check(
      req.role === "patient"
        ? cancel
        : ["Approved", "Rejected", "Completed"].includes(status),
    );
    const release = cancel || status === "Rejected";
    const match = {
      ...scope(req),
      _id: req.params.id,
      status: cancel
        ? { $in: ["Approved", "Pending"] }
        : status === "Completed"
          ? "Approved"
          : "Pending",
    };
    const visit = await Appointment.findOneAndUpdate(
      match,
      {
        $set: { status },
        ...(release ? { $unset: { slotKey: 1, patientKey: 1 } } : {}),
      },
      { returnDocument: "after" },
    );
    check(visit, "This visit has changed. Refresh and try again.", 409);
    res.json(visit);
  },
);
api.post("/prescriptions", gate("doctor"), async (req, res) => {
  const b = req.body,
    v = await Appointment.findOne({
      _id: field(b.id),
      ...scope(req),
      status: { $in: ["Approved", "Completed"] },
    });
  check(v);
  check(
    Array.isArray(b.medicines) &&
      b.medicines.length &&
      b.medicines.length <= 30,
    "Add medicine details.",
    400,
  );
  const medicines = b.medicines.map((m) => ({
    name: field(m.name),
    strength: optional(m.strength,80),
    form: optional(m.form,60),
    frequency: optional(m.frequency,100),
    instructions: optional(m.instructions,320),
    dosage: field(m.dosage),
    duration: field(m.duration),
  }));
  await Prescription.create({
    appointmentId: v.id,
    doctorId: req.user.id,
    patientId: v.patientId,
    header: await letterhead(v,req.user),
    diagnosis: optional(b.diagnosis,500),
    tests: optional(b.tests,700),
    followUp: optional(b.followUp,160),
    notes: optional(b.notes),
    medicines,
  });
  res.json({ ok: true });
});
api.post(
  "/reports",
  gate("lab"),
  multer({ limits: { fileSize: 4 * 1024 * 1024, files: 1 } }).single("file"),
  async (req, res) => {
    const v = await Appointment.findOne({
      _id: field(req.body.id),
      ...scope(req),
      status: { $in: ["Approved", "Completed"] },
    });
    check(v);
    check(await readablePdf(req.file?.buffer), "Select a PDF up to 4 MB.", 400);
    const reportFile = randomBytes(24).toString("hex") + ".pdf";
    const reportName=field(req.body.name), remarks=optional(req.body.notes);
    await saveFile(reportFile, req.file.buffer);
    await Report.create({
      patientId: v.patientId,
      labId: req.user.id,
      reportName,
      reportFile,
      remarks,
    });
    res.json({ ok: true });
  },
);
api.get("/reports/:id", gate("patient", "lab"), async (req, res) => {
  const item = await Report.findOne({ _id: req.params.id, ...scope(req) });
  check(
    item && /^[a-f0-9]{48}\.pdf$/.test(item.reportFile),
    "Report unavailable.",
    404,
  );
  await sendFile(res,item.reportFile,"HospiCare-report.pdf");
});
api.post("/messages", gate("patient"), async (req, res) => {
  const ngoId = field(req.body.id);
  check(await entities.ngo.exists({ _id: ngoId, ...approved }));
  await Message.create({
    ngoId,
    patientId: req.user.id,
    message: field(req.body.message, 1000),
  });
  res.json({ ok: true });
});
api.get("/messages", gate("admin", "patient", "ngo"), async (req, res) =>
  res.json(
    await Message.find(scope(req))
      .populate("patientId", "fullName email")
      .populate("ngoId", "name")
      .sort("-createdAt"),
  ),
);
api.put("/messages/:id", gate("admin", "ngo"), async (req, res) =>
  res.json(
    await Message.findOneAndUpdate(
      { ...scope(req), _id: req.params.id },
      { closed: true },
    ),
  ),
);
api.post("/notices", gate("admin"), async (req, res) =>
  res.json(await Notice.create({ text: field(req.body.text, 400) })),
);
api.delete("/notices/:id", gate("admin"), async (req, res) =>
  res.json(await Notice.findByIdAndDelete(req.params.id)),
);
api.get("/accounts", gate("admin", "hospital"), async (req, res) => {
  const result = {};
  for (const role of req.role === "hospital"
    ? ["doctor"]
    : ["hospital", "doctor", "lab", "ngo", "patient"]) {
    result[role] = await entities[role]
      .find(
        req.role === "hospital" ? { hospitalId: req.user.id } : {},
        "reviewPassed emailVerified submission submittedAt hospitalConfirmed reviewNote latitude longitude name fullName hospitalName labName email phone phoneNumber hospitalId registrationNumber medicalRegistrationNumber qualification approvalStatus verificationStatus disabled speciality address city contactPersonName about testsAvailable ngoType",
      )
      .sort("-createdAt");
  }
  res.json(result);
});
api.use((req, res) => res.status(404).json({ error: "Unknown endpoint" }));
api.use((e, req, res, next) => {
  if (res.headersSent) return next(e);
  if (e.code === 11000)
    return res.status(409).json({
      error: "Duplicate entry or conflicting booking. Choose another time.",
    });
  if (
    e instanceof multer.MulterError ||
    ["CastError", "ValidationError"].includes(e.name)
  )
    return res
      .status(400)
      .json({ error: "Check the submitted fields and file size." });
  res.status(e.status || 500).json({
    error:
      e.status && e.status < 500
        ? e.message
        : e.status === 503
          ? e.message
          : "Request failed. Please try again.",
  });
});
