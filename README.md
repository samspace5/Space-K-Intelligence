# Space K Intelligence

Multi-tenant B2B prospecting platform. Space K is the first tenant, not a hardcoded market.

Phase 1 is the foundation: authentication, organisations, tenant rules, website onboarding, and a dashboard of real queries. Discovery, signals, outreach, and CRM modules are routed but not implemented. They do not pretend to return data.

Firebase Auth and Firestore stay on the free Spark plan. The website and the API run on Vercel. Spark cannot deploy Cloud Functions, so the API is a Node function instead. Read `docs/hosting.md` before you create the accounts. Vercel Hobby is free for personal, non-commercial use. It is not the licence for a live business.

## Run locally

Install dependencies, then start the emulators, the API, and the website in three terminals.

```bash
npm install
npm run emulators
npm run api
npm run dev
```

Open http://127.0.0.1:5173. The app shows a banner when it is talking to the local emulators. http://127.0.0.1:8787/api/health should return `{"ok":true}` before you use the app. Register an account, create an organisation, and review the profile.

The emulator project id is `demo-space-k-intelligence`. It is not a deployed Firebase project.

The Firestore emulator needs Java 21 or newer.

## Profile extraction

The crawler runs on the server and refuses private, loopback, and metadata addresses. Gemini runs only when both `GEMINI_API_KEY` and `GEMINI_MODEL` are set. See `functions/.env.example`. If either is missing, or the site cannot be read, the product opens a manual profile and does not invent one.

Paste the Gemini key later in `functions/.env` for local use, and in the Vercel project environment for the deployed API. Redeploy after you change Vercel variables. No provider key belongs in a `VITE_` variable.

## Production setup

`docs/hosting.md` walks through a Spark project, Auth, Firestore, rules, the service account, the Vercel project, and where the Gemini key goes. Do not upgrade Firebase to Blaze for this step.

## Checks

```bash
npm run typecheck
npm test
npm run functions:build
npm run test:emulator
```

## Docs

Architecture, hosting, data, integrations, security, compliance, and the phase roadmap are in `docs/`.
