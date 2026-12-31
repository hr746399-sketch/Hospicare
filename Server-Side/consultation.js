import mongoose from "mongoose";
import { accounts, Appointment, Prescription } from "./data.js";
import { renderPrescription } from "./prescription-pdf.js";
const oid = mongoose.Schema.Types.ObjectId;
const schema = new mongoose.Schema(
  {
    visit: oid,
    patientId: oid,
    doctorId: oid,
    sender: { type: String, enum: ["patient", "doctor"] },
    text: String,
    readAt: Date,
  },
  { timestamps: true },
);
schema.index({ visit: 1, _id: -1 });
schema.index({ patientId: 1, doctorId: 1, readAt: 1 });
export const Chat = mongoose.model("ConsultationMessage", schema);

export async function letterhead(visit, doctor) {
  const [patient, hospital] = await Promise.all([
    accounts.patient.findById(visit.patientId, "fullName age gender").lean(),
    visit.hospitalId
      ? accounts.hospital
          .findById(
            visit.hospitalId,
            "hospitalName address city state phoneNumber",
          )
          .lean()
      : null,
  ]);
  return {
    hospital: hospital?.hospitalName,
    address: [
      ...new Set(
        [hospital?.address, hospital?.city, hospital?.state]
          .filter(Boolean)
          .flatMap((s) => s.split(","))
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ].join(", "),
    phone: hospital?.phoneNumber,
    doctor: doctor?.name,
    qualification: doctor?.qualification,
    registration: doctor?.medicalRegistrationNumber,
    patient: patient?.fullName,
    age: patient?.age,
    gender: patient?.gender,
    visitDate: visit.appointmentDate,
  };
}

export function consultation(api, { gate, field, check }) {
  const access = gate("patient", "doctor");
  const owner = (req) => ({ [req.role + "Id"]: req.user._id });
  async function visitFor(req) {
    const v = await Appointment.findOne({
      _id: req.params.id,
      ...owner(req),
      status: { $in: ["Approved", "Completed"] },
    }).lean();
    check(v?.doctorId && v.patientId, "Conversation unavailable.", 404);
    return { visit: v._id, doctorId: v.doctorId, patientId: v.patientId };
  }
  api.get("/consultations", access, async (req, res) => {
    const visits = await Appointment.find(
      {
        ...owner(req),
        doctorId: { $ne: null },
        status: { $in: ["Approved", "Completed"] },
      },
      "patientId doctorId hospitalId appointmentDate appointmentTime status",
    )
      .populate("patientId", "fullName")
      .populate("doctorId", "name")
      .populate("hospitalId", "hospitalName")
      .sort("-appointmentDate -appointmentTime")
      .lean();
    const activity = await Chat.aggregate([
      { $match: { ...owner(req), visit: { $in: visits.map((v) => v._id) } } },
      {
        $group: {
          _id: "$visit",
          last: { $max: "$createdAt" },
          unread: {
            $sum: {
              $cond: [
                {
                  $and: [{ $ne: ["$sender", req.role] }, { $not: ["$readAt"] }],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);
    const index = new Map(activity.map((x) => [String(x._id), x]));
    res.json(
      visits
        .filter((v) => v.patientId && v.doctorId)
        .map((v) => {
          const a = index.get(String(v._id));
          return {
            id: v._id,
            doctorId: v.doctorId._id,
            name:
              req.role === "patient" ? v.doctorId.name : v.patientId.fullName,
            hospital: v.hospitalId?.hospitalName,
            date: v.appointmentDate,
            time: v.appointmentTime,
            unread: a?.unread || 0,
            last: a?.last,
          };
        })
        .sort((a, b) => (b.last || 0) - (a.last || 0)),
    );
  });
  api.get("/consultations/:id", access, async (req, res) => {
    const match = await visitFor(req);
    if (req.query.before) match._id = { $lt: field(req.query.before, 24) };
    const rows = await Chat.find(match, "sender text createdAt readAt")
      .sort("-_id")
      .limit(51)
      .lean();
    res.json({ older: rows.length > 50, rows: rows.slice(0, 50).reverse() });
  });
  api.put("/consultations/:id/read", access, async (req, res) => {
    const match = await visitFor(req);
    await Chat.updateMany(
      {
        ...match,
        sender: { $ne: req.role },
        readAt: null,
        _id: { $lte: field(req.body.through, 24) },
      },
      { $set: { readAt: new Date() } },
    );
    res.json({ ok: true });
  });
  api.post("/consultations/:id", access, async (req, res) => {
    const match = await visitFor(req);
    await Chat.create({
      ...match,
      sender: req.role,
      text: field(req.body.text, 2000),
    });
    res.status(201).json({ ok: true });
  });
  api.get("/prescriptions/:id/pdf", access, async (req, res) => {
    const rx = await Prescription.findOne({
      _id: req.params.id,
      ...owner(req),
    }).lean();
    check(rx, "Prescription unavailable.", 404);
    if (!rx.header) {
      const visit = await Appointment.findOne({
        _id: rx.appointmentId,
        doctorId: rx.doctorId,
        patientId: rx.patientId,
      }).lean();
      const doctor = await accounts.doctor
        .findById(rx.doctorId, "name qualification medicalRegistrationNumber")
        .lean();
      rx.header = await letterhead(
        visit || { patientId: rx.patientId },
        doctor,
      );
      rx.legacy = true;
    }
    const bytes = await renderPrescription(rx);
    const filename = "HospiCare-Rx-" + rx._id + ".pdf";
    res
      .type("application/pdf")
      .set(
        "Content-Disposition",
        (req.query.download === "1" ? "attachment" : "inline") +
          '; filename="' +
          filename +
          '"',
      )
      .send(bytes);
  });
}
