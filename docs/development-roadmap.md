# Development roadmap

## Phase 1 — in this repository

Implemented: app shell and design tokens, email authentication, organisation creation, invites without email delivery, role checks, Firestore and Storage rules, SSRF-safe crawler, Gemini extraction when configured, manual profile fallback, evidence and confirmation gate, settings, and a dashboard whose counts come from Firestore queries.

Not done, and not simulated:

- A deployed Firebase or Vercel project. Setup is documented in `docs/hosting.md`. The API is written for Vercel Functions so it can stay on Firebase Spark. Nobody has created those accounts from this repository.
- Cloud Tasks and Cloud Scheduler. Extraction stays inside the API request.
- Playwright end-to-end tests
- A live Gemini extraction. The sanitizer is unit-tested, and a real crawl stores page excerpts, but no model call is made unless both `GEMINI_API_KEY` and `GEMINI_MODEL` are set. There is no mock profile.

Emulator tests cover Firestore rules, Storage rules, cross-organisation API calls, role differences, and invite join, mismatch, reuse, and expiry. Run them with `npm run test:emulator`. They start Auth, Firestore, and Storage on their own ports and call the local API. They do not wipe the app on ports 8080 and 9099.

## Phase 2

Discovery providers, company records, deduplication, the signal detector runner, website audit, and scoring execution. Places data must follow Places retention terms. Non-local industries need a licensed B2B provider.

## Phase 3

Agent tools, campaigns, human approval, and email delivery. Nothing sends without approval.

## Phase 4

Conversations, pipeline, and analytics rates with shared numerator and denominator definitions.

## Phase 5

Quotas, billing, export, deletion, and tenant-level credentials. Consumer outreach, if it is ever built, is a separate module.
