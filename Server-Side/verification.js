import { readablePdf } from "./pdf.js";
import { accounts } from "./data.js";
import multer from "multer";
import mailer from "nodemailer";
import { randomInt, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import sharp from "sharp";
export const documents = {
  patient: ["Photo ID (mask unrelated details)"],
  doctor: [
    "Medical registration certificate",
    "Degree certificate",
    "Photo ID",
  ],
  lab: ["Lab registration or licence", "Authorised signatory ID"],
  hospital: ["Hospital registration certificate", "Authorised signatory ID"],
  ngo: ["Organisation registration certificate", "Authorised signatory ID"],
};
const Challenge = mongoose.model(
  "EmailCheck",
  new mongoose.Schema({
    owner: String,
    hash: String,
    attempts: Number,
    expires: { type: Date, expires: 0 },
  }),
);
const status = (r) =>
  r === "doctor" ? "verificationStatus" : "approvalStatus";
const Audit = mongoose.model(
  "ReviewEvent",
  new mongoose.Schema(
    {
      role: String,
      account: String,
      reviewer: String,
      decision: String,
      note: String,
      submission: String,
    },
    { timestamps: true },
  ),
);
export function verification(api, { gate, check, field, limited }) {
  api.get("/verification", gate(), async ({ user, role }, res) => {
    const u = await accounts[role]
      .findById(
        user.id,
        "emailVerified submittedAt reviewNote submission hospitalConfirmed " +
          status(role),
      )
      .lean();
    res.json({
      ...u,
      status: u[status(role)] || "Pending",
      required: documents[role],
    });
  });
  api.post(
    "/verification/send",
    gate(),
    limited,
    async ({ user, role }, res) => {
      check(documents[role] && !user.get("emailVerified"));
      const owner = role + user.id;
      check(
        !(await Challenge.exists({
          owner,
          expires: { $gt: new Date(Date.now() + 540000) },
        })),
        "Wait a minute before requesting another code.",
        429,
      );
      const code = String(randomInt(100000, 1000000));
      const demo =
        process.env.NODE_ENV !== "production" &&
        process.env.LOCAL_DEMO === "yes" &&
        /^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/hospicare_(connected|test)$/.test(
          process.env.MONGO_URI ||
            "mongodb://127.0.0.1:27017/hospicare_connected",
        );
      if (demo)
        console.log("Local demo verification for " + user.email + " " + code);
      else {
        check(
          process.env.EMAIL_USER && process.env.EMAIL_PASS,
          "Email verification needs server mail settings.",
          503,
        );
        await mailer
          .createTransport({
            service: "gmail",
            auth: {
              user: process.env.EMAIL_USER,
              pass: process.env.EMAIL_PASS,
            },
          })
          .sendMail({
            from: process.env.EMAIL_USER,
            to: user.email,
            subject: "Confirm your HospiCare email",
            text: "Your code is " + code + ". It expires in 10 minutes.",
          });
      }
      await Challenge.deleteMany({ owner });
      await Challenge.create({
        owner,
        hash: await bcrypt.hash(code, 10),
        expires: Date.now() + 600000,
        attempts: 0,
      });
      res.json({ demo });
    },
  );
  api.post(
    "/verification/confirm",
    gate(),
    limited,
    async ({ user, role, body }, res) => {
      const item = await Challenge.findOneAndUpdate(
        {
          owner: role + user.id,
          attempts: { $lt: 5 },
          expires: { $gt: new Date() },
        },
        { $inc: { attempts: 1 } },
      );
      check(
        item &&
          (await bcrypt.compare(field(body.code, 6), item.hash)) &&
          (await Challenge.findByIdAndDelete(item.id)),
        "Invalid or expired code.",
        400,
      );
      await accounts[role].updateOne({ _id: user.id }, { emailVerified: true });
      res.json({ ok: true });
    },
  );
  api.post(
    "/verification",
    gate(),
    limited,
    multer({
      limits: { files: 3, fileSize: 1200 * 1024, fields: 2 },
    }).array("proof", 3),
    async ({ role, user, files, body }, res) => {
      check(
        documents[role] && user.get("emailVerified") && body.consent === "yes",
        "Verify your email and consent first.",
        400,
      );
      check(
        files.length === documents[role].length,
        "Upload each required document.",
        400,
      );
      const docs = [];
      for (const file of files) {
        const b = file.buffer;
        if (await readablePdf(b)) docs.push({ type: "pdf", bytes: b });
        else {
          try {
            const img = sharp(b, { limitInputPixels: 16000000 });
            if (!["png", "jpeg"].includes((await img.metadata()).format))
              throw Error();
            docs.push({
              type: "jpg",
              bytes: await img
                .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
                .jpeg({ quality: 90 })
                .toBuffer(),
            });
          } catch {
            check(false, "Use a valid PDF, JPG or PNG for each document.", 400);
          }
        }
      }
      check(
        new Set(docs.map((x) => x.bytes.toString("base64"))).size ===
          docs.length,
        "Upload a different document for each requirement.",
        400,
      );
      const result = await accounts[role].updateOne(
        {
          _id: user.id,
          $or: [
            { [status(role)]: { $ne: "Approved" } },
            { reviewPassed: { $ne: true } },
          ],
          submission: null,
        },
        {
          proofs: docs,
          submittedAt: new Date(),
          submission: randomUUID(),
          reviewNote: "",
          [status(role)]: "Pending",
        },
      );
      check(
        result.modifiedCount,
        "Already submitted. Refresh to see your status.",
        409,
      );
      res.json({ ok: true });
    },
  );
  api.put(
    "/affiliation/:id",
    gate("hospital"),
    async ({ user, params, body }, res) => {
      const confirm = body.confirm === true;
      const patch = confirm
        ? { hospitalConfirmed: true }
        : {
            hospitalConfirmed: false,
            reviewPassed: false,
            verificationStatus: "Rejected",
            reviewNote:
              "Hospital declined or revoked affiliation. Contact the hospital.",
            submission: null,
            proofs: [],
          };
      check(
        await accounts.doctor.findOneAndUpdate(
          { _id: params.id, hospitalId: user.id },
          patch,
        ),
      );
      await Audit.create({
        role: "doctor",
        account: params.id,
        reviewer: user.id,
        decision: confirm ? "Affiliated" : "Declined",
      });
      res.json({ ok: true });
    },
  );
  api.get(
    "/evidence/:role/:id/:submission/:index",
    gate("admin"),
    async ({ params: p, user }, res) => {
      check(Object.hasOwn(documents, p.role));
      const u = await accounts[p.role]
        .findOne({ _id: p.id, submission: p.submission })
        .select("+proofs");
      const file = u?.get("proofs")?.[Number(p.index)];
      check(file?.bytes, "Document unavailable.", 404);
      await Audit.create({
        role: p.role,
        account: p.id,
        reviewer: user.id,
        decision: "Opened " + p.index,
        submission: p.submission,
      });
      res
        .attachment("proof-" + p.index + "." + file.type)
        .send(Buffer.from(file.bytes));
    },
  );
  api.get("/audit", gate("admin"), async (req, res) =>
    res.json(await Audit.find().sort("-createdAt").limit(100)),
  );
  api.put(
    "/accounts/:role/:id",
    gate("admin"),
    async ({ params: { role, id }, user, body }, res) => {
      check(Object.hasOwn(documents, role));
      const M = accounts[role],
        key = status(role),
        u = await M.findById(id).select("+proofs");
      check(u, "Missing account", 404);
      const decision = body.status;
      const filter = {
        _id: id,
        [key]: u.get(key),
        submission: u.get("submission") || null,
      };
      const patch = {};
      if (
        role === "patient" &&
        u.get(key) === "Approved" &&
        u.get("reviewPassed")
      ) {
        check(["Blocked", "Approved"].includes(decision));
        patch.disabled = decision === "Blocked";
      } else {
        check(["Approved", "Rejected", "Blocked"].includes(decision));
        if (decision === "Approved") {
          check(
            u.get("emailVerified") &&
              u.get("submission") &&
              body.submission === u.get("submission") &&
              u.get("proofs")?.length === documents[role].length &&
              body.reviewed === true,
            "Review the submitted documents first.",
            409,
          );
          const checked = await Audit.distinct("decision", {
            submission: body.submission,
            reviewer: user.id,
          });
          check(
            documents[role].every((_, i) => checked.includes("Opened " + i)),
            "Download and inspect each document first.",
            409,
          );
          if (role === "doctor") {
            filter.hospitalConfirmed = true;
            check(
              u.get("hospitalConfirmed") &&
                (await accounts.hospital.exists({
                  _id: u.hospitalId,
                  approvalStatus: "Approved",
                  reviewPassed: true,
                })),
              "Awaiting hospital confirmation.",
              409,
            );
          }
        }
        patch.reviewPassed = decision === "Approved";
        patch[key] =
          decision === "Approved"
            ? "Approved"
            : role === "lab"
              ? "Blocked"
              : "Rejected";
        patch.submission = null;
        patch.proofs = [];
        patch.submittedAt = null;
      }
      if (decision === "Approved" && role !== "patient") {
        const numberField =
          role === "doctor"
            ? "medicalRegistrationNumber"
            : "registrationNumber";
        check(u.get(numberField), "A registration number is required.", 400);
        patch.registrationKey =
          role + ":" + u.get(numberField).replace(/\s/g, "").toUpperCase();
      }
      const note = field(body.note, 400);
      patch.reviewNote = note;
      check(
        (await M.updateOne(filter, patch, { runValidators: true }))
          .matchedCount,
        "This request changed. Refresh.",
        409,
      );
      await Audit.create({
        role,
        account: id,
        reviewer: user.id,
        decision,
        note,
        submission: u.get("submission"),
      });
      res.json({ ok: true });
    },
  );
}
