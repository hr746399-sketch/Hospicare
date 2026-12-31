import mongoose from "mongoose";
import { accounts, names } from "./data.js";

const schema = new mongoose.Schema({
  patient: { type: mongoose.ObjectId, required: true },
  role: String, listing: mongoose.ObjectId, title: String,
  rating: Number, comment: String, status: String,
  revision: Number, moderator: mongoose.ObjectId,
}, { timestamps: true });
schema.index({ patient: 1, role: 1, listing: 1 }, { unique: true });
schema.index({ status: 1, role: 1, listing: 1, updatedAt: -1 });
export const Feedback = mongoose.model("PatientFeedback", schema);
const publicFields = "rating comment updatedAt";
const states = ["Pending", "Published", "Rejected"];
const live = { reviewPassed: true, disabled: { $ne: true }, approvalStatus: "Approved" };

export function feedback(api, { gate, check, field, limited }) {
  async function target({ role, id }) {
    check(["doctor","hospital","lab","ngo"].includes(role) && /^[a-f0-9]{24}$/.test(id), "Invalid listing.", 400);
    const criteria = role === "doctor"
      ? { verificationStatus: "Approved", hospitalConfirmed: true, reviewPassed: true, disabled: { $ne: true } }
      : live;
    const item = await accounts[role].findOne({ _id: id, ...criteria }, names[role] + " hospitalId").lean();
    check(item && (role !== "doctor" || await accounts.hospital.exists({ _id: item.hospitalId, ...live })), "Listing unavailable.", 404);
    return { role, listing: item._id, title: item[names[role]] };
  }
  api.put("/favourites/:role/:id",gate("patient"),async(req,res)=>{
    const {role,id}=req.params;
    check(typeof req.body?.saved==="boolean","Choose a favourite state.",400);
    const listing=await target(req.params);
    const key=role+":"+listing.listing;
    const update=req.body.saved?{$addToSet:{favourites:key}}:{$pull:{favourites:key}};
    await accounts.patient.updateOne({_id:req.user.id},update);
    res.json({key,saved:req.body.saved});
  });
  function offset(page = "0") {
    check(typeof page === "string" && /^\d{1,6}$/.test(page), "Invalid page.", 400);
    return Number(page) * 10;
  }
  const path = "/feedback/:role/:id";
  api.get(path, async (req, res) => {
    const { role, listing } = await target(req.params);
    const match = { role, listing, status: "Published" };
    const [rows, [stats]] = await Promise.all([
      Feedback.find(match, publicFields).sort("-updatedAt -_id").skip(offset(req.query.page)).limit(10),
      Feedback.aggregate([{ $match: match }, { $group: { _id: null, count: { $sum: 1 }, average: { $avg: "$rating" } } }]),
    ]);
    res.json({ rows, count: stats?.count || 0, average: stats?.average || 0 });
  });
  api.get(path + "/mine", gate("patient"), async (req, res) => {
    const { role, listing } = await target(req.params);
    res.json(await Feedback.findOne({ role, listing, patient: req.user._id }, publicFields + " status"));
  });
  api.put(path, gate("patient"), limited, async (req, res) => {
    const { rating, comment } = req.body || {};
    check(Number.isInteger(rating) && rating >= 1 && rating <= 5, "Choose 1 to 5 stars.", 400);
    const { role, listing, title } = await target(req.params);
    await Feedback.init();
    const row = await Feedback.findOneAndUpdate(
      { patient: req.user._id, role, listing },
      { $set: { title, rating, comment: field(comment, 800), status: "Pending" },
        $inc: { revision: 1 }, $unset: { moderator: 1 } },
      { upsert: true, returnDocument: "after", projection: publicFields + " status" }
    );
    res.json(row);
  });
  api.get("/moderation", gate("admin"), async (req, res) => {
    const { status = "Pending", page } = req.query;
    check(states.includes(status), "Invalid filter.", 400);
    res.json(await Feedback.find({ status }, publicFields + " title role listing revision status")
      .sort("-updatedAt -_id").skip(offset(page)).limit(11));
  });
  api.put("/moderation/:id", gate("admin"), async (req, res) => {
    const { status, revision } = req.body || {};
    check(["Published","Rejected"].includes(status) && Number.isInteger(revision), "Invalid decision.", 400);
    const result = await Feedback.updateOne({ _id: req.params.id, revision },
      { $set: { status, moderator: req.user._id }, $inc: { revision: 1 } });
    check(result.matchedCount, "Review changed. Refresh and read it again.", 409);
    res.json({ ok: true });
  });
}
