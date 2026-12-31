import mongoose from "mongoose";
import multer from "multer";
import { accounts, Appointment, Message, names } from "./data.js";
import { photoPattern, storePhoto } from "./extras.js";
import { removeFile, sendFile } from "./files.js";
import { payments } from "./payments.js";

const providers = ["doctor", "hospital", "lab", "ngo"];
const staff = [...providers, "admin"];
const chatSchema = new mongoose.Schema(
  {
    room: String,
    sender: String,
    text: String,
    admin: Boolean,
    readAt: Date,
  },
  { timestamps: true },
);
chatSchema.index({ room: 1, _id: -1 });
export const Chat = mongoose.model("SupportChat", chatSchema);
const Plan = mongoose.model(
  "FeaturePlan",
  new mongoose.Schema({
    _id: String,
    enabled: Boolean,
    price: Number,
  }),
);
export const Pass = mongoose.model(
  "FeaturePass",
  new mongoose.Schema({
    _id: String,
    title: String,
    requested: Date,
    until: Date,
    price: Number,
    decision: String,
    reviewer: String,
  },{timestamps:true}),
);
const plan = async () =>
  (await Plan.findById("reports").lean()) || { enabled: false, price: 0 };
const own = (req) => req.role + "-" + req.user.id;
const upload = multer({ limits: { fileSize: 4194304, files: 1 } }).single(
  "file",
);

