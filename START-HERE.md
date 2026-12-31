# HospiCare | December 2026 dashboard update

## Start safely

The full ZIP contains a separate source tree based on HospiCare-Netlify(1).rar (0143590) plus the patient review update. Changes made elsewhere since that snapshot are not included. Extract into a new empty folder. No original .env, Git history, node_modules, private uploads or compiled files are included.

Use Node 24. In PowerShell inside the new folder run

```powershell
npm.cmd ci
npm.cmd run build
```

For a local preview, follow LOCAL-GUIDE.md with a new local MongoDB database, an independent session secret and local test settings. Run npm.cmd start. Never run seed on your real database. The build creates publish, publish/admin and publish/provider. Deploy the source and Netlify functions together. A static-only upload cannot run the new APIs.

## Optional patch for an existing repository

If you already installed the previous Patient Reviews update, the separate patch is an alternative to the full ZIP. Use it only once. In the existing repository, confirm HEAD includes your latest review changes. Check git status first. A worktree uses committed files only. Uncommitted edits stay in your existing folder. Save the patch in Downloads and adjust its path if needed.

```powershell
git status
git worktree add -b hospicare-dashboard-update ../HospiCare-preview HEAD
cd ../HospiCare-preview
git apply --check "$HOME/Downloads/HospiCare-Dashboard.patch"
```

Stop if any check fails. Compare the source ZIP to your latest branch instead of forcing a patch over different code. If the check succeeded, run

```powershell
git apply --index "$HOME/Downloads/HospiCare-Dashboard.patch"
git diff --cached --stat
npm.cmd ci
npm.cmd run build
```

The original snapshot tracked .env in Git. A worktree may therefore contain old production settings. Use a separate local configuration before running any server or tests. Never stage secrets. Review existing secret exposure and replace any exposed credentials before publishing. No push, deployment or database migration is automatic here.

## What to test

* Home shows the full search, four service cards, specialities, listings and notices before and after patient sign-in. The personalized care section is in the patient dashboard. Public listing details, photos and approved reviews stay readable. Verified patient sessions are required for live availability, bookings, feedback, NGO contact and payment information.
* Doctors, hospitals, labs and NGOs can publish up to 12 listing photos. Open a listing to browse thumbnails and the full-screen viewer. Doctor pages also show the affiliated hospital gallery when available. Only uploaded photos appear. Use the dashboard profile to upload a separate private avatar for any role.
* Admin → Provider chat. Select a verified provider to start or reply. Provider → Admin chat. The room is shared with the admin team and one provider account. Messages are stored in MongoDB. The active thread refreshes every 5 seconds and offers older messages. Do not enter patient details.
* Payments and Revenue show completed visits grouped by visit month. Doctors and hospitals see the same associated consultation. Do not add their totals together. A lab or admin sets the final lab fee once. Confirm facility receipts only after receiving the funds. Old completed visits without recorded payment show as outstanding until reconciled. These totals are gross charges and recorded receipts. No payout split, refunds, settlement import or automatic accounting is included.
* Subscription starts disabled on a fresh database. In Admin → Subscription, set the price in INR, choose Enabled and save. Provider monthly reports and CSV export now require access. NGOs have monthly community reports. Patient features, basic revenue, reviews, chat and clinical care remain available. Provider → Subscription → Request subscription. Verify any payment separately, then activate access for 30 days in Admin → Subscription. Decline or revoke as needed. No automatic debit or renewal. Disabling reopens access to everyone. Existing expiry dates keep running.

## Optional Razorpay setup

The appointment form stores the patient's preference. An online bill can be paid after visit completion and pricing. With no keys, on-site payment remains available. Configure server-side Netlify environment variables only. Never put keys in Vite variables, client code or Git.

* RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET from the same Razorpay test account. Use only a disposable database for test mode, because simulated receipts count in that database.
* Test a completed bill in Patient → Payments → Pay online. After hosted checkout, return to Payments → Verify payment. A provider can also verify an open bill. The server compares the reference, INR amount, amount paid and status. Refreshing the page alone does not settle a bill. Open checkouts block facility receipts. Verify an expired or cancelled link to clear it before collecting at the counter.
* Only after real gateway validation, configure live keys and set HC_LIVE_PAYMENTS=yes on the server. Redeploy after changing settings. One merchant account receives payments. No card details are stored. No real payment or live deployment was performed during development. Reconcile ambiguous gateway failures with the merchant dashboard before collecting again.
* API references https://razorpay.com/docs/api/payments/payment-links/create-standard/ and https://razorpay.com/docs/api/payments/payment-links/fetch-all-standard/

## Verification

For the integration suite, use a new disposable local demo database with the server log and HC_TEST and HC_DEMO_LOG settings described in LOCAL-GUIDE.md. Run node --test --test-concurrency=1 tests/*.test.js. Workflows add synthetic data, change local plan settings and record simulated receipts. Keep demo mode and test logs out of production.

## Changes against Patient Reviews

* Client-Side/src/Account.jsx (modified)
* Client-Side/src/Explore.jsx (modified)
* Client-Side/src/Gallery.jsx (modified)
* Client-Side/src/Panel.jsx (modified)
* Client-Side/src/components/Home/Home.jsx (modified)
* Client-Side/src/components/Pages/Hospital/HospitalDetails.jsx (modified)
* Client-Side/src/main.jsx (modified)
* ProviderDashboard/src/Panel.jsx (modified)
* Server-Side/app.js (modified)
* Server-Side/data.js (modified)
* Server-Side/extras.js (modified)
* Server-Side/gallery.js (modified)
* Server-Side/models/Appointment.js (modified)
* tests/workflows.test.js (modified)
* Client-Side/src/Workspace.jsx (new)
* Client-Side/src/workspace.css (new)
* Server-Side/features.js (new)
* Server-Side/payments.js (new)
* tests/platform-checks.js (new)
