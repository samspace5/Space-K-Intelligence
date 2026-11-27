# Development roadmap

## Phase 1 — in this repository

Implemented: app shell and design tokens, email authentication, organisation creation, invites without email delivery, role checks, Firestore and Storage rules, SSRF-safe crawler, Gemini extraction when configured, manual profile fallback, evidence and confirmation gate, settings, and a dashboard whose counts come from Firestore queries.

Not done, and not simulated:

- A deployed Firebase project
- Cloud Tasks and Cloud Scheduler
- Secret Manager binding
- Playwright end-to-end tests
- Rules tests against the emulator until Java 21 is available
- A live Gemini run, unless both server variables are set and a real site is fetched

## Phase 2

Discovery providers, company records, deduplication, the signal detector runner, website audit, and scoring execution. Places data must follow Places retention terms. Non-local industries need a licensed B2B provider.

## Phase 3

Agent tools, campaigns, human approval, and email delivery. Nothing sends without approval.

## Phase 4

Conversations, pipeline, and analytics rates with shared numerator and denominator definitions.

## Phase 5

Quotas, billing, export, deletion, and tenant-level credentials. Consumer outreach, if it is ever built, is a separate module.
