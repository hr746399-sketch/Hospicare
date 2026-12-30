# HospiCare Connected

A rebuilt version of the original HospiCare concept using the original branding, skyline, ambulance, service imagery and extended Mongoose models. The public and admin sites have separate builds. They share React account and dashboard components and a single Express server, cookie session and MongoDB connection. The previous frontends and API URLs are not interchangeable with this release.

## Run on Windows

Install Node.js 24 and start the MongoDB Community service locally on port 27017. Extract the ZIP. Open PowerShell in the **HospiCare-Connected** folder with package.json. Run the following once for a fresh local demo.

~~~powershell
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run seed
npm.cmd run build
npm.cmd start
~~~

The example configuration uses the dedicated hospicare_connected database. Never seed a real database. The seed command only accepts an empty local demo database. Skip the copy and seed on subsequent starts. If you have already configured .env, preserve it. On macOS or Linux use npm and cp instead. Run npm.cmd run build before the first start. Run npm.cmd run build after editing JSX, then restart. Run all commands from the root folder.

- Main site at http://127.0.0.1:5000/
- Separate admin site at http://127.0.0.1:5000/admin/
- New account at http://127.0.0.1:5000/register
- New admin setup on a fresh non-demo database at http://127.0.0.1:5000/admin/register

Patient, admin and provider sessions are independent. Use separate browser profiles to sign in to multiple provider accounts simultaneously.

## Demo credentials

Use **DemoCare!2026** for the following accounts. Doctors, hospitals, labs and NGOs sign in at /provider/login. Patients use /login.

| Account | Email |
| --- | --- |
| Patient | patient@example.test |
| Hospital | hospital@example.test |
| General medicine | doctor@example.test |
| Cardiology | doctor1@example.test |
| Lab | lab@example.test |
| NGO | help0@example.test |
| Admin at /admin/ | admin@example.test |

All demo accounts and listings are synthetic. The seeded accounts are pre-approved fixtures for testing. Use a new registration for the verification workflow. Do not use real IDs, certificates or medical information in this demo.

## Hospital demonstration

1. Choose Delhi and Hospitals. Select Willow Medical Centre. Select Cardiology and tomorrow. Only doctors assigned to that hospital with a confirmed affiliation and an approved listing are offered. Select an open slot, sign in as the demo patient and request the appointment. The server validates the hospital, provider, date and time. It reserves the provider and patient time against duplicate bookings.
2. Sign in with doctor1@example.test in a separate profile. Confirm the request. Add a fictional prescription. Mark the visit completed after it happens. The hospital sees its own visit list and analytics. The patient sees the prescription under Medical records. For a cancellation or reschedule demonstration, use a separate pending appointment.
3. In the patient overview choose the service, city and speciality, then save preferences. The home page and overview show matching results. Recommendations use explicit choices. They do not infer illnesses. A patient sees their own records. The public directory remains searchable without an account.
4. Try Near me. Location permission is requested on demand. The browser calculates straight-line distance from provider-supplied coordinates and sorts hospitals by proximity. It does not send patient GPS coordinates to the API. The default radius is 25 km. Only Delhi, Mumbai and Bengaluru have seed hospitals. Outside those areas, clear filters and search by city. Use localhost or HTTPS for browser location access.
5. Book a test at Vista Diagnostics. The demo lab can confirm and upload a sample PDF up to 4 MB for that visit. The lab and the owning patient can retrieve it. Lab hours default to 09:00–17:00 IST daily, one reservation per half hour. Doctors configure weekly shifts in Profile & settings. Visits are in-person, in IST, up to 30 days ahead. Fees are paid at the facility. Completed consultation totals are not payment receipts.
6. Send a community request from an NGO detail page. The selected NGO and admin can see the message, patient name and email, and resolve the request. Avoid sending medical records or private identity details through this form.
7. In the admin app, review accounts, block patients, manage visits, open analytics, export CSV, print results, post public announcements and inspect the review history. Refresh or return to the tab for updates.

## New registrations and review

Register, sign in, request a verification code and submit the required evidence. If you explicitly set LOCAL_DEMO=yes on localhost the code appears in the Node terminal. The code expires after 10 minutes and has a five-attempt limit. This tests the workflow without proving mailbox ownership. For live email set LOCAL_DEMO=no and configure EMAIL_USER and EMAIL_PASS with a Gmail account and app password. Password recovery also requires mail settings.

| Account | Evidence |
| --- | --- |
| Patient | Masked photo ID |
| Doctor | Medical registration certificate, degree and photo ID |
| Hospital | Registration certificate and authorised signatory ID |
| Lab | Registration or licence and authorised signatory ID |
| NGO | Registration certificate and authorised signatory ID |

The upload accepts readable, unencrypted PDFs or JPG/PNG files, up to 1,200 KB each. Test only with fictional files. A hospital must be approved first. A doctor selects it at registration. The hospital must independently confirm affiliation in Doctors. The doctor must save working hours before slots appear.

At /admin/ select the account category, filter Pending, review the applicant and download each evidence file. Check the details against authoritative records outside the application. Confirm the review checkbox and enter a review note. Approve or return for corrections. The applicant can refresh their status and submit corrected evidence. The system records document access and decisions. The review history shows the latest 100 events. The app clears submitted proof files from the active account after a decision. This does not remove downloaded copies, backups or review notes. File format checks and download logs cannot establish authenticity. There is no automatic government registry, biometric or professional licence validation.

## Code layout

- Client-Side/src/components/Home contains the branded search and service cards.
- Client-Side/src/components/Pages/Hospital contains hospital details and BookFeature.
- Client-Side/src/Care.jsx, Explore.jsx, Panel.jsx and Verification.jsx implement preferences, booking, shared role panels and onboarding.
- AdminDashboard/src contains the admin application, review controls and styling. It reuses the shared panel and authentication components from Client-Side.
- Server-Side/index.js serves both apps and handles account, availability, booking, records and community APIs. Server-Side/verification.js handles evidence, email codes, affiliation and review history. Server-Side/models contains the extended schemas.
- Run npm.cmd test for slot tests. With a disposable seeded server running, set $env:HC_TEST='demo' in a second PowerShell window and run npm.cmd test for API workflows. For the full registration integration test, also set HC_DEMO_LOG to the local demo server output file containing its test codes. Tests write sample data. Never run them against real records.

## Before connecting existing data

This package does not contain the original .env, uploads, user database or any live credentials. Keep the original archive and a database backup. Use a staging clone only. Older records lack reviewPassed, emailVerified, coordinates or hospitalConfirmed. Previously approved listings must go through the new verification process. Check registration numbers and hospital links before enabling them. Legacy generic users need manual reconciliation with patients. Older hospitals without passwords need account recovery after email ownership checks.

The optional Server-Side/import-legacy.js utility inventories legacy data when run with node Server-Side/import-legacy.js against a staging MONGO_URI. It does not run on startup. Only after backup and human review, set CONFIRM_STAGING=yes and LEGACY_UPLOADS to the original uploads folder and run node Server-Side/import-legacy.js --apply on the staging copy. This attempts to transfer compatible listing images and PDF reports and add booking keys for compatible visits. It does not guess missing years for dates such as 20 Jun. Reconcile missing dates, duplicate registrations, old passwords, duplicate emails, unavailable documents, old schedules and appointments manually. No live data migration was performed.

