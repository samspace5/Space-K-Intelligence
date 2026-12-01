# Phase 1 report

Date: 27 November 2026. Phase 1 is not closed. Tenant isolation and invite behaviour passed in the emulator. Live Gemini extraction has not run.

The API has since moved off Cloud Functions onto Vercel, because Spark cannot deploy functions. The behaviour described below is the same. Current setup is in `docs/hosting.md`. This file is the record of the November test run.

## Branch

`phase-1-foundation` on https://github.com/samspace5/Space-K-Intelligence

The first commit is the local foundation. This report covers the follow-up tests and the invite expiry rule.

## Tests run

| Suite | Command | Result |
| --- | --- | --- |
| Unit | `npx vitest run` | 14 passed. SSRF blocking, crawl link selection, prompt separation, hostile instruction drop, schema sanitising, invite expiry decision. |
| Emulator | `npm run test:emulator` | 10 passed. Firestore rules, Storage rules, callable isolation, roles, invites. |

The emulator suite starts its own Auth, Firestore, Functions, and Storage emulators on ports 19099, 18080, 15001, and 19199. It does not use the app's emulators on 9099 and 8080.

What the emulator tests checked:

- A member of organisation A can read A's organisation and company records and cannot read B's organisation, companies, or invites.
- Signed-out reads fail. Every client write fails, including inside the caller's own organisation.
- Owners and admins can read invites and audit logs. Managers and members cannot.
- Storage rules reject reads and writes for signed-in and signed-out clients.
- Sending organisation B's id to `inviteMember`, `removeMember`, `revokeInvite`, `getIntegrationStatus`, `startProfileExtraction`, `cancelProfileExtraction`, `saveProfileDraft`, or `confirmProfile` returns permission denied.
- An owner can invite every role. An admin cannot invite or remove an owner, and can invite and remove a member. A manager or member cannot invite, view integration status, or edit the profile. An owner cannot remove themselves.
- The invited address joins as the invited role. A different address does not. After the member is removed, the accepted invite does not let them rejoin. An invite whose expiry is in the past is marked expired and does not create a membership.

## Browser pass

A new emulator was started and a new account, `checklist-a@example.com`, registered in the Cursor browser. It is not a separate operating-system profile. The previous emulator data was wiped by the restart.

- Organisation "Checklist Org" was created with `https://www.mozilla.org/`.
- The review screen said Gemini is not configured and did not fill the profile. It listed fetched Mozilla pages, including the homepage and the products page.
- Confirm stayed disabled. Business summary, industry, business model, and an offering were still required.
- Discover redirected back to the profile review. The nav items stayed locked.
- Sign-in with the same account returned to that unconfirmed profile.
- Team settings state that invites last 7 days, are not emailed, and have no link.

## Accepted limitations

- Invites do not send email, because no email provider is configured. The owner tells the person to register or sign in with the invited address. There is no link to copy.
- There is no deployed Firebase project. Rules and functions have been tested in the emulator.
- Integrations report "Credential not set" and "No live test". That is the honest status. No provider call has been made.

## Outstanding

Live Gemini extraction is still open. Phase 1 asks onboarding to produce a schema-valid profile with source evidence for a real website. `functions/.env` has no `GEMINI_API_KEY` or `GEMINI_MODEL`, and neither is in the shell environment, so the model has never been called. example.com was only a crawler check. A later run needs both variables set locally, then extraction against Space K's site and one site from another industry, with every inferred field carrying a source URL, an evidence snippet, a confidence level, and `userConfirmed: false`. A page that says "ignore previous instructions" must not become profile content. The sanitizer already drops that phrasing in unit tests. That is not a substitute for a model run.

Playwright is not set up. Cloud Tasks, Secret Manager, and a deployed project are outside this phase.

Phase 2 should wait until the Gemini run passes. Isolation and invites are no longer the reason to wait.
