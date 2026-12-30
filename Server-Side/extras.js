import { OAuth2Client } from "google-auth-library";
import { randomBytes } from "node:crypto";
import multer from "multer";
import sharp from "sharp";
import {saveFile,removeFile,sendFile} from "./files.js";

import { accounts } from "./data.js";
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL } =
  process.env;
export const googleEnabled = Boolean(
  GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && GOOGLE_CALLBACK_URL,
);
export const photoPattern = /^[a-f0-9]{48}\.webp$/;
export async function storePhoto(input) {
  const image = sharp(input, { limitInputPixels: 20000000 });
  if (!["jpeg", "png", "webp"].includes((await image.metadata()).format))
    throw Error("Unsupported file");

  const filename = randomBytes(24).toString("hex") + ".webp";
  const bytes=await image
    .rotate()
    .resize(960, 800, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();
  await saveFile(filename,bytes);
  return filename;
}
export function extras(api, { gate, limited, check, signIn }) {
  if (googleEnabled) {
    const client = new OAuth2Client(
      GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      GOOGLE_CALLBACK_URL,
    );
    api.get("/google", limited, (req, res) => {
      const role = req.query.role;
      check(typeof role === "string" && Object.hasOwn(accounts, role));
      const state = randomBytes(32).toString("hex");
      req.session.oauth = { role, state, expiry: Date.now() + 300000 };
      res.redirect(
        client.generateAuthUrl({
          scope: ["openid", "email"],
          prompt: "select_account",
          state,
        }),
      );
    });
    api.get("/google/callback", limited, async (req, res) => {
      const { role, state, expiry } = req.session.oauth || {};
      delete req.session.oauth;
      try {
        check(state && state === req.query.state && expiry > Date.now());
        const { tokens } = await client.getToken(req.query.code);
        const ticket = await client.verifyIdToken({
          idToken: tokens.id_token,
          audience: GOOGLE_CLIENT_ID,
        });
        const p = ticket.getPayload();
        check(
          p.email_verified &&
            p.email &&
            (p.hd || p.email.endsWith("@gmail.com")),
        );
        const user = await accounts[role].findOne({
          email: p.email.toLowerCase(),
        });
        check(user && (!user.googleId || user.googleId === p.sub));
        await signIn(req, role, user);
        res.redirect(role === "admin" ? "/admin/dashboard" : "/dashboard");
      } catch {
        const path = role === "admin" ? "/admin/login" : role && role !== "patient" ? "/provider/login" : "/login";
        res.redirect(path + "?googleError=1&role=" + encodeURIComponent(role || "patient"));
      }
    });
  }
  api.get("/avatar", gate(), async (req, res) => {
    const file = req.user.get("avatarFile");
    check(photoPattern.test(file) && req.query.v === file, "Photo unavailable", 404);
    await sendFile(res, file);
  });
  api.post("/avatar", gate(),
    multer({ limits: { fileSize: 4 * 1024 * 1024, files: 1 } }).single("file"),
    async (req, res) => {
      let file;
      try {
        file = await storePhoto(req.file.buffer);
      } catch {
        check(false, "Choose a JPG, PNG or WebP up to 4 MB and 20 megapixels.", 400);
      }
      let previous;
      try {
        previous = await accounts[req.role].findByIdAndUpdate(
          req.user.id, { $set: { avatarFile: file } }, { returnDocument: "before" }
        );
        check(previous, "Account unavailable", 404);
      } catch (error) {
        await removeFile(file).catch(() => {});
        throw error;
      }
      if (photoPattern.test(previous.get("avatarFile")))
        await removeFile(previous.get("avatarFile")).catch(() => {});
      res.json({ ok: true });
    });
  api.post(
    "/photo",
    gate("doctor", "hospital", "lab"),
    multer({ limits: { fileSize: 4 * 1024 * 1024 } }).single("file"),
    async (req, res) => {
      let file;
      try {
        file = await storePhoto(req.file.buffer);
      } catch {
        check(
          false,
          "Choose a JPG, PNG or WebP up to 4 MB and 20 megapixels.",
          400,
        );
      }
      const key = req.role + "Image";
      await accounts[req.role].updateOne({ _id: req.user.id }, { [key]: file });
      if (photoPattern.test(req.user[key]))
        await removeFile(req.user[key]).catch(() => {});
      res.json({ ok: true });
    },
  );
  api.get("/photo/:role/:id/:file", async (req, res) => {
    const { role, id, file } = req.params;
    check(
      ["doctor", "hospital", "lab"].includes(role) && photoPattern.test(file),
    );
    check(
      await accounts[role].exists({
        _id: id,
        [role + "Image"]: file,
        reviewPassed: true,
        [role === "doctor" ? "verificationStatus" : "approvalStatus"]:
          "Approved",
      }),
    );
    await sendFile(res,file);
  });
}
