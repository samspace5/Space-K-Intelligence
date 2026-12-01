# Hosting

The API runs on Vercel Functions (Node.js). Firebase Auth and Firestore stay on the free Spark plan. Cloud Functions are not used, because Spark cannot deploy them.

## Why Vercel, not Cloudflare Workers

The API is the existing Node server, moved with as little change as possible. It needs three things the Cloudflare Workers free plan does not provide.

| Need | Vercel Hobby | Cloudflare Workers Free |
| --- | --- | --- |
| Firebase Admin SDK (verify tokens, read and write Firestore) | Node.js runtime. The Admin SDK runs as it did before. | Workers are not a Node process. `nodejs_compat` covers only part of Node, and the Admin SDK is not a supported target. |
| SSRF fetcher | Uses `node:dns`, `node:net` `BlockList`, and undici to connect to the address it already checked. | Worker `fetch` cannot pin the connection to that address. Moving it would weaken the check. |
| Crawl plus Gemini | The route is limited to 120 seconds. Hobby allows up to 300 seconds ([function limits](https://vercel.com/docs/functions/limitations)). | 10 milliseconds of CPU per request ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). Parsing the crawled pages exceeds that. Waiting on the network does not count, but parsing does. The paid Workers plan raises the CPU limit and is not free. |

Workers Free does allow commercial use. Vercel Hobby does not. That tradeoff is below. Workers Paid would fix the CPU limit and still would not give us the pinned fetcher or a supported Admin SDK, so it is not the free-host choice.

## Vercel Hobby is not a commercial licence

Vercel’s terms (section 4, updated 19 October 2026) say the Hobby plan is for personal or non-commercial use only. Vercel can shut a Hobby project down. See [Vercel Terms](https://vercel.com/legal/terms) and the [Hobby plan](https://vercel.com/docs/plans/hobby).

Hobby is the right free place to build and try this app. It is not the right place once Space K Intelligence is used for the business: paying customers, client work, or running prospecting for Space K. Before that, upgrade to Vercel Pro or move the API to a host whose free or paid terms allow commercial use. Do not treat Hobby as the launch plan.

Firebase Spark is free and allows a normal Firebase project. Do not upgrade the Firebase project to the Blaze (pay as you go) plan for this step. Blaze is what would unlock Cloud Functions, and it asks for a billing account.

## What runs where

| Piece | Where | Paid? |
| --- | --- | --- |
| Website and API | One Vercel project | Hobby, with the limit above |
| Sign-in and the database | Firebase Auth and Firestore | Spark |
| File rules | Firebase Storage rules, deployed even though no files are stored yet | Spark |
| Gemini | Called by the API only when `GEMINI_API_KEY` and `GEMINI_MODEL` are both set | The key comes from Google AI Studio. Leave both empty until you have one. |

The browser never sees the Gemini key or the Firebase service account. Those are server variables. Variables that start with `VITE_` are baked into the website and are public.

The callable route is `api/callables/[name].ts`. It loads `server/vercel-handler.js`, one ESM file that `npm run build` creates from `functions/src`. `firebase-admin` and `@google/genai` stay outside that file so Vercel installs them from the root package. `node-html-parser` and `zod` are bundled into the file, and they are root dependencies so the build can resolve them. The route must keep the `.js` extension on that import. This repository is ESM, and Vercel does not turn an extensionless TypeScript import into a bundled file.

Profile extraction still runs inside the API request (`execution: "inline"`). There is no queue. If Gemini is not configured, the API stores the pages it could fetch and asks for a manual profile. It does not invent one, and it does not call Google.

## Run it on your computer

You need Node.js 22 and Java 21 (the Firestore emulator uses Java).

1. Install dependencies: `npm install`
2. Terminal A: `npm run emulators`
3. Terminal B: `npm run api` — listens on http://127.0.0.1:8787 and talks to the emulators. Check http://127.0.0.1:8787/api/health . You should see `{"ok":true}`.
4. Terminal C: `npm run dev` — open http://127.0.0.1:5173

The yellow bar means the website is using the local emulators and the local API. Accounts you create there are not production users.

Optional Gemini on your computer: copy `functions/.env.example` to `functions/.env` and fill in `GEMINI_API_KEY` and `GEMINI_MODEL` only. Restart `npm run api`. Do not put those names in a `VITE_` variable.

## Create the free Firebase project

1. Open https://console.firebase.google.com and create a project. If Google asks you to upgrade to Blaze, choose the free Spark plan and skip Cloud Functions.
2. Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save. Leave email link (passwordless) off.
3. Build → Firestore Database → Create database. Pick a region close to you. Start in production mode. The rules in this repo replace the default rules in the deploy step below.
4. Project settings (gear) → General → Your apps → Web (`</>`). Register an app. You do not need Firebase Hosting. Copy the `firebaseConfig` values. You will paste them into Vercel as:

| Config field | Vercel name |
| --- | --- |
| apiKey | `VITE_FIREBASE_API_KEY` |
| authDomain | `VITE_FIREBASE_AUTH_DOMAIN` |
| projectId | `VITE_FIREBASE_PROJECT_ID` |
| storageBucket | `VITE_FIREBASE_STORAGE_BUCKET` |
| messagingSenderId | `VITE_FIREBASE_MESSAGING_SENDER_ID` |
| appId | `VITE_FIREBASE_APP_ID` |

The web apiKey is not a secret. The service account in the next section is a secret.

## Deploy the rules

On your computer, in this repository:

```bash
npx firebase login
npx firebase deploy --only firestore,storage --project YOUR_PROJECT_ID
```

Replace `YOUR_PROJECT_ID` with the project id from the config (not the display name). This uploads Firestore rules, the indexes, and Storage rules. It does not deploy Cloud Functions. This repository does not contain any.

## Create the service account

The API uses this key to check sign-in tokens and to write Firestore. It bypasses the security rules, so it must never be in the website or in git.

1. Firebase console → Project settings → Service accounts.
2. Choose Firebase Admin SDK and Node.js.
3. Generate new private key, and confirm. A JSON file downloads.
4. Keep that file on your machine. Do not commit it, do not email it, and do not paste it into a `VITE_` variable.
5. You will paste its contents into the Vercel variable `FIREBASE_SERVICE_ACCOUNT_JSON`.

If the JSON box is awkward, use the three fields inside the file instead: `project_id` → `FIREBASE_PROJECT_ID`, `client_email` → `FIREBASE_CLIENT_EMAIL`, and `private_key` → `FIREBASE_PRIVATE_KEY`. Keep the `BEGIN PRIVATE KEY` and `END PRIVATE KEY` lines. If you must put the key on one line, replace each line break with the two characters `\n`.

If the key leaks, open the same Service accounts page, delete that key, and create a new one.

## Create the Vercel project

1. Create a free Vercel account and stay on Hobby. Read the commercial limit at the top of this document before you use the deployed site for real work.
2. Add a new project from the GitHub repository. Framework preset: Vite. Root directory: the repository root. Do not change the build command (`npm run build`) or the output directory (`dist`).
3. Before the first deploy, open Environment Variables and add the variables below for Production (and Preview if you use preview URLs).
4. Deploy. Vercel gives you a URL such as `https://something.vercel.app`.

Website variables:

| Name | Value |
| --- | --- |
| `VITE_USE_FIREBASE_EMULATORS` | `false` |
| `VITE_API_BASE_URL` | leave empty |
| `VITE_FIREBASE_API_KEY` | from the web app config |
| `VITE_FIREBASE_AUTH_DOMAIN` | from the web app config |
| `VITE_FIREBASE_PROJECT_ID` | from the web app config |
| `VITE_FIREBASE_STORAGE_BUCKET` | from the web app config |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | from the web app config |
| `VITE_FIREBASE_APP_ID` | from the web app config |

Server variables:

| Name | Value |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | the whole downloaded JSON file |
| `GEMINI_API_KEY` | leave empty until the key exists |
| `GEMINI_MODEL` | leave empty until you choose a model id |
| `ALLOWED_ORIGINS` | optional. The API already accepts the browser when the page and the API share a host. Set this only if the website is on a different origin. |

Do not set `FIRESTORE_EMULATOR_HOST` or `FIREBASE_AUTH_EMULATOR_HOST` on Vercel. Those names turn on the local emulators.

`VITE_` values are copied into the website at build time. After you change one, redeploy. After you change a server variable, redeploy as well (Deployments → Redeploy).

Open `https://YOUR_URL/api/health`. You should see `{"ok":true}`. Then open `https://YOUR_URL`, register with email and password, and create an organisation. With Gemini empty, the review screen says Gemini is not configured and does not fill in a profile.

## Add the Gemini key later

Get the key in Google AI Studio. Then:

1. Local: put it in `functions/.env` as `GEMINI_API_KEY`. Put the model id from AI Studio in `GEMINI_MODEL` (the id of the Flash model they show is a reasonable start). Restart `npm run api`.
2. Vercel: Project → Settings → Environment Variables. Set the same two names. Redeploy.

If either value is blank, profile extraction does not call Gemini. The screen says so. A mock profile is not substituted.

Other provider keys (`GOOGLE_PLACES_API_KEY`, `SEARCH_API_KEY`, and the rest of `functions/.env.example`) stay empty. The integrations screen shows them as not configured and not tested.

## Checks

```bash
npm run typecheck
npm test
npm run functions:build
npm run test:emulator
```

The emulator test starts Auth, Firestore, and Storage on ports 19099, 18080, and 19199, then starts the same API the app uses and calls it over HTTP. It does not start Cloud Functions.
