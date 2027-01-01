import mongoose from "mongoose";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { storePhoto } from "./extras.js";
import { removeFile, sendFile } from "./files.js";
import { gateway, ready } from "./payments.js";

const { Schema } = mongoose;
const itemSchema = new Schema({
  name: String,
  category: String,
  pack: String,
  description: String,
  price: Number,
  stock: Number,
  rx: Boolean,
  visible: Boolean,
  photo: String,
  demo: Boolean,
});
const Shop = mongoose.model(
  "MedicineCatalogue",
  new Schema({
    _id: String,
    enabled: Boolean,
    items: [itemSchema],
    revision: { type: Number, default: 0 },
    holds: [String],
  }),
);
const Basket = mongoose.model(
  "MedicineBasket",
  new Schema({
    _id: String,
    wishlist: [String],
    cart: [{ _id: false, id: String, qty: Number }],
    token: String,
  }),
);
const orderSchema = new Schema(
  {
    _id: String,
    patientId: Schema.Types.ObjectId,
    lines: [
      {
        _id: false,
        id: String,
        name: String,
        price: Number,
        pack: String,
        qty: Number,
        rx: Boolean,
        demo: Boolean,
      },
    ],
    total: Number,
    name: String,
    phone: String,
    address: String,
    pin: String,
    method: String,
    status: String,
    proof: { type: String, select: false },
    checkedBy: String,
    paidAt: Date,
    checkout: { type: String, select: false },
    paymentId: String,
  },
  { timestamps: true },
);
orderSchema.index({ patientId: 1, updatedAt: -1 });
export const MedOrder = mongoose.model("MedicineOrder", orderSchema);
export const MedReview = mongoose.model(
  "MedicineReview",
  new Schema(
    {
      _id: String,
      item: String,
      rating: Number,
      comment: String,
      status: String,
    },
    { timestamps: true },
  ),
);
const upload = multer({
  limits: { files: 1, fileSize: 4 * 1024 * 1024, fields: 16 },
}).single("file");
const test = ready && process.env.RAZORPAY_KEY_ID.startsWith("rzp_test_");
const samples = [
  ["DemoCare tablets", "Everyday care", "10 tablets", 69],
  ["DemoHydrate sachets", "Everyday care", "6 sachets", 90],
  ["DemoVita C", "Nutrition", "30 tablets", 249],
  ["DemoVita D", "Nutrition", "15 capsules", 189],
  ["DemoShield strips", "First aid", "20 strips", 120],
  ["DemoShield gauze", "First aid", "5 pads", 75],
  ["DemoCalm lotion", "Skin care", "100 ml", 199],
  ["DemoDerm cream", "Skin care", "50 g", 155],
  ["DemoRx tablets", "Prescription", "10 tablets", 295],
].map(([name, category, pack, price], i) => ({
  name,
  category,
  pack,
  price,
  stock: 25,
  rx: i === 8,
  visible: true,
  demo: true,
  description: "Fictional listing for testing only.",
}));
const load = () => Shop.findById("main").lean();
const id = (x) => String(x._id);
const clean = (f) =>
  f && removeFile(f).catch(() => console.warn("Store asset cleanup failed"));
