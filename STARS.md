# HospiCare | Navigation, ratings, favourites and notifications

This update is based on HospiCare-NGO. Use one install method. Keep a backup and preserve any local changes, environment variables and database settings.

## Full ZIP

Extract into a separate folder. The ZIP includes the project source and tests. No Git history, local secrets, dependencies or production database are included. If your checkout has changes beyond HospiCare-NGO, compare the folders before merging.

## Patch for an existing HospiCare-NGO checkout

In PowerShell, from the repository root, verify that HEAD includes the previous NGO update. The following commands use a separate worktree so your original working files stay untouched.

```powershell
git status
git worktree add -b hospicare-stars ../HospiCare-stars HEAD
cd ../HospiCare-stars
git apply --check "$HOME/Downloads/HospiCare-Stars.patch"
```

Stop if the check fails. Compare against the ZIP and merge the differences manually. If the check succeeds, run

```powershell
git apply --index "$HOME/Downloads/HospiCare-Stars.patch"
git diff --cached --stat
```

## Build and verify

Use Node 24 in the new folder.

```powershell
npm.cmd ci
npm.cmd run build
```

Deploy the three portals and API functions together. No additional environment variables or manual migrations are required. Use LOCAL-GUIDE.md for local testing with a disposable database. Never seed a production database.

- Scroll the home page and each dashboard. The top bar stays in place. On narrow or short screens, the sidebar becomes a fixed menu below the header.
- Published reviews contribute to the average and review count below each listing location. Pending or rejected reviews are excluded. Reload to see newly moderated ratings.
- Sign in with a verified patient account. Tap the heart on a provider card, reload and open Dashboard → Favourites. Tap the heart again to remove it. Guest users are prompted to sign in.
- The bell shows the sum of unread updates, messages and pending tasks. It refreshes about every 12 seconds while the tab is active, and on focus. These are in-app notifications.
- Mark updates as read clears updates through the displayed snapshot for that account. Existing updates may appear on first use. Announcements reflect the latest ten displayed by the portal. Appointments count once per updated visit. The notification page lists the latest ten visit updates with the full list under Appointments.
- Open conversations to read messages. Provider support is a shared admin inbox. Pending tasks such as moderation stay counted until processed.

## Changes against NGO

* AdminDashboard/src/main.jsx (modified)
* Client-Side/src/Consultation.jsx (modified)
* Client-Side/src/Explore.jsx (modified)
* Client-Side/src/Feedback.jsx (modified)
* Client-Side/src/Panel.jsx (modified)
* Client-Side/src/Workspace.jsx (modified)
* Client-Side/src/components/Pages/Hospital/HospitalDetails.jsx (modified)
* Client-Side/src/main.jsx (modified)
* Client-Side/src/shared.jsx (modified)
* ProviderDashboard/src/Panel.jsx (modified)
* ProviderDashboard/src/main.jsx (modified)
* Server-Side/app.js (modified)
* Server-Side/consultation.js (modified)
* Server-Side/data.js (modified)
* Server-Side/features.js (modified)
* Server-Side/feedback.js (modified)
* tests/feedback.test.js (modified)
* tests/platform-checks.js (modified)
* tests/workflows.test.js (modified)
* Client-Side/src/ListingTools.jsx (new)
* Client-Side/src/Navigation.jsx (new)
* Client-Side/src/navigation.css (new)
* Server-Side/alerts.js (new)
