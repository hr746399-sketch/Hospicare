import mongoose from "mongoose";
import { accounts } from "./data.js";

const ngoId = { type: mongoose.ObjectId, ref: "NGO", required: true };
const articles = new mongoose.Schema(
  {
    ngoId,
    title: String,
    category: String,
    content: String,
    photo: String,
    published: Boolean,
  },
  { timestamps: true },
);
articles.index({ ngoId: 1, published: 1, updatedAt: -1 });
const Article = mongoose.model("OrganisationPost", articles);
const requests = new mongoose.Schema(
  {
    ngoId,
    patientId: mongoose.ObjectId,
    name: String,
    contact: String,
    date: String,
    status: String,
    active: Boolean,
  },
  { timestamps: true },
);
requests.index(
  { ngoId: 1, patientId: 1, date: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
requests.index({ ngoId: 1, status: 1 });
requests.index({ patientId: 1, updatedAt: -1 });
export const OutreachVisit = mongoose.model("OutreachVisit", requests);
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
export function outreach(api, { gate, field, check, approved, limit }) {
  async function organisation(id) {
    check(
      typeof id === "string" && /^[0-9a-f]{24}$/.test(id),
      "Invalid organisation.",
      400,
    );
    const org = await accounts.ngo
      .findOne({ ...approved, _id: id }, "gallery")
      .lean();
    check(org, "Organisation unavailable.", 404);
    return org;
  }
  api.get("/organisations/:id/posts", async (req, res) => {
    const org = await organisation(req.params.id);
    const list = await Article.find(
      { ngoId: org._id, published: true },
      "title category content photo updatedAt",
    )
      .sort("-updatedAt")
      .lean();
    res.json(
      list.map((p) => ({
        ...p,
        photo: org.gallery?.includes(p.photo) ? p.photo : "",
      })),
    );
  });
  api.get("/posts", gate("ngo"), async (req, res) =>
    res.json(await Article.find({ ngoId: req.user._id }).sort("-updatedAt")),
  );
  function post(req) {
    const b = req.body || {};
    check(
      ["Facility", "Program"].includes(b.category) &&
        typeof b.published === "boolean",
      "Select a category and visibility.",
      400,
    );
    const photo = b.photo ?? "";
    check(
      typeof photo === "string" &&
        (!photo || req.user.gallery?.includes(photo)),
      "Choose a current gallery photo.",
      400,
    );
    return {
      title: field(b.title, 120),
      content: field(b.content, 8000),
      category: b.category,
      photo,
      published: b.published,
    };
  }
  api.post("/posts", gate("ngo"), async (req, res) =>
    res
      .status(201)
      .json(await Article.create({ ...post(req), ngoId: req.user._id })),
  );
  api.put("/posts/:id", gate("ngo"), async (req, res) => {
    const row = await Article.findOneAndUpdate(
      { _id: req.params.id, ngoId: req.user._id },
      { $set: post(req) },
      { new: true },
    );
    check(row, "Blog not found.", 404);
    res.json(row);
  });
  api.delete("/posts/:id", gate("ngo"), async (req, res) => {
    check(
      await Article.findOneAndDelete({
        _id: req.params.id,
        ngoId: req.user._id,
      }),
      "Blog not found.",
      404,
    );
    res.json({ ok: true });
  });
  api.post("/community-visits", gate("patient"), limit, async (req, res) => {
    const b = req.body || {},
      org = await organisation(b.ngoId);
    const name = field(b.name, 100),
      contact = field(b.contact, 160),
      raw = field(b.date, 10);
    check(/\p{L}/u.test(name), "Enter your name.", 400);
    check(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ||
        /^\+?\d{7,15}$/.test(contact.replace(/[ ()-]/g, "")),
      "Enter a valid phone number or email.",
      400,
    );
    const date = raw.split("-").reverse().join("-"),
      d = new Date(date + "T00:00:00Z");
    check(
      /^\d{2}-\d{2}-\d{4}$/.test(raw) &&
        Number.isFinite(+d) &&
        d.toISOString().slice(0, 10) === date &&
        date >= today(),
      "Enter today or a future date in DD-MM-YYYY format (India).",
      400,
    );
    try {
      const row = await OutreachVisit.create({
        ngoId: org._id,
        patientId: req.user._id,
        name,
        contact,
        date,
        status: "Pending",
        active: true,
      });
      res.status(201).json({ status: row.status });
    } catch (e) {
      check(
        e.code !== 11000,
        "You already have a visit request here for this date.",
        409,
      );
      throw e;
    }
  });
  api.get("/community-visits", gate("patient", "ngo"), async (req, res) => {
    const patient = req.role === "patient";
    const q = OutreachVisit.find(
      patient ? { patientId: req.user._id } : { ngoId: req.user._id },
      "name contact date status ngoId createdAt",
    ).sort("-updatedAt");
    if (patient) q.populate("ngoId", "name");
    res.json(await q);
  });
  api.put("/community-visits/:id", gate("ngo", "patient"), async (req, res) => {
    const patient = req.role === "patient",
      status = req.body?.status;
    check(
      patient
        ? status === "Cancelled"
        : ["Confirmed", "Declined"].includes(status),
      "Invalid action.",
      400,
    );
    const filter = {
      _id: req.params.id,
      ...(patient
        ? { patientId: req.user._id, active: true }
        : { ngoId: req.user._id, status: "Pending" }),
    };
    if (status === "Confirmed") filter.date = { $gte: today() };
    const row = await OutreachVisit.findOneAndUpdate(
      filter,
      { $set: { status, active: status === "Confirmed" } },
      { new: true },
    );
    check(row, "This request is unavailable, expired or already updated.", 409);
    res.json({ status: row.status });
  });
}
