# Security

Authentication is Firebase Auth email and password. Every callable requires a signed-in user. Organisation actions load `members/{uid}` on the server. The client cannot choose a tenant the user does not belong to, because Firestore rules deny the read and the function checks membership again.

Roles:

- Owner: invite any role, confirm the profile, remove members except the last owner.
- Admin: invite admin, manager, or member. Confirm the profile. Cannot invite or remove an owner.
- Manager and member: read. They cannot edit the profile or manage the team.

Clients cannot write organisation documents. Storage rules deny client access. Callable errors returned to the browser are short and do not include secrets. An invite is matched to the signed-in email, expires after 7 days, and is rejected once it is accepted, revoked, or expired. A caller who sends another organisation's id is denied before that organisation's data is read for editing.

The crawler allows only http and https on ports 80 and 443, rejects credentials, single-label hosts, decimal IP hosts, localhost, `.local`, `.internal`, and metadata hostnames. It resolves DNS and rejects the target if any address is private, loopback, link-local, or otherwise non-public, including IPv4-mapped IPv6. Redirects are followed manually, with a fresh check on every hop. Responses are size-capped and timed out. The pinned request uses the resolved address.

Website text is passed as the user message. The system instruction is a constant that tells the model to ignore instructions inside that data. Script and style tags are removed before extraction. Model output that fails the schema is discarded.

IAM `invoker` is public so the callable SDK can reach the function. Authorisation is the membership check, not the Cloud IAM principal. Allowed browser origins default to the local Vite ports.

App Check is not enabled. Rate limiting for extraction is a count of the latest jobs, not a global edge limit.
