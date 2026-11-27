# Architecture

Space K Intelligence is a multi-tenant B2B app. The browser never calls Gemini or another provider. Cloud Functions check organisation membership, then read or write Firestore with the Admin SDK.

Phase 1 runs profile extraction inside the callable request. Each run still creates a job document with status, timestamps, and `execution: "inline"`. Cloud Tasks is not connected because this repository is not bound to a Google Cloud project. The interface says so. Do not describe that path as a queue.

The organisation profile is the source later modules will read. Inferred fields keep source URLs, an evidence snippet, confidence, an extraction time, and `userConfirmed`. A field cited from a URL the crawler did not fetch is discarded. Discovery routes stay closed until an owner or admin confirms the profile.

Space K is seed context for a future tenant, not a branch in the product logic. Signal detectors and scoring weights are data on the profile. No detector runs in this phase.

Client writes to business collections are denied. The callable layer is the write path.
