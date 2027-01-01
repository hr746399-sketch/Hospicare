import { randomUUID } from "node:crypto";
import { Appointment } from "./data.js";

const key = process.env.RAZORPAY_KEY_ID,
  secret = process.env.RAZORPAY_KEY_SECRET;
const ready = Boolean(
  key &&
    secret &&
    (/^rzp_test_/.test(key) ||
      (/^rzp_live_/.test(key) && process.env.HC_LIVE_PAYMENTS === "yes")),
);
async function gateway(path, body) {
  const result = await fetch(
    "https://api.razorpay.com/v1/payment_links" + path,
    {
      signal: AbortSignal.timeout(6500),
      redirect: "error",
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization:
          "Basic " + Buffer.from(key + ":" + secret).toString("base64"),
      },
      body: body && JSON.stringify(body),
    },
  );
  if (!result.ok)
    throw Object.assign(Error("Checkout failed"), { http: result.status });
  return result.json();
}
export function payments(api, { gate, check }) {
  const team = ["doctor", "hospital", "lab", "admin"];
  const scope = (req) => ({
    status: "Completed",
    ...(req.role === "admin" ? {} : { [req.role + "Id"]: req.user.id }),
  });
  const unpaid = (req) => ({ ...scope(req), _id: req.params.id, paidAt: null });
  api.get("/billing", gate("patient", ...team), async (req, res) => {
    const bills = await Appointment.find(
      scope(req),
      "appointmentDate appointmentTime doctorId labId hospitalId fee paymentMode paidAt paidVia +checkout",
    )
      .populate("doctorId", "name")
      .populate("labId", "labName")
      .populate("hospitalId", "hospitalName")
      .sort("-appointmentDate")
      .lean();
    res.json({
      ready,
      test: ready && key.startsWith("rzp_test_"),
      bills: bills.map(({ checkout, ...b }) => ({
        ...b,
        pending: !!checkout && !b.paidAt,
      })),
    });
  });
  api.put("/billing/:id/quote", gate("lab", "admin"), async (req, res) => {
    const fee = req.body.fee;
    check(
      Number.isInteger(fee) && fee >= 1 && fee <= 100000,
      "Invalid fee.",
      400,
    );
    const result = await Appointment.updateOne(
      {
        ...unpaid(req),
        labId: { $ne: null },
        ...(req.role === "lab" ? { labId: req.user.id } : {}),
        checkout: null,
        fee: null,
      },
      { $set: { fee } },
    );
    check(result.matchedCount, "Fee already set or bill unavailable.", 409);
    res.json({ ok: true });
  });
  api.put("/billing/:id/cash", gate(...team), async (req, res) => {
    const result = await Appointment.updateOne(
      { ...unpaid(req), checkout: null, fee: { $gt: 0 } },
      {
        $set: {
          paidVia: "facility",
          paidAt: new Date(),
          receivedBy: req.role + "-" + req.user.id,
        },
      },
    );
    check(
      result.matchedCount,
      "Check the bill and any open checkout first.",
      409,
    );
    res.json({ ok: true });
  });
  api.post(
    "/billing/:id/online",
    gate("patient", ...team),
    async (req, res) => {
      check(ready, "Online checkout is not configured.", 503);
      const create = req.role === "patient" && req.body?.start === true;
      let bill = await Appointment.findOne(unpaid(req)).select("+checkout");
      check(
        bill && bill.fee >= 1 && Number.isSafeInteger(bill.fee * 100),
        "No outstanding bill.",
        409,
      );
      let fresh = false;
      if (!bill.checkout) {
        check(create, "No open checkout.", 409);
        bill = await Appointment.findOneAndUpdate(
          { ...unpaid(req), checkout: null, fee: bill.fee },
          { $set: { checkout: randomUUID() } },
          { returnDocument: "after" },
        ).select("+checkout");
        check(bill, "Refresh to see the current bill.", 409);
        fresh = true;
      }
      const ref = bill.checkout,
        amount = bill.fee * 100;
      let link;
      try {
        if (!fresh) {
          const data = await gateway(
            "?reference_id=" + encodeURIComponent(ref),
          );
          link = data.payment_links.find((x) => x.reference_id === ref);
        }
        if (!link && create)
          link = await gateway("", {
            amount,
            currency: "INR",
            reference_id: ref,
            description: "HospiCare visit",
            accept_partial: false,
            expire_by: Math.floor(Date.now() / 1000) + 3600,
          });
      } catch (e) {
        // A rejected first request has no payable URL. Keep ambiguous timeouts reserved.
        if (fresh && [400, 401, 403, 422].includes(e.http)) {
          await Appointment.updateOne(
            { ...unpaid(req), checkout: ref },
            { $unset: { checkout: 1 } },
          );
        }
        check(
          false,
          "Gateway unavailable. Retry with the same bill to reconcile payment.",
          503,
        );
      }
      check(
        link &&
          link.reference_id === ref &&
          link.amount === amount &&
          link.currency === "INR",
        "Unable to verify checkout. Retry shortly.",
        409,
      );
      const match = { ...unpaid(req), checkout: ref, fee: bill.fee };
      if (link.status === "paid" && link.amount_paid === amount) {
        await Appointment.updateOne(match, {
          $set: { paidAt: new Date(), paidVia: "online", receivedBy: link.id },
        });
        return res.json({ message: "Payment verified." });
      }
      if (
        ["cancelled", "expired"].includes(link.status) &&
        link.amount_paid === 0
      ) {
        await Appointment.updateOne(match, { $unset: { checkout: 1 } });
        return res.json({
          message: "Checkout closed. Choose a payment method again.",
        });
      }
      if (
        create &&
        link.status === "created" &&
        /^https:\/\/(?:rzp\.io|rzp\.io\.in|rzp\.to|[a-z0-9.-]+\.razorpay\.com)\//i.test(
          link.short_url,
        )
      )
        return res.json({ url: link.short_url });
      res.json({ message: "Payment pending. Check again after checkout." });
    },
  );
}

export { gateway, ready };
