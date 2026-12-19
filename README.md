# CURIOUSBOOSTER

CURIOUSBOOSTER teaches secondary science to adult learners (18+). Its Express server stores learner accounts, credit balances, lesson unlocks, and payment records in SQLite.

## Run locally

Requirements: Node.js 20 or later.

In PowerShell, from this folder:

```powershell
npm.cmd install
Copy-Item .env.example .env
npm.cmd start
```

Then open <http://localhost:3000>. Do not open `index.html` directly as a `file:` URL; account sessions and lesson access require the server.

Learners register with an email address and a password of at least 10 characters. A credit unlocks one new lesson permanently. Opening an unlocked lesson again and taking its quiz do not consume more credits.

## Install and offline use

CURIOUSBOOSTER can be installed as a progressive web app (PWA) from a supported browser; this is a website install, not a packaged Play Store or App Store app. On localhost, open the browser's install option (or use the in-page install button when the browser offers it). A public installation requires HTTPS.

On the public demo, the installation report form opens after the browser confirms a successful install. The form still needs to be completed manually.

After the first online visit, the service worker can load the app's static page shell and bundled icon photos offline. Sign-in, credit balances, the lesson catalogue, protected lesson content, unlocks, and checkout still require the server and an internet connection. Account data and API responses are deliberately not cached on the device.

The `/api/health` endpoint provides a minimal database-backed health check for a hosting platform.

## Free public lessons demo on GitHub Pages

Build the static demo with `npm run build:demo`. It creates the `docs/` folder containing the public lesson catalogue and pages for GitHub Pages. In the GitHub repository, open **Settings → Pages**, choose **Deploy from a branch**, select the `main` branch and `/docs` folder, then save. GitHub will show the public website address when the Pages deployment is ready.

The public demo includes all lessons and quizzes, but has no accounts, payments, credits, or server-backed progress. Quiz completion is stored only in the visitor's browser. Do not use it for private or real learner information. The regular Express application remains available for local use and future deployment with a persistent database.

## Paystack test checkout

Checkout is deliberately disabled until a Paystack **test** secret key is configured. Add a key beginning with `sk_test_` to `.env`:

```dotenv
PAYSTACK_SECRET_KEY=sk_test_your_key_from_the_paystack_test_dashboard
```

Restart the server. Checkout redirects to Paystack's hosted test checkout. Credits are only granted after the server verifies the transaction directly with Paystack and confirms the reference, amount, currency, and success status. Live keys beginning with `sk_live_` are rejected.

The included packages (5 credits for GH₵10.00, 15 for GH₵25.00, and 40 for GH₵60.00) are **provisional demonstration prices**. Change `DEMO_PACKAGES` in `server.js` before offering prices to learners. Package amounts are stored as Ghana pesewas.

The webhook endpoint is `/api/payments/webhook`; configure it with Paystack only when deploying to a public HTTPS server. Its signature is verified, and each transaction is independently verified before credits are added.

## Important before launch

- The current integration is test-mode only. It does not accept real money.
- Signed-in learners can permanently delete their account by confirming their password. This also deletes the account's CURIOUSBOOSTER lesson unlocks, credit ledger, and locally stored payment records; Paystack may retain its own transaction records under its policies.
- Paystack onboarding, settlement, supported payment methods, and international customer coverage must be confirmed for the Ghana-registered business before choosing a live launch.
- Deploy behind HTTPS, set `APP_BASE_URL` to the final origin, use a persistent protected database volume, back up the database, and configure the Paystack webhook.
- The lesson catalogue is served without lesson text; the server returns lesson content only to a signed-in account that has unlocked it.
- This project is not yet ready for public launch. Before launch, implement and test email verification and account recovery; publish reviewed privacy, terms, and refund policies; configure operational monitoring and database backups; and complete safeguarding/privacy review appropriate to the actual target ages. Account deletion is implemented in the account panel and available at `/#delete-account`.
- Do not place real learner or payment data in a demo deployment. Confirm hosting, domain ownership, data residency/retention, and a support contact before inviting learners.

## Publish to Google Play with a Trusted Web Activity

The existing PWA can be packaged as a Trusted Web Activity (TWA) without duplicating its
account or lesson logic. Before building the Android App Bundle:

1. Deploy the complete Express app at a public HTTPS origin and set `APP_BASE_URL` to that
   exact origin.
   The included `render.yaml` Blueprint creates a paid starter web service with a persistent
   disk for SQLite. Render supplies `RENDER_EXTERNAL_URL`, so `APP_BASE_URL` can be omitted
   unless a custom domain is used.
2. Create the Android project with Bubblewrap using the deployed `/manifest.webmanifest`.
   Use `com.curiousbooster.app` as the application ID unless you choose a globally unique
   replacement before the first upload.
3. Generate and securely back up the Play signing key. Do not commit the keystore or
   passwords.
4. Set `ANDROID_SHA256_CERT_FINGERPRINT` on the deployed server to the SHA-256 fingerprint
   of the signing certificate. The server exposes it at `/.well-known/assetlinks.json`.
5. In the generated project's `twa-manifest.json`, enable `features.playBilling.enabled`.
   Create one-time in-app products in Play Console with IDs `credits_starter`,
   `credits_standard`, and `credits_value`. Link a Google Payments merchant account, grant
   a Google Play service account access to the Play Developer API, and set the service
   account JSON as `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` on the server. The server verifies
   each purchase with Google before granting credits and consumes the purchase so it can
   be purchased again.
6. Build the signed `.aab`, install the APK on a test device, and verify that the app opens
   without a browser toolbar and that the Digital Asset Links file validates.
7. Create the Play Console app, complete app access, privacy, ads, content rating, data
   safety, target audience, and store listing declarations, then upload the bundle to an
   internal test track. If your personal developer account was created after November 13,
   2023, plan for a closed test with at least 12 opted-in testers for 14 continuous days
   before requesting production access.

New Play submissions must target Android 16 (API 36) or higher as of August 31, 2026.
The installed app uses Google Play Billing through the Digital Goods and Payment Request
APIs. Paystack remains a test-only checkout for the website and is not used for purchases
inside the installed app. The Google Play products, linked merchant account, service
account permissions, TWA billing feature, and server credentials must all be configured
before billing can be tested.

The app cannot be published from the current repository alone because it needs the real
HTTPS deployment URL, Android signing key, Play Console setup, Google Play products and
service account, and store assets. The Play Billing integration still needs a Play testing
track and purchase tests before submission.

## App icon photo credits

The icon combines these CC0 photographs from Wikimedia Commons:

- Laptop and book stacks by freddie marriage: <https://commons.wikimedia.org/wiki/File:Laptop_on_desk_book_stacks_(Unsplash).jpg>
- Fire by Marko Horvat: <https://commons.wikimedia.org/wiki/File:Fire_1_(Unsplash).jpg>
- Water splash by Erwan Hesry: <https://commons.wikimedia.org/wiki/File:Splashing_water_and_rocks_(Unsplash).jpg>

## Tests

```powershell
npm.cmd test
```

The tests cover account and lesson access controls, payment verification, and basic PWA/health-check routes. They do not certify production hosting, legal compliance, or live payment readiness.
