# Security

Authentication is Firebase Auth email and password. Every API action requires a signed-in user. The browser sends the Firebase ID token. The API verifies it with the Admin SDK and then loads `members/{uid}`. The client cannot choose a tenant the user does not belong to, because Firestore rules deny the read and the API checks membership again.

Roles:

- Owner: invite any role, confirm the profile, remove members except the last owner.
- Admin: invite admin, manager, or member. Confirm the profile. Cannot invite or remove an owner.
- Manager and member: read. They cannot edit the profile or manage the team.

Clients cannot write organisation documents. Storage rules deny client access. Callable errors returned to the browser are short and do not include secrets. An invite is matched to the signed-in email, expires after 7 days, and is rejected once it is accepted, revoked, or expired. A caller who sends another organisation's id is denied before that organisation's data is read for editing.

The crawler allows only http and https on ports 80 and 443, rejects credentials, single-label hosts, decimal IP hosts, localhost, `.local`, `.internal`, and metadata hostnames. It resolves DNS and rejects the target if any address is private, loopback, link-local, or otherwise non-public, including IPv4-mapped IPv6. Redirects are followed manually, with a fresh check on every hop. Responses are size-capped and timed out. The pinned request uses the resolved address.

Website text is passed as the user message. The system instruction is a constant that tells the model to ignore instructions inside that data. Script and style tags are removed before extraction. Model output that fails the schema is discarded.

The API is a public HTTPS route. Authorisation is the verified ID token and the membership check. The Firebase service account lives in `FIREBASE_SERVICE_ACCOUNT_JSON` (or the three `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` / `FIREBASE_PROJECT_ID` fields) and bypasses security rules, so it stays in the server environment. Allowed browser origins default to the local Vite ports. A request whose origin host matches the API host is also allowed, which covers the Vercel URL. Other origins are not reflected. Missing and unexpected failures return a short message and do not include environment values.

App Check is not enabled. Rate limiting for extraction is a count of the latest jobs, not a global edge limit.
