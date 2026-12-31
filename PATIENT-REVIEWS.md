# HospiCare patient reviews

Source update for HospiCare-Netlify(1).rar, commit 0143590. Keep the original RAR as backup.
Extract this ZIP separately. Check any edits since that snapshot before merging.
Copy the five project folders into your project root next to package.json. Merge folders,
replacing only the five changed files below. Four files are new. No new dependencies.
Keep your existing environment, Git folder and database. Do not run seed on live data.

## Files
- AdminDashboard/src/Moderation.jsx (new)
- AdminDashboard/src/main.jsx (updated)
- Client-Side/src/Feedback.jsx (new)
- Client-Side/src/Explore.jsx (updated)
- Client-Side/src/components/Pages/Hospital/HospitalDetails.jsx (updated)
- Server-Side/app.js (updated)
- Server-Side/feedback.js (new)
- ProviderDashboard/src/Panel.jsx (updated)
- tests/feedback.test.js (new)

## Windows PowerShell
Use Node 24 and your existing installed dependencies, or npm.cmd ci on a fresh checkout.
Run the following from the project root. Review the staged paths before committing.
The source snapshot already tracks .env in Git. Keep it out of any new remote, and
address existing secrets before pushing. Never stage the entire project blindly.

```powershell
npm.cmd run build
git add -- AdminDashboard/src/Moderation.jsx AdminDashboard/src/main.jsx Client-Side/src/Feedback.jsx Client-Side/src/Explore.jsx Client-Side/src/components/Pages/Hospital/HospitalDetails.jsx Server-Side/app.js Server-Side/feedback.js ProviderDashboard/src/Panel.jsx tests/feedback.test.js
git diff --cached --name-only
git commit -m "Add moderated patient reviews for doctors, labs, hospitals and NGOs"
```

Deploy frontend and API together with the existing Netlify build configuration.
The build regenerates publish including the provider portal. No prebuilt publish folder is needed.

## Check the feature
Open a listing as an approved patient. Submit a 1–5 rating and a comment up to 800 characters.
A completed visit is optional. One review per patient and listing. An edit returns it to Pending.
In /admin/dashboard/feedback use Patient reviews to publish, reject or unpublish.
Review text for identifying or clinical details before publishing. Only approved comments,
dates and scores are displayed publicly. Averages use published ratings only.
MongoDB creates a separate patientfeedbacks collection with a unique index.
The original doctor rating fields remain untouched.

## Tests
Seven tests passed against a temporary local MongoDB instance with demo users.
For integration tests follow LOCAL-GUIDE.md on a disposable seeded local database.
Use LOCAL_DEMO=yes on the local server and capture its output in a private log.
Set HC_TEST=demo and HC_DEMO_LOG to the log path in the test shell.
Run node --test --test-concurrency=1 tests/*.test.js on a fresh demo server.
Without demo settings, integration tests skip by design.
