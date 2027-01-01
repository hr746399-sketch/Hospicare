import {MedOrder,MedReview} from "./store.js";
import {OutreachVisit} from "./outreach.js";
import mongoose from "mongoose";
import {
  accounts,
  Appointment,
  Message,
  Notice,
  Prescription,
  Report,
} from "./data.js";
import { Feedback } from "./feedback.js";
import { Chat, Pass } from "./features.js";
import { Chat as Consult } from "./consultation.js";

const Seen = mongoose.model(
  "NotificationRead",
  new mongoose.Schema({
    _id: String,
    time: Date,
  }),
);
const roles = ["doctor", "hospital", "lab", "ngo", "patient"];
const groups = ["visits", "notices", "records", "community", "membership","outreach","store"];
const key = (req) => req.role + "-" + req.user.id;
export function alerts(api, { gate, check }) {
  api.get("/alerts", gate(), async (req, res) => {
    const until = new Date(),
      { role, user } = req;
    const admin = role === "admin",
      patient = role === "patient",
      owner = key(req);
    const seen = await Seen.find({
      _id: { $in: groups.map((k) => owner + ":" + k) },
    }).lean();
    const newer = (k) => ({
      $gt: seen.find((x) => x._id === owner + ":" + k)?.time || new Date(0),
      $lte: until,
    });
    const scope = admin ? {} : { [role + "Id"]: user._id };
    const queries = {};
    if(patient)queries.store=MedOrder.countDocuments({...scope,updatedAt:newer("store")});
    if(admin)queries.store=Promise.all([MedOrder.countDocuments({status:{$in:["Review","Placed"]}}),MedReview.countDocuments({status:"Pending"})]).then(([a,b])=>a+b);
    if(role==="ngo")queries.outreach=OutreachVisit.countDocuments({...scope,status:"Pending"});
    if(patient)queries.outreach=OutreachVisit.countDocuments({...scope,status:{$in:["Confirmed","Declined"]},updatedAt:newer("outreach")});
    queries.notices = Notice.find({ createdAt: newer("notices") }, "_id")
      .sort("-createdAt")
      .limit(10)
      .lean()
      .then((a) => a.length);
    if (role !== "ngo")
      queries.visits = Appointment.countDocuments({
        ...scope,
        updatedAt: newer("visits"),
      });
    if (patient) {
      queries.records = Promise.all(
        [Prescription, Report].map((M) =>
          M.countDocuments({ ...scope, createdAt: newer("records") }),
        ),
      ).then(([a, b]) => a + b);
    }
    if (["ngo", "admin", "patient"].includes(role)) {
      queries.community = Message.countDocuments({
        ...scope,
        updatedAt: newer("community"),
        closed: patient ? true : { $ne: true },
      });
    }
    if (patient || role === "doctor") {
      queries.chat = Consult.aggregate([
        { $match: { ...scope, sender: { $ne: role }, readAt: null } },
        { $group: { _id: "$visit", n: { $sum: 1 } } },
        {
          $lookup: {
            from: Appointment.collection.name,
            localField: "_id",
            foreignField: "_id",
            as: "v",
          },
        },
        { $match: { "v.status": { $in: ["Approved", "Completed"] } } },
        { $group: { _id: null, n: { $sum: "$n" } } },
      ]).then((rows) => rows[0]?.n || 0);
    }
    if (!patient)
      queries.support = Chat.countDocuments({
        ...(admin ? {} : { room: owner }),
        admin: !admin,
        readAt: null,
      });
    if (admin) {
      queries.feedback = Feedback.countDocuments({ status: "Pending" });
      queries.membership = Pass.countDocuments({ decision: "Pending" });
      for (const r of roles)
        queries[r] = accounts[r].countDocuments({
          submission: { $ne: null },
          reviewPassed: { $ne: true },
          disabled: { $ne: true },
        });
    } else if (!patient) {
      queries.membership = Pass.countDocuments({
        _id: owner,
        updatedAt: newer("membership"),
        decision: { $in: ["Active", "Declined", "Revoked"] },
      });
      if (role === "hospital")
        queries.doctor = accounts.doctor.countDocuments({
          hospitalId: user._id,
          hospitalConfirmed: { $ne: true },
          submission: { $ne: null },
          disabled: { $ne: true },
        });
    }
    const counts = Object.fromEntries(
      await Promise.all(
        Object.entries(queries).map(async ([k, q]) => [k, await q]),
      ),
    );
    res.json({ until, counts });
  });
  api.put("/alerts/read", gate(), async (req, res) => {
    const { sections, until } = req.body || {},
      time = new Date(until);
    check(
      Array.isArray(sections) &&
        sections.length > 0 &&
        sections.length <= groups.length &&
        sections.every((k) => groups.includes(k)) &&
        Number.isFinite(time.getTime()) &&
        time <= new Date(),
      "Invalid notification selection.",
      400,
    );
    await Promise.all(
      [...new Set(sections)].map((group) =>
        Seen.updateOne(
          { _id: key(req) + ":" + group },
          { $max: { time } },
          { upsert: true },
        ),
      ),
    );
    res.json({ ok: true });
  });
}
