# HospiCare provider portal and location galleries

This archive contains the complete project, including the four fixed home cards, listing sliders and location galleries. Extract into the folder containing package.json and netlify.toml. Keep your .env and existing database. Keep ProviderDashboard alongside AdminDashboard. No new dependencies or seed data are needed.

Run npm.cmd run build and deploy the frontend and API together. Existing providers and administrators may need to sign in again. The Google callback address remains /api/google/callback.

| Audience | Entry | Sign up | Dashboard |
| --- | --- | --- | --- |
| Patient | /login | /register | /dashboard |
| Doctor, hospital, lab, NGO | /provider/login | /provider/register | /provider/dashboard |
| Administrator | /admin/login | /admin/register for first setup only | /admin/dashboard |

The admin header includes a Provider portal link after sign-in. Share the direct portal URL with your providers. Anyone with the address can open the portal or submit a registration. Existing role checks, verification and approval still govern access. Patient credentials do not grant access to a provider account.

## Location photos

Approved hospitals, labs and NGOs can open Photo gallery in the sidebar. Choose multiple JPG, PNG or WebP images, up to 4 MB and 20 megapixels each. Publish up to 12 images per listing. Files upload individually. Check any errors before retrying failed photos. Published photos are public on the location's detail page. Only upload images suitable for public display. Remove a photo using the control below its thumbnail. This gallery is separate from the main listing photo.

## Check an existing deployment

Use the repository root with package.json and netlify.toml. Check that ProviderDashboard/src/Panel.jsx and ProviderDashboard/src/Account.jsx are tracked by Git. The patient dashboard and sign-in pages live separately in Client-Side/src. Use the root build command npm run build and the publish directory publish. The publish script checks the patient bundle for staff sign-in links and controls.

After deployment, verify the deployment commit matches the pushed branch. Check /login?role=hospital in a private window. The URL should change to /login and show only Patient sign in. The patient dashboard accepts overview, visits, records, community, notices and profile. Unrecognized dashboard tabs return to the patient overview.
