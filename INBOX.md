# Patient Chat update

This update is based on HospiCare-Chat-Rx. Install either the full source ZIP in a new directory or the patch on a matching committed Chat-Rx project. Keep existing credentials and live data separate. The original dashboard-only version lacks the chat backend. Use the source ZIP if you skipped Chat-Rx.

## Patch in a fresh worktree

Run git status first. Check that HEAD contains the Chat-Rx update. A worktree uses committed content only. From your project folder in PowerShell run

```powershell
git worktree add -b patient-inbox ../HospiCare-inbox HEAD
cd ../HospiCare-inbox
git apply --check "$HOME/Downloads/HospiCare-Inbox.patch"
```

If the check fails, stop and compare the complete ZIP to your current branch. If the check passes, run

```powershell
git apply --index "$HOME/Downloads/HospiCare-Inbox.patch"
git diff --cached --stat
```

## Build and verify

Use Node 24. From the new project directory run npm.cmd ci and npm.cmd run build. The build must produce publish/provider/index.html. For local testing use an isolated demo database as described in LOCAL-GUIDE.md. Avoid using real patient data. No live database migration or reseeding is required.

For Netlify, deploy the source, frontend build and functions from the same commit with netlify.toml. Check that the deployed branch and commit include the provider changes. Do not deploy just the static folder. Keep .env out of Git and check any credentials already tracked.

1. Sign in as the approved doctor at /provider/login. Look for Patient Chat in the header, sidebar and Overview. Direct route /provider/dashboard/chat. Admin chat is a separate conversation. Unverified doctors see a verification prompt.
2. Sign in as the patient in another browser. Use the approved or completed appointment with that specific doctor. Send a test message. Never use real medical details for troubleshooting.
3. Keep the doctor dashboard visible. Within one refresh cycle (about five seconds plus network time) the unread badge should appear. Use Read messages to open the visit. When several visits are unread, choose the correct one.
4. Reply and check the patient's open conversation. Sent means saved on the server. Read means the conversation was open and the latest message area was visible, not proof that the recipient understood the text. These are in-app alerts only.

## Changes against Chat-Rx

* Client-Side/src/Consultation.jsx (modified)
* Client-Side/src/Panel.jsx (modified)
* Client-Side/src/consultation.css (modified)
* ProviderDashboard/src/Panel.jsx (modified)
* ProviderDashboard/src/main.jsx (modified)
* Server-Side/consultation.js (modified)
* tests/workflows.test.js (modified)
