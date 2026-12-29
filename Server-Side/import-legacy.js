import {saveFile} from "./files.js"
// Run against a staging copy only. No update unless explicitly enabled.
import mongoose from "mongoose";
import { accounts, Appointment, Report, uri } from "./data.js";
import { storePhoto, photoPattern } from "./extras.js";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
const apply = process.argv.includes("--apply");
if (
  !process.env.MONGO_URI ||
  process.env.NODE_ENV === "production" ||
  (apply && process.env.CONFIRM_STAGING !== "yes")
)
  throw Error(
    "Set MONGO_URI to a staging copy. Apply also needs CONFIRM_STAGING=yes.",
  );
await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
const counts = {};
function count(k) {
  counts[k] = (counts[k] || 0) + 1;
}
async function readLegacy(key) {
  const base = await fs.realpath(process.env.LEGACY_UPLOADS);
  const filename = await fs.realpath(
    path.resolve(
      base,
      String(key)
        .replaceAll("\\", "/")
        .replace(/^\/?uploads\//i, ""),
    ),
  );
  const relative = path.relative(base, filename);
  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    (await fs.stat(filename)).size > 5242880
  )
    throw Error("Invalid path or size");
  return fs.readFile(filename);
}
try {
  for await (const v of Appointment.find({
    status: { $in: ["Pending", "Approved", "Completed"] },
    slotKey: { $exists: false },
  })
    .lean()
    .cursor()) {
    const d = v.appointmentDate,
      t = v.appointmentTime;
    if (
      !/^\d{4}-\d\d-\d\d$/.test(d) ||
      !/^([0-1]\d|2[0-3]):(00|30)$/.test(t) ||
      !Number.isFinite(Date.parse(d)) ||
      new Date(d).toISOString().slice(0, 10) !== d ||
      !v.patientId ||
      !(v.doctorId || v.labId)
    ) {
      count("appointments needing manual date/time or ID review");
      continue;
    }
    const suffix = ":" + d + ":" + t;
    const slotKey = (v.doctorId || v.labId) + suffix,
      patientKey = v.patientId + suffix;
    if (await Appointment.exists({ $or: [{ slotKey }, { patientKey }] })) {
      count("conflicting appointments");
      continue;
    }
    count("eligible booking keys");
    if (apply)
      await Appointment.updateOne(
        { _id: v._id },
        { $set: { slotKey, patientKey } },
      );
  }
  for (const r of ["doctor", "lab", "hospital"]) {
    const M = accounts[r],
      key = r + "Image";
    for await (const u of M.find().lean().cursor()) {
      if (!u.password) count("accounts needing password setup");
      if (
        !u[key] ||
        photoPattern.test(u[key]) ||
        !String(u[key]).includes("uploads")
      )
        continue;
      count("old listing photos");
      if (apply && process.env.LEGACY_UPLOADS) {
        try {
          const next = await storePhoto(await readLegacy(u[key]));
          await M.updateOne({ _id: u._id }, { $set: { [key]: next } });
        } catch {
          count("photos needing manual review");
        }
      }
    }
  }
  for await (const item of Report.find().lean().cursor()) {
    if (/^[a-f0-9]{48}\.pdf$/.test(item.reportFile)) continue;
    count("old report paths");
    if (apply && process.env.LEGACY_UPLOADS) {
      try {
        const pdf = await readLegacy(item.reportFile);
        if (pdf.subarray(0, 5).toString() !== "%PDF-")
          throw Error("Expected PDF");
        const name = randomBytes(24).toString("hex") + ".pdf";
        
        await saveFile(name,pdf);
        await Report.updateOne(
          { _id: item._id },
          { $set: { reportFile: name } },
        );
      } catch {
        count("reports needing manual review");
      }
    }
  }
  counts["separate user accounts needing manual reconciliation"] =
    await mongoose.connection.collection("users").countDocuments();
  console.table(counts);
  console.log(
    apply
      ? "Staging changes applied. Review skipped records before rollout."
      : "Read-only inventory. No data changed.",
  );
} finally {
  await mongoose.disconnect();
}
