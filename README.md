# Space K Intelligence

Multi-tenant B2B prospecting platform. Space K is the first tenant, not a hardcoded market.

Phase 1 is the foundation: authentication, organisations, tenant rules, website onboarding, and a dashboard of real queries. Discovery, signals, outreach, and CRM modules are routed but not implemented. They do not pretend to return data.

## Run locally

Install dependencies, then start the Firebase emulators and the web app in two terminals.

```bash
npm install
npm run emulators
npm run dev
```

Open http://127.0.0.1:5173. The app shows a banner when it is talking to the local emulators. Register an account there, create an organisation, and review the profile.

The emulator project id is `demo-space-k-intelligence`. It is not a deployed Firebase project.

The Firestore emulator needs Java 21 or newer. If `java -version` still reports Java 8, set `JAVA_HOME` to a JDK 21 install before starting the emulators. On this machine that install is `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`.

## Profile extraction

The crawler runs on the server and refuses private, loopback, and metadata addresses. Gemini runs only when both `GEMINI_API_KEY` and `GEMINI_MODEL` are set in the functions environment. See `functions/.env.example`. If either is missing, or the site cannot be read, the product opens a manual profile and does not invent one.

No provider key belongs in a `VITE_` variable.

## Checks

```bash
npm run typecheck
npm test
npm run functions:build
```

## Docs

Architecture, data, integrations, security, compliance, and the phase roadmap are in `docs/`.
