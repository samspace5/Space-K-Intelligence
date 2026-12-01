# Architecture

Space K Intelligence is a multi-tenant B2B app. The browser never calls Gemini or another provider. The API on Vercel checks organisation membership, then reads or writes Firestore with the Firebase Admin SDK. Firebase Auth and Firestore stay on the Spark plan. Cloud Functions are not deployed. See `docs/hosting.md` for why this host was chosen and how to set it up.

Phase 1 runs profile extraction inside the API request. Each run still creates a job document with status, timestamps, and `execution: "inline"`. There is no background queue. The screen says so.

The organisation profile is the source later modules will read. Inferred fields keep source URLs, an evidence snippet, confidence, an extraction time, and `userConfirmed`. A field cited from a URL the crawler did not fetch is discarded. Discovery routes stay closed until an owner or admin confirms the profile.

Space K is seed context for a future tenant, not a branch in the product logic. Signal detectors and scoring weights are data on the profile. No detector runs in this phase.

Client writes to business collections are denied. The API is the write path.

The local API (`npm run api`) is that same server, pointed at the Auth and Firestore emulators. The browser calls `VITE_API_BASE_URL`, or the same origin when that variable is empty.
