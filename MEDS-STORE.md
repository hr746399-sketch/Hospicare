# HospiCare Meds Store

This update targets the HospiCare-Blog-Photo source release. The store starts disabled. Existing patient, provider and admin sessions use the same sign-in system.

## Install

Choose one method. Keep your current folder, Git history and local environment settings intact.

- Extract the full ZIP to a new folder, or merge the Update ZIP into a separate copy of the previous release, keeping its folder structure.
- For the patch, run the following in PowerShell from a clean repository whose HEAD includes the Blog Photo release. The worktree keeps the existing checkout unchanged.

```powershell
git worktree add -b meds-store ../HospiCare-meds HEAD
cd ../HospiCare-meds
git apply --check "$HOME/Downloads/HospiCare-Meds.patch"
```

If the check fails, compare changes with the Update ZIP before merging. Otherwise apply it with

```powershell
git apply --index "$HOME/Downloads/HospiCare-Meds.patch"
git diff --cached --stat
```

Use Node 24. Run npm.cmd ci and npm.cmd run build. Deploy the patient, provider and admin builds and Netlify functions together. Keep database and server secrets in the server environment. No new dependencies or manual data migration are required. Never run demo seeds on real data.

## Test the feature

1. Sign in as the main admin. Open Meds Store in the dashboard at /admin/dashboard/store. Only this role can change the switch, catalogue or fulfilment status.
2. Use Load 9 demo products on an empty catalogue or Add product to create your own. Samples are fictional. Use only simulated visitor details and test images. Demo items cannot use live Razorpay checkout. Hide demo products removes them from the public view and preserves order history.
3. Set stock, price in whole rupees, pack size, category, prescription requirement and visibility. Add an optional JPG, PNG or WebP image up to 4 MB. Hide individual products via Edit. Set the prescription requirement with qualified pharmacy oversight.
4. Enable store. Open /meds beside Community. Search for Vita C in the demo catalogue. Suggestions match product text or category only. Sign in with an approved patient account to use wishlist, cart and checkout.
5. Check out with cash on delivery or online payment. Orders reserve stock. Cancelling an eligible order restores stock. For an order with a prescription item, upload a legible JPG, PNG or WebP image. A pharmacist must check it manually before an administrator approves the order. There is no automatic validity or pharmacist credential check.
6. In Admin → Meds Store → Orders, review the order and move it through Packed, Shipped and Delivered. For cash orders confirm delivery only after collection. There is no external courier integration. Patients can see status under Medicine orders, including while the shop is closed.
7. After delivery a patient can submit a rating and review on the product page. The admin publishes or rejects it under Reviews. Edited reviews return to moderation.
8. Disable store to block public browsing, new purchases and new payment links. The server gate applies immediately. An already open catalogue refreshes on focus or within 20 seconds. Previously issued payment links are not automatically cancelled.

## Payment and rollout notes

The app reuses the existing server-side RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET settings. Use test credentials for staging. Without credentials only cash on delivery is available. Test mode does not collect real money. Live mode uses the existing HC_LIVE_PAYMENTS flag. Do not enable live payments for testing.

After Razorpay checkout, return to Orders and use Verify payment. The server compares reference, currency, amount and paid status before marking payment received. Retry on the same order if needed. There is no automatic webhook reconciliation or automated refund. Open payment links must be reconciled before cancellation. Delivery, refunds, fulfilment, prescription checks and handling of old reservations are operational responsibilities.

This is a testing build. Before production, arrange pharmacy review, confirm payment-provider approval, define privacy and retention controls for uploaded prescriptions and order records, and test the actual payment account and delivery process. Prescription images are stored on the backend with access limited to the ordering patient and administrators. No automatic expiry is configured.
