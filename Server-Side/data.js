import { ngoTypes } from "../ngo-types.js";
import "dotenv/config";
import mongoose from "mongoose";
import Patient from "./models/Patient.js";
import Doctor from "./models/Doctor.js";
import Hospital from "./models/Hospital.js";
import Lab from "./models/Lab.js";
import Admin from "./models/Admin.js";
import Appointment from "./models/Appointment.js";
import Prescription from "./models/Prescription.js";
import Report from "./models/Report.js";
const NGO = mongoose.model(
  "NGO",
  new mongoose.Schema(
    {
      name: String,
      email: { type: String, unique: true },
      password: String,
      registrationNumber: String,
      city: String,
      address: String,
      phone: String,
      about: String,
      ngoType: {type:String, enum:Object.keys(ngoTypes), default:"general"},
      ngoImage: String,
      approvalStatus: { type: String, default: "Pending" },
    },
    { timestamps: true },
  ),
);
const Message = mongoose.model(
  "Message",
  new mongoose.Schema(
    {
      ngoId: { type: mongoose.Types.ObjectId, ref: "NGO" },
      patientId: { type: mongoose.Types.ObjectId, ref: "Patient" },
      message: String,
      closed: Boolean,
    },
    { timestamps: true },
  ),
);
const Notice = mongoose.model(
  "Notice",
  new mongoose.Schema({ text: String }, { timestamps: true }),
);
export const accounts = {
  ngo: NGO,
  patient: Patient,
  doctor: Doctor,
  hospital: Hospital,
  lab: Lab,
  admin: Admin,
};
for (const role of ["hospital", "lab", "ngo", "doctor"])
  accounts[role].schema.add({ gallery: { type: [String], default: [] } });
export const names = {
  patient: "fullName",
  doctor: "name",
  hospital: "hospitalName",
  lab: "labName",
  admin: "name",
  ngo: "name",
};
for (const m of Object.values(accounts))
  m.schema.add({
    avatar: String,
    emailVerified: Boolean,
    reviewPassed: Boolean,
    registrationKey: { type: String, unique: true, sparse: true },
    reviewNote: String,
    submittedAt: Date,
    submission: String,
    proofs: {
      type: [{ bytes: Buffer, type: { type: String } }],
      select: false,
    },
    disabled: Boolean,
    version: { type: Number, default: 0 },
  });
Patient.schema.add({
  favourites:{type:[String],default:[]},
  approvalStatus: { type: String, default: "Pending" },
  city: String,
  need: String,
  speciality: String,
});
Hospital.schema.add({ latitude: Number, longitude: Number });
Doctor.schema.add({ hospitalConfirmed: Boolean });
export const entities = { ...accounts, ngo: NGO };
export { Appointment, Prescription, Report, Message, Notice };
export const uri =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/hospicare_connected";
let pending;
export function connect(){return pending??=openConnection().catch(e=>{pending=null;throw e})}
async function openConnection() {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 7000,maxPoolSize:5,minPoolSize:0 });
  await Promise.all(
    [Appointment, ...Object.values(accounts)].map((m) => m.init()),
  );
}
export const days =
  "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
export const schedule = days.map((day) => ({
  day,
  startTime: "09:00",
  endTime: "17:00",
}));
export function slots(provider, date) {
  const day = days[new Date(date + "T00:00:00Z").getUTCDay()];
  const times = new Set();
  for (const s of provider.availableSlots || schedule) {
    if (s.day !== day) continue;
    const minutes = (t) => {
      const [h, m] = String(t).split(":").map(Number);
      return h * 60 + m;
    };
    for (
      let t = minutes(s.startTime);
      t + 30 <= Math.min(1440, minutes(s.endTime));
      t += 30
    ) {
      const time =
        String(Math.floor(t / 60)).padStart(2, "0") +
        ":" +
        String(t % 60).padStart(2, "0");
      const delta = Date.parse(date + "T" + time + ":00+05:30") - Date.now();
      if (delta > 0 && delta <= 31 * 86400000) times.add(time);
    }
  }
  return [...times].sort();
}
