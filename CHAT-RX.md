# HospiCare | Patient chat and prescriptions

Built on the dashboard update with reviews, billing, subscription controls and admin chat. Use the complete ZIP in a new folder, or apply the patch to the previous dashboard version. Do not apply both.

## Existing dashboard repository

First check git status. Work from a clean committed dashboard version, including the previous dashboard update. Use a separate worktree to keep your current folder intact. Adjust the Downloads path if needed.

```powershell
git worktree add -b hospicare-consultations ../HospiCare-consultations HEAD
cd ../HospiCare-consultations
git apply --check "$HOME/Downloads/HospiCare-Chat-Rx.patch"
```

If the compatibility check fails, stop. Compare your current changes with the source ZIP. If it passes, run

```powershell
git apply --index "$HOME/Downloads/HospiCare-Chat-Rx.patch"
git diff --cached --stat
```

## Build from either source

Use Node 24 in the new folder. The lockfile includes PDFKit and the source includes Noto fonts with their license. Keep the netlify.toml changes with the backend so the fonts are available at runtime.

```powershell
npm.cmd ci
npm.cmd run build
```

For local testing configure an isolated MongoDB database as in LOCAL-GUIDE.md, then run npm.cmd start. Never seed a production database. Check for old tracked .env credentials before using a worktree. No credentials, Git history or compiled dependencies are supplied in the source ZIP. Deploy frontend and backend together. The previous dashboard setup guide is in DASHBOARD-GUIDE.md.

## Use the features

* Approved or completed doctor appointments have a private conversation. Patients can start from the doctor page, Appointments or Chat with doctor. Doctors can use Patient chat or the appointment. Select the right visit using its date and time. Text messages are stored in MongoDB and the open thread refreshes every five seconds while visible. Earlier messages can be loaded. No push alerts or emergency monitoring.
* Doctor → Appointments → Add prescription. Add up to 30 medicine rows. Medicine, dose and duration are required. Strength, dosage form, frequency, instructions, diagnosis, tests, advice and follow-up are optional. Check all entries before saving. Saving creates a new record.
* Patient or doctor → Medical records → Download PDF or Open / Print. Each record has its own A4 PDF. Signature space is blank for manual signing. The hospital, doctor and patient details are copied at issue time. Earlier prescriptions fall back to linked records where available. Missing information is left blank or marked with a dash. English and Devanagari fonts are included.
* Chat and PDF access are checked by the API against the linked appointment or prescription. This does not provide end-to-end encryption. Restrict database access and review retention and privacy requirements before using real records.

## Changes against Dashboard

* Client-Side/src/Explore.jsx (modified)
* Client-Side/src/Panel.jsx (modified)
* ProviderDashboard/src/Panel.jsx (modified)
* Server-Side/app.js (modified)
* Server-Side/models/Prescription.js (modified)
* netlify.toml (modified)
* package-lock.json (modified)
* package.json (modified)
* tests/workflows.test.js (modified)
* Client-Side/src/Consultation.jsx (new)
* Client-Side/src/consultation.css (new)
* Server-Side/consultation.js (new)
* Server-Side/fonts/LICENSE.txt (new)
* Server-Side/fonts/NotoSans-Regular.ttf (new)
* Server-Side/fonts/NotoSansDevanagari-Regular.ttf (new)
* Server-Side/prescription-pdf.js (new)
* tests/prescription.test.js (new)
