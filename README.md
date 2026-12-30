# HospiCare · Netlify deployment

One project runs both React sites and the Express API. Netlify serves the patient and provider site at /, admin at /admin/, and a serverless function under /api/. MongoDB Atlas is a separate persistent service for accounts, sessions, bookings, verification files, photos and reports. The function never needs a permanent local drive.

## 1. Prepare a new database

Use a new database named hospicare_live in MongoDB Atlas. Create a dedicated database user with read/write access only to that database. Get the Node.js connection string from Atlas. Include the database name before the query parameters. URL-encode special characters in the password. Configure Atlas network access for the actual function egress. A site hostname or your laptop's IP is not a function egress address. For restricted access use an approved static-egress or private connectivity setup. Do not open patient data to all IPs to get past a connection error.

Do not use the seeded demo database online. The backend refuses a production database containing admin@example.test. Previous local files and databases are not automatically transferred. Do not upload real documents during evaluation.

## 2. Import the source

1. Extract the ZIP. Open the folder that directly contains netlify.toml and package.json.
2. Create a private GitHub repository. Add the contents of that folder at repository root, including netlify, scripts, Server-Side, Client-Side and AdminDashboard. Never upload an actual .env, the older RAR, node_modules or private uploads.
3. In Netlify, add a project by importing the GitHub repository. Leave base directory blank. The settings below are already in netlify.toml. Use Git-based builds so native Sharp dependencies are installed in the hosted Linux environment. Dragging a static dist folder into Netlify would omit the API.
4. Add the environment values below before deployment or redeploy after setting them. Use only the production context for live secrets. Keep preview builds isolated from live data.

| Build setting | Value |
| --- | --- |
| Node | 24 |
| Build command | npm run build |
| Publish directory | publish |
| Functions directory | netlify/functions |

### Windows Git alternative

If you prefer PowerShell, create an empty private GitHub repository first. Inside the extracted project root run the following after replacing YOUR_USERNAME and the repository name. Inspect the staged files before committing.

~~~powershell
git init
git add .
git status
git commit -m "Prepare HospiCare for Netlify"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/hospicare.git
git push -u origin main
~~~

For an existing Git repository you can also run npx.cmd netlify-cli login and npx.cmd netlify-cli init from this folder to link a project. Choose Git-based continuous deployment and configure the environment in Netlify. Do not commit keys or pass them as CLI arguments.

## 3. Set Netlify environment variables

Use Project configuration → Environment variables. Use the Functions scope where available, or all scopes without a VITE_ prefix. Store credentials as secrets. The function forces secure cookies and disables terminal codes. No NODE_ENV build override is required.

| Variable | Value |
| --- | --- |
| MONGO_URI | Atlas URI for the new database, e.g. mongodb+srv://USER:PASSWORD@CLUSTER/hospicare_live?retryWrites=true&w=majority |
| SESSION_SECRET | Long private random string, at least 32 characters |
| ADMIN_SETUP_SECRET | A different random string for first administrator registration only |
| EMAIL_USER | Gmail sender address for email verification and password reset |
| EMAIL_PASS | Gmail app password for that sender |
| LOCAL_DEMO | no |

With Node installed, run this command twice locally to generate two independent secrets. Save them privately.

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
~~~

Google sign-in is optional. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_CALLBACK_URL together. Register the identical callback at your provider, e.g. https://YOUR-SITE.netlify.app/api/google/callback. Use the same site hostname for login and callback.

## 4. Check the live site

Replace YOUR-SITE with the domain Netlify assigns. Complete these checks before inviting anyone.

1. Visit https://YOUR-SITE.netlify.app/api/health and check that ok and database are true. A 503 means the function needs its environment values or database connectivity checked. Inspect Netlify function logs without posting secrets or private information.
2. Visit https://YOUR-SITE.netlify.app/admin/register and create the first admin with ADMIN_SETUP_SECRET. Remove that variable from Netlify and redeploy. Keep SESSION_SECRET stable. Use /admin/login for subsequent sign-ins.
3. Use /register in another browser profile. Test sign-up, email delivery and a fictional document. Review it at /admin/. New data starts empty. Approve a hospital first, then register a doctor, confirm affiliation from that hospital's dashboard, review the doctor as admin, and configure weekly hours.
4. Verify that a patient can book and cancel a slot. Check /admin/dashboard and /dashboard/visits after a full browser refresh. Check a sample PDF after a redeploy. See LOCAL-GUIDE.md for the role walkthrough.

## Limits and readiness

Verification files are limited to 1,200 KB per item, up to three per submission. Reports and listing photos are limited to 4 MB each. These limits leave space for binary encoding and request overhead. Existing files from the earlier disk-backed build require a planned migration. The old import utility is for a staging copy of the original project only.

The project has been tested locally with a packaged Netlify Function and disposable MongoDB. A live Netlify deployment, Atlas connectivity, Gmail delivery and Google sign-in still require owner setup and verification. Before using real medical data, review your hosting arrangements, encryption, access and retention policies, malware scanning, distributed rate limits, backups, audit requirements and provider verification with appropriate specialists. Administrator review is manual. No external licence registry is connected.

References
  
- https://docs.netlify.com/build/frameworks/framework-setup-guides/express/
- https://docs.netlify.com/build/functions/configuration/
- https://docs.netlify.com/build/environment-variables/get-started/
- https://www.mongodb.com/docs/atlas/security/ip-access-list/

## Patient sign-in and private profile photos

Patients use /login and /register. Password recovery stays in the patient flow. Providers use /provider/login and /provider/register. Existing role-specific links still work. Administrators use /admin/login.

Open Profile & settings to select a JPG, PNG or WebP up to 4 MB and 20 megapixels. Preview it and click Update profile photo. Accounts awaiting verification can use the same editor on the verification page. The private photo is stored in MongoDB and displayed only to the signed-in owner. Public listing photos remain independent.

For an existing Netlify project, update the source and redeploy both the frontend and function together. Keep your existing environment variables and database. No reseeding is needed.