const viewOrder = (o) => {
  const { checkout, proof, ...row } = o.toObject();
  return { ...row, pending: !!checkout && !o.paidAt };
};
const unavailable = "Store not available";
export function medicineStore(api, { gate, check, field, limit }) {
  const admin = gate("admin"),
    patient = gate("patient"),
    both = gate("patient", "admin");
  async function open(req, res, next) {
    req.shop = await load();
    check(req.shop?.enabled, unavailable, 409);
    next();
  }
  async function image(file) {
    try {
      return await storePhoto(file.buffer);
    } catch {
      check(
        false,
        "Choose a JPG, PNG or WebP under 4 MB and 20 megapixels.",
        400,
      );
    }
  }
  api.get("/store", async (req, res) => {
    const s = await load();
    if (!s?.enabled) return res.json({ enabled: false });
    const items = s.items.filter((x) => x.visible);
    const reviews = await MedReview.find(
      { status: "Published", item: { $in: items.map(id) } },
      "-_id item rating comment updatedAt",
    )
      .sort("-updatedAt")
      .lean();
    res.json({ enabled: true, items, reviews, ready, test });
  });
  api.get("/store/photo/:file", async (req, res) => {
    check(
      await Shop.exists({
        _id: "main",
        enabled: true,
        items: { $elemMatch: { visible: true, photo: req.params.file } },
      }),
      "Photo unavailable.",
      404,
    );
    await sendFile(res, req.params.file);
  });
  api.get("/store/manage", admin, async (req, res) => {
    const s = await load();
    const reviews = await MedReview.find().sort("-updatedAt").lean();
    res.json({
      enabled: !!s?.enabled,
      items: s?.items || [],
      revision: s?.revision || 0,
      reviews,
      ready,
      test,
    });
  });
  api.put("/store/enabled", admin, async (req, res) => {
    const enabled = req.body?.enabled;
    check(typeof enabled === "boolean", "Choose enabled or disabled.", 400);
    await Shop.updateOne(
      { _id: "main" },
      { $set: { enabled }, $inc: { revision: 1 } },
      { upsert: true },
    );
    res.json({ enabled });
  });
  api.post("/store/samples", admin, async (req, res) => {
    await Shop.updateOne(
      { _id: "main" },
      { $setOnInsert: { enabled: false } },
      { upsert: true },
    );
    const r = await Shop.updateOne(
      { _id: "main", "items.0": { $exists: false } },
      { $push: { items: { $each: samples } }, $inc: { revision: 1 } },
    );
    check(r.modifiedCount, "Load samples only into an empty catalogue.", 409);
    res.json({ ok: true });
  });
  api.put("/store/hide-samples", admin, async (req, res) => {
    await Shop.updateOne(
      { _id: "main" },
      { $set: { "items.$[sample].visible": false }, $inc: { revision: 1 } },
      { arrayFilters: [{ "sample.demo": true }] },
    );
    res.json({ ok: true });
  });
  api.post("/store/items", admin, upload, async (req, res) => {
    const b = req.body || {};
    const price = Number(b.price),
      stock = Number(b.stock);
    check(
      Number.isInteger(price) &&
        price > 0 &&
        price <= 100000 &&
        Number.isInteger(stock) &&
        stock >= 0 &&
        stock <= 1000000,
      "Enter a whole rupee price and valid stock.",
      400,
    );
    check(
      ["true", "false"].includes(String(b.rx)) &&
        ["true", "false"].includes(String(b.visible)),
      "Select prescription and visibility settings.",
      400,
    );
    const data = {
      name: field(b.name, 90),
      pack: field(b.pack, 70),
      category: field(b.category, 50),
      description: field(b.description, 800),
      price,
      stock,
      rx: String(b.rx) === "true",
      visible: String(b.visible) === "true",
    };
    await Shop.updateOne(
      { _id: "main" },
      { $setOnInsert: { enabled: false } },
      { upsert: true },
    );
    const shop = await load(),
      old = shop.items.find((x) => id(x) === b.id);
    check(!b.id || old, "Unknown product.", 404);
    check(
      Number(b.revision) === shop.revision,
      "Inventory changed. Refresh before saving.",
      409,
    );
    const photo = req.file ? await image(req.file) : old?.photo;
    const row = { ...old, ...data, photo };
    const update = old
      ? { $set: { "items.$": row } }
      : { $push: { items: row } };
    const r = await Shop.updateOne(
      {
        _id: "main",
        revision: shop.revision,
        ...(old ? { "items._id": old._id } : {}),
      },
      { ...update, $inc: { revision: 1 } },
    );
    if (!r.modifiedCount) {
      if (req.file) await clean(photo);
      check(false, "Inventory changed. Refresh and retry.", 409);
    }
    if (old && req.file) await clean(old.photo);
    res.json({ ok: true });
  });
  api.get("/store/basket", patient, open, async (req, res) => {
    const basket = (await Basket.findById(req.user.id).lean()) || {
      cart: [],
      wishlist: [],
    };
    const mine = await MedReview.find({
      _id: { $in: req.shop.items.map((x) => req.user.id + "-" + id(x)) },
    }).lean();
    res.json({ ...basket, mine });
  });
  api.put("/store/basket", patient, open, async (req, res) => {
    const b = req.body || {},
      key = req.user.id;
    check(
      typeof b.id === "string" && /^[0-9a-f]{24}$/.test(b.id),
      "Invalid product.",
      400,
    );
    const product = req.shop.items.find((x) => id(x) === b.id && x.visible);
    await Basket.updateOne(
      { _id: key },
      { $setOnInsert: { token: randomUUID() } },
      { upsert: true },
    );
    if (typeof b.saved === "boolean") {
      check(!b.saved || product, "Product unavailable.", 409);
      await Basket.updateOne(
        { _id: key },
        b.saved
          ? { $addToSet: { wishlist: b.id } }
          : { $pull: { wishlist: b.id } },
      );
    } else {
      check(
        Number.isInteger(b.qty) &&
          b.qty >= 0 &&
          b.qty <= 99 &&
          (!b.qty || product?.stock >= b.qty),
        "Check available quantity.",
        409,
      );
      const basket = await Basket.findById(key).lean();
      const cart = basket.cart.filter((x) => x.id !== b.id);
      if (b.qty) cart.push({ id: b.id, qty: b.qty });
      check(cart.length <= 40, "Cart limit is 40 different items.", 400);
      const r = await Basket.updateOne(
        { _id: key, token: basket.token },
        { $set: { cart, token: randomUUID() } },
      );
      check(r.modifiedCount, "Cart changed. Refresh and retry.", 409);
    }
    res.json({ ok: true });
  });
  api.post("/store/orders", patient, open, limit, upload, async (req, res) => {
    const b = req.body || {},
      s = req.shop;
    const basket = await Basket.findById(req.user.id).lean();
    check(
      basket?.cart.length && b.token === basket.token,
      "Your cart changed. Refresh to see the current order.",
      409,
    );
    check(
      !(await MedOrder.exists({ _id: basket.token })),
      "This order was already submitted.",
      409,
    );
    const inc = { revision: 1 };
    const lines = basket.cart.map(({ id: key, qty }) => {
      const i = s.items.findIndex((x) => id(x) === key);
      const x = s.items[i];
      check(
        x?.visible && x.stock >= qty,
        "Item unavailable. Refresh and check stock.",
        409,
      );
      inc["items." + i + ".stock"] = -qty;
      return {
        id: key,
        name: x.name,
        pack: x.pack,
        qty,
        price: x.price,
        rx: x.rx,
        demo: x.demo,
      };
    });
    const total = lines.reduce((sum, x) => sum + x.price * x.qty, 0);
    check(
      total === Number(b.total) && total <= 100000,
      "Check the updated price and ₹1,00,000 order limit.",
      409,
    );
    const rx = lines.some((x) => x.rx);
    check(!rx || req.file, "Upload your prescription for review.", 400);
    check(
      b.method === "COD" ||
        (b.method === "Online" &&
          ready &&
          (test || !lines.some((x) => x.demo))),
      "Payment option unavailable.",
      409,
    );
    const phone = field(b.phone, 18).replace(/[ -]/g, ""),
      pin = field(b.pin, 6);
    check(
      /^(?:\+91)?[6-9]\d{9}$/.test(phone) && /^[1-9]\d{5}$/.test(pin),
      "Check mobile number and PIN code.",
      400,
    );
    const data = {
      _id: basket.token,
      patientId: req.user._id,
      name: field(b.name, 100),
      phone,
      pin,
      address: field(b.address, 400),
      lines,
      total,
      method: b.method,
      status: rx ? "Review" : "Placed",
    };
    if (rx) data.proof = await image(req.file);
    // One atomic inventory update reserves every line, even on standalone MongoDB.
    const held = await Shop.updateOne(
      {
        _id: "main",
        enabled: true,
        revision: s.revision,
        holds: { $ne: data._id },
      },
      { $inc: inc, $push: { holds: data._id } },
    );
    if (!held.modifiedCount) {
      await clean(data.proof);
      check(
        false,
        "Store or stock changed. Refresh to check your orders.",
        409,
      );
    }
    try {
      await MedOrder.create(data);
    } catch (e) {
      if (!(await MedOrder.exists({ _id: data._id }))) {
        await release(data, true);
        await clean(data.proof);
      }
      throw e;
    }
    await Basket.updateOne(
      { _id: req.user.id, token: data._id },
      { $set: { cart: [], token: randomUUID() } },
    );
    res.status(201).json({ id: data._id });
  });
  async function release(order, restore) {
    const inc = { revision: 1 };
    if (restore) {
      const shop = await load();
      for (const line of order.lines) {
        const i = shop.items.findIndex((x) => id(x) === line.id);
        if (i >= 0) inc["items." + i + ".stock"] = line.qty;
      }
    }
    await Shop.updateOne(
      { _id: "main", holds: order._id },
      { $pull: { holds: order._id }, $inc: inc },
    );
  }
  const scope = (req) =>
    req.role === "admin" ? {} : { patientId: req.user._id };
  api.get("/store/status", async (req, res) =>
    res.json({
      enabled: !!(await Shop.exists({ _id: "main", enabled: true })),
    }),
  );
  api.get("/store/orders", both, async (req, res) => {
    const orders = await MedOrder.find(scope(req))
      .select("+checkout")
      .sort("-createdAt");
    res.json(orders.map(viewOrder));
  });
  api.get("/store/orders/:id/proof", both, async (req, res) => {
    const order = await MedOrder.findOne({
      ...scope(req),
      _id: req.params.id,
    }).select("+proof");
    check(order?.proof, "Prescription unavailable.", 404);
    await sendFile(res, order.proof);
  });
  api.put("/store/orders/:id", both, async (req, res) => {
    const status = req.body?.status;
    const row = await MedOrder.findOne({
      ...scope(req),
      _id: req.params.id,
    }).select("+checkout");
    check(row, "Order not found.", 404);
    const cancel = status === "Cancelled";
    if (cancel)
      check(
        ["Review", "Placed"].includes(row.status) &&
          !row.paidAt &&
          !row.checkout,
        "Only unpaid orders without an open payment can be cancelled.",
        409,
      );
    else {
      check(req.role === "admin");
      check(
        {
          Review: "Placed",
          Placed: "Packed",
          Packed: "Shipped",
          Shipped: "Delivered",
        }[row.status] === status,
        "Invalid order transition.",
        409,
      );
      check(
        row.method === "COD" || row.paidAt || row.status === "Review",
        "Verify payment first.",
        409,
      );
    }
    const changes = { status };
    if (row.status === "Review" && !cancel) changes.checkedBy = req.user.id;
    if (status === "Delivered" && row.method === "COD")
      changes.paidAt = new Date();
    const r = await MedOrder.updateOne(
      {
        _id: row.id,
        status: row.status,
        checkout: row.checkout || null,
        paidAt: row.paidAt || null,
      },
      { $set: changes },
    );
    check(r.modifiedCount, "Order changed. Refresh and retry.", 409);
    if (cancel || status === "Delivered") await release(row, cancel);
    res.json({ ok: true });
  });
  api.put("/store/reviews/:id", patient, open, async (req, res) => {
    const item = req.params.id,
      b = req.body || {};
    check(
      Number.isInteger(b.rating) && b.rating >= 1 && b.rating <= 5,
      "Choose 1 to 5 stars.",
      400,
    );
    check(
      await MedOrder.exists({
        patientId: req.user._id,
        status: "Delivered",
        "lines.id": item,
      }),
      "Only verified buyers can review delivered products.",
    );
    await MedReview.updateOne(
      { _id: req.user.id + "-" + item },
      {
        $set: {
          item,
          rating: b.rating,
          comment: field(b.comment, 600),
          status: "Pending",
        },
      },
      { upsert: true },
    );
    res.json({ ok: true });
  });
  api.put("/store/moderate/:id", admin, async (req, res) => {
    const b = req.body || {};
    check(
      ["Published", "Rejected"].includes(b.status),
      "Choose a decision.",
      400,
    );
    const r = await MedReview.updateOne(
      { _id: req.params.id, updatedAt: b.updatedAt },
      { $set: { status: b.status } },
    );
    check(r.modifiedCount, "Review changed. Refresh and retry.", 409);
    res.json({ ok: true });
  });
  api.post("/store/orders/:id/pay", both, async (req, res) => {
    check(ready, "Online checkout is not configured.", 503);
    const filter = {
      _id: req.params.id,
      ...scope(req),
      method: "Online",
      status: "Placed",
      paidAt: null,
    };
    let row = await MedOrder.findOne(filter).select("+checkout");
    check(row, "Order is not awaiting payment.", 409);
    check(
      test || !row.lines.some((x) => x.demo),
      "Sample products cannot accept live payments.",
      409,
    );
    const start = req.body?.start === true && req.role === "patient";
    if (start) check((await load())?.enabled, unavailable, 409);
    let fresh = false;
    if (!row.checkout) {
      check(start, "No checkout yet.", 409);
      row = await MedOrder.findOneAndUpdate(
        { ...filter, checkout: null },
        { $set: { checkout: randomUUID() } },
        { new: true },
      ).select("+checkout");
      check(row, "Refresh the order.", 409);
      fresh = true;
    }
    const ref = row.checkout,
      amount = row.total * 100,
      match = { ...filter, checkout: ref };
    let link;
    try {
      if (!fresh)
        link = (
          await gateway("?reference_id=" + encodeURIComponent(ref))
        ).payment_links.find((x) => x.reference_id === ref);
      if (!link && start)
        link = await gateway("", {
          reference_id: ref,
          amount,
          currency: "INR",
          description: "HospiCare store order",
          accept_partial: false,
          expire_by: Math.floor(Date.now() / 1000) + 3600,
        });
    } catch (e) {
      if (fresh && [400, 401, 403, 422].includes(e.http))
        await MedOrder.updateOne(match, { $unset: { checkout: 1 } });
      check(false, "Payment service unavailable. Retry this same order.", 503);
    }
    check(
      link &&
        link.amount === amount &&
        link.currency === "INR" &&
        link.reference_id === ref,
      "Unable to verify payment. Retry this order.",
      409,
    );
    if (link.status === "paid" && link.amount_paid === amount) {
      await MedOrder.updateOne(match, {
        $set: { paidAt: new Date(), paymentId: link.id },
      });
      return res.json({ message: "Payment verified." });
    }
    if (
      ["expired", "cancelled"].includes(link.status) &&
      link.amount_paid === 0
    ) {
      await MedOrder.updateOne(match, { $unset: { checkout: 1 } });
      return res.json({
        message: "Payment link closed. You can retry or cancel.",
      });
    }
    if (
      start &&
      link.status === "created" &&
      /^https:\/\/(?:rzp\.io|rzp\.io\.in|rzp\.to|[a-z0-9.-]+\.razorpay\.com)\//i.test(
        link.short_url,
      )
    )
      return res.json({ url: link.short_url });
    res.json({ message: "Payment pending. Check again after checkout." });
  });
}