export function features(api, { gate, check, field }) {
  payments(api, { gate, check });
  api.get("/avatar", gate(), async (req, res) => {
    check(photoPattern.test(req.user.get("avatar")), "No profile photo.", 404);
    await sendFile(res, req.user.get("avatar"));
  });
  async function change(req, res, file) {
    const before = await accounts[req.role].findByIdAndUpdate(
      req.user.id,
      file ? { $set: { avatar: file } } : { $unset: { avatar: 1 } },
      { projection: "avatar" },
    );
    if (photoPattern.test(before?.get("avatar")))
      await removeFile(before.get("avatar"));
    res.json({ ok: true });
  }
  api.post("/avatar", gate(), upload, async (req, res) => {
    let file;
    try {
      file = await storePhoto(req.file.buffer);
    } catch {
      check(
        false,
        "Select a JPG, PNG or WebP up to 4 MB and 20 megapixels.",
        400,
      );
    }
    await change(req, res, file);
  });
  api.delete("/avatar", gate(), (req, res) => change(req, res));

  async function room(req) {
    if (req.role !== "admin") return own(req);
    const key = req.query.room;
    check(
      typeof key === "string" &&
        /^(doctor|hospital|ngo|lab)-[a-f0-9]{24}$/.test(key),
      "Choose a provider.",
      400,
    );
    const [role, id] = key.split("-");
    check(
      await accounts[role].exists({ _id: id }),
      "Provider unavailable.",
      404,
    );
    return key;
  }
  api.get("/support", gate(...staff), async (req, res) => {
    const query = { room: await room(req) };
    if (req.query.before) {
      check(/^[a-f0-9]{24}$/.test(req.query.before), "Invalid page.", 400);
      query._id = { $lt: req.query.before };
    }
    res.json(
      (
        await Chat.find(query, "admin text createdAt readAt").sort("-_id").limit(50)
      ).reverse(),
    );
  });
  api.put("/support/read",gate(...staff),async(req,res)=>{
    const ids=req.body?.ids;
    check(Array.isArray(ids)&&ids.length<=50&&ids.every(id=>typeof id==="string"&&/^[a-f0-9]{24}$/.test(id)),"Invalid messages.",400);
    await Chat.updateMany({room:await room(req),admin:req.role!=="admin",readAt:null,_id:{$in:ids}},{$set:{readAt:new Date()}});
    res.json({ok:true});
  });
  api.get("/inbox", gate("admin"), async (req, res) => {
    res.json(
      await Chat.aggregate([
        { $sort: { _id: -1 } },
        {
          $group: {
            _id: "$room",
            last: { $first: "$createdAt" },
            admin: { $first: "$admin" },
            unread: {$sum:{$cond:[{$and:[{$eq:["$admin",false]},{$not:["$readAt"]}]},1,0]}},
          },
        },
        { $sort: { last: -1 } },
      ]),
    );
  });
  api.post("/support", gate(...staff), async (req, res) => {
    await Chat.create({
      room: await room(req),
      admin: req.role === "admin",
      sender: req.user.id,
      text: field(req.body?.text, 1500),
    });
    res.json({ ok: true });
  });
  api.get("/membership", gate(...staff), async (req, res) => {
    res.json({
      plan: await plan(),
      ...(req.role === "admin"
        ? { members: await Pass.find().sort("-requested") }
        : { member: await Pass.findById(own(req)) }),
    });
  });
  api.put("/membership", gate("admin"), async (req, res) => {
    const { enabled, price } = req.body;
    check(
      typeof enabled === "boolean" &&
        Number.isInteger(price) &&
        price >= 0 &&
        price <= 100000,
      "Enter a whole rupee amount.",
      400,
    );
    await Plan.updateOne(
      { _id: "reports" },
      { $set: { enabled, price } },
      { upsert: true },
    );
    res.json({ ok: true });
  });
  api.post("/membership", gate(...providers), async (req, res) => {
    const config = await plan();
    check(
      config.enabled && config.price === req.body.price,
      "Plan changed. Refresh first.",
      409,
    );
    const id = own(req);
    check(
      !(await Pass.exists({
        _id: id,
        $or: [{ until: { $gt: new Date() } }, { decision: "Pending" }],
      })),
      "Already active or pending.",
      409,
    );
    await Pass.updateOne(
      {
        _id: id,
        decision: { $ne: "Pending" },
        $or: [{ until: { $exists: false } }, { until: { $lte: new Date() } }],
      },
      {
        $set: {
          requested: new Date(),
          title: req.user[names[req.role]],
          decision: "Pending",
          price: config.price,
        },
      },
      { upsert: true },
    );
    res.json({ ok: true });
  });
  api.put("/membership/:id", gate("admin"), async (req, res) => {
    const decision = req.body.decision;
    check(
      ["Active", "Declined", "Revoked"].includes(decision),
      "Invalid decision.",
      400,
    );
    const patch = { decision, reviewer: req.user.id };
    if (decision === "Active") {
      check((await plan()).enabled, "Enable subscriptions first.", 409);
      patch.until = new Date(Date.now() + 30 * 86400000);
    }
    if (decision === "Revoked") patch.until = new Date();
    const result = await Pass.updateOne(
      {
        _id: req.params.id,
        decision: decision === "Revoked" ? "Active" : "Pending",
        requested: new Date(req.body.requested),
      },
      { $set: patch },
    );
    check(result.matchedCount, "Request changed. Refresh first.", 409);
    res.json({ ok: true });
  });
  api.get("/monthly", gate(...staff), async (req, res) => {
    if (req.role !== "admin" && (await plan()).enabled)
      check(
        await Pass.exists({
          _id: own(req),
          decision: "Active",
          until: { $gt: new Date() },
        }),
        "Subscription required.",
        403,
      );
    const ngo = req.role === "ngo";
    const scope =
      req.role === "admin" ? {} : { [req.role + "Id"]: req.user._id };
    const model = ngo ? Message : Appointment;
    const rows = await model.aggregate([
      { $match: { ...scope, ...(ngo ? {} : { status: "Completed" }) } },
      {
        $group: {
          _id: ngo
            ? {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$createdAt",
                  timezone: "Asia/Kolkata",
                },
              }
            : { $substrBytes: ["$appointmentDate", 0, 7] },
          count: { $sum: 1 },
          ...(ngo
            ? { closed: { $sum: { $cond: ["$closed", 1, 0] } } }
            : {
                billed: { $sum: "$fee" },
                received: { $sum: { $cond: ["$paidAt", "$fee", 0] } },
                online: {
                  $sum: { $cond: [{ $eq: ["$paidVia", "online"] }, "$fee", 0] },
                },
              }),
        },
      },
      { $sort: { _id: -1 } },
    ]);
    res.json(rows);
  });
}
