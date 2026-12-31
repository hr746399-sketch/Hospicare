# HospiCare | NGO photos and organisation types

This update builds on HospiCare-Inbox. Choose one installation method.

## New folder

Extract the full ZIP in a separate folder. It includes the patient chat, prescription, review, subscription and billing changes from the supplied project history. Keep your original files and any newer edits. No production data, .env, Git history or node_modules are included.

## Patch for an existing Inbox checkout

Check git status and ensure HEAD includes the previous Inbox release. Make a separate worktree in PowerShell. Uncommitted local changes stay in your existing folder.

```powershell
git worktree add -b ngo-photos ../HospiCare-ngo HEAD
cd ../HospiCare-ngo
git apply --check "$HOME/Downloads/HospiCare-NGO.patch"
```

If the check fails, compare your current source with the new ZIP before merging. Do not force the patch. If it succeeds, run

```powershell
git apply --index "$HOME/Downloads/HospiCare-NGO.patch"
git diff --cached --stat
```

## Build and test

Use Node 24 in the new folder. No new dependency is required. Keep the new ngo-types.js in the project root. Deploy the frontend and Netlify functions together from the same commit.

```powershell
npm.cmd ci
npm.cmd run build
```

For local testing, follow LOCAL-GUIDE.md with an isolated demo database. Avoid old tracked environment files and never run seed against real data. No migration is necessary.

* For a new organisation use /provider/register?role=ngo and choose General NGO, Orphanage or Old Age Home. Complete the existing verification and approval process.
* Existing approved NGOs can update Organisation type at /provider/dashboard/profile. Existing records default to General NGO. The category is self-selected and visible to the admin.
* Use Publish photos at /provider/dashboard/gallery to upload, replace or remove the main listing photo or manage up to 12 additional gallery photos. The private account avatar stays separate. Use JPG, PNG or WebP files up to 4 MB and 20 megapixels each. Only publish permitted logos and premises photos without identifiable residents, children or records.
* On the homepage choose Orphanages or Old Age Homes. Community filters also support organisation type and city. Direct shortcuts are /orphanage and /old-age-home. Only approved, enabled listings appear. No example organisation was added to your live project.

## Changes against Inbox

* Client-Side/src/Explore.jsx (modified)
* Client-Side/src/Gallery.jsx (modified)
* Client-Side/src/components/Home/Sections/Header.jsx (modified)
* Client-Side/src/main.jsx (modified)
* ProviderDashboard/src/Account.jsx (modified)
* ProviderDashboard/src/Panel.jsx (modified)
* ProviderDashboard/src/portal.css (modified)
* Server-Side/app.js (modified)
* Server-Side/data.js (modified)
* Server-Side/extras.js (modified)
* tests/workflows.test.js (modified)
* ngo-types.js (new)
