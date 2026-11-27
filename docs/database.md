# Database

Firestore is organisation-scoped.

- `users/{uid}` and `users/{uid}/memberships/{orgId}` let a person find their organisations. Clients can read only their own user documents. They cannot write them.
- `organizations/{orgId}` stores the name, website, `profileStatus`, and the confirmed and draft version ids. `outreachScope` is `b2b`.
- `organizations/{orgId}/members/{uid}` is the authorisation record. Rules and functions both use it.
- `organizations/{orgId}/profile/{versionId}` stores a versioned profile. Status is `draft`, `confirmed`, or `archived`.
- `organizations/{orgId}/invites/{inviteId}` stores pending invites. No email is sent.
- `organizations/{orgId}/jobs/{jobId}` stores extraction runs.
- `organizations/{orgId}/auditLogs/{logId}` stores short audit entries. Page text is not copied here.
- Later collections (`companies`, `contacts`, `messages`, `deals`, `tasks`, `agentRuns`, `campaigns`, `conversations`, `recommendations`) are queried by the dashboard and are empty in this phase.

Composite indexes for those future queries are declared in `firebase/firestore.indexes.json`, including the collection-group invite lookup. They are not deployed.

Large audit screenshots are not produced yet. Storage rules deny all client access.
