import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { beforeAll, describe, expect, it } from "vitest";

const projectId = "demo-space-k-intelligence";
const functionsOrigin = "http://127.0.0.1:15001/demo-space-k-intelligence/us-central1";
const authOrigin = "http://127.0.0.1:19099";
const password = "isolation-pass";

if (!getApps().length) initializeApp({ projectId });
const adminDb = getFirestore();

type Account = { token: string; uid: string; email: string };
type CallBody = { result?: Record<string, unknown>; error?: { status?: string; message?: string } };

async function signUp(email: string): Promise<Account> {
  const response = await fetch(`${authOrigin}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const body = (await response.json()) as { idToken?: string; localId?: string; error?: { message?: string } };
  if (!body.idToken || !body.localId) throw new Error(body.error?.message ?? "Auth emulator did not return a token.");
  return { token: body.idToken, uid: body.localId, email };
}

async function call(name: string, token: string, data: unknown) {
  const response = await fetch(`${functionsOrigin}/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ data }),
  });
  const body = (await response.json()) as CallBody;
  return body;
}

function expectDenied(body: CallBody) {
  expect(body.error?.status).toBe("PERMISSION_DENIED");
}

describe("callable tenant isolation and invites", () => {
  const stamp = Date.now();
  let ownerA: Account;
  let ownerB: Account;
  let admin: Account;
  let manager: Account;
  let member: Account;
  let joiner: Account;
  let stranger: Account;
  let expiredUser: Account;
  let orgA = "";
  let orgB = "";
  let joinerInvite = "";

  beforeAll(async () => {
    ownerA = await signUp(`owner-a-${stamp}@example.com`);
    ownerB = await signUp(`owner-b-${stamp}@example.com`);
    admin = await signUp(`admin-${stamp}@example.com`);
    manager = await signUp(`manager-${stamp}@example.com`);
    member = await signUp(`member-${stamp}@example.com`);
    joiner = await signUp(`joiner-${stamp}@example.com`);
    stranger = await signUp(`stranger-${stamp}@example.com`);
    expiredUser = await signUp(`expired-${stamp}@example.com`);
  });

  it("creates two organisations", async () => {
    const createdA = await call("createOrganization", ownerA.token, { name: "Org A", websiteUrl: "https://example.com/" });
    const createdB = await call("createOrganization", ownerB.token, { name: "Org B", websiteUrl: "https://example.com/" });
    orgA = String(createdA.result?.orgId ?? "");
    orgB = String(createdB.result?.orgId ?? "");
    expect(orgA).toMatch(/^[A-Za-z0-9]{16,40}$/);
    expect(orgB).toMatch(/^[A-Za-z0-9]{16,40}$/);
    expect(orgA).not.toBe(orgB);
  });

  it("rejects every organisation function when the caller sends the other organisation id", async () => {
    const foreign = { orgId: orgB };
    expectDenied(await call("inviteMember", ownerA.token, { ...foreign, email: `nope-${stamp}@example.com`, role: "member" }));
    expectDenied(await call("removeMember", ownerA.token, { ...foreign, memberId: ownerB.uid }));
    expectDenied(await call("revokeInvite", ownerA.token, { ...foreign, inviteId: "inviteinviteinvite11" }));
    expectDenied(await call("getIntegrationStatus", ownerA.token, foreign));
    expectDenied(await call("startProfileExtraction", ownerA.token, foreign));
    expectDenied(await call("cancelProfileExtraction", ownerA.token, { ...foreign, jobId: "jobjobjobjobjobjob1" }));
    expectDenied(await call("saveProfileDraft", ownerA.token, foreign));
    expectDenied(await call("confirmProfile", ownerA.token, foreign));
  });

  it("keeps owner, admin, manager, and member permissions apart", async () => {
    expect((await call("inviteMember", ownerA.token, { orgId: orgA, email: admin.email, role: "admin" })).result?.inviteId).toBeTruthy();
    expect((await call("inviteMember", ownerA.token, { orgId: orgA, email: manager.email, role: "manager" })).result?.inviteId).toBeTruthy();
    expect((await call("inviteMember", ownerA.token, { orgId: orgA, email: member.email, role: "member" })).result?.inviteId).toBeTruthy();
    expect((await call("bootstrapUser", admin.token, { displayName: "Admin" })).result?.joined).toContain(orgA);
    expect((await call("bootstrapUser", manager.token, { displayName: "Manager" })).result?.joined).toContain(orgA);
    expect((await call("bootstrapUser", member.token, { displayName: "Member" })).result?.joined).toContain(orgA);

    expectDenied(await call("inviteMember", admin.token, { orgId: orgA, email: `second-owner-${stamp}@example.com`, role: "owner" }));
    const invitedByAdmin = await call("inviteMember", admin.token, { orgId: orgA, email: `extra-${stamp}@example.com`, role: "member" });
    expect(invitedByAdmin.result?.emailed).toBe(false);
    expectDenied(await call("inviteMember", manager.token, { orgId: orgA, email: `mgr-${stamp}@example.com`, role: "member" }));
    expectDenied(await call("inviteMember", member.token, { orgId: orgA, email: `mem-${stamp}@example.com`, role: "member" }));
    expectDenied(await call("getIntegrationStatus", manager.token, { orgId: orgA }));
    expectDenied(await call("getIntegrationStatus", member.token, { orgId: orgA }));
    expect((await call("getIntegrationStatus", admin.token, { orgId: orgA })).result?.scope).toBe("deployment");
    expectDenied(await call("saveProfileDraft", manager.token, { orgId: orgA }));
    expectDenied(await call("confirmProfile", member.token, { orgId: orgA }));
    expectDenied(await call("removeMember", admin.token, { orgId: orgA, memberId: ownerA.uid }));
    expectDenied(await call("removeMember", member.token, { orgId: orgA, memberId: manager.uid }));
    expectDenied(await call("removeMember", ownerA.token, { orgId: orgA, memberId: ownerA.uid }));
    expect((await call("removeMember", admin.token, { orgId: orgA, memberId: member.uid })).result?.ok).toBe(true);
  });

  it("joins only the invited address, and rejects a reused or expired invite", async () => {
    const invite = await call("inviteMember", ownerA.token, { orgId: orgA, email: joiner.email, role: "manager" });
    joinerInvite = String(invite.result?.inviteId ?? "");
    expect(joinerInvite).toMatch(/^[A-Za-z0-9]{16,40}$/);

    const strangerJoin = await call("bootstrapUser", stranger.token, { displayName: "Stranger" });
    expect(strangerJoin.result?.joined).toEqual([]);
    const strangerMember = await adminDb.collection("organizations").doc(orgA).collection("members").doc(stranger.uid).get();
    expect(strangerMember.exists).toBe(false);

    const joined = await call("bootstrapUser", joiner.token, { displayName: "Joiner" });
    expect(joined.result?.joined).toContain(orgA);
    const memberDoc = await adminDb.collection("organizations").doc(orgA).collection("members").doc(joiner.uid).get();
    expect(memberDoc.data()?.role).toBe("manager");

    expect((await call("removeMember", ownerA.token, { orgId: orgA, memberId: joiner.uid })).result?.ok).toBe(true);
    const reused = await call("bootstrapUser", joiner.token, { displayName: "Joiner" });
    expect(reused.result?.joined).toEqual([]);
    const inviteDoc = await adminDb.collection("organizations").doc(orgA).collection("invites").doc(joinerInvite).get();
    expect(inviteDoc.data()?.status).toBe("accepted");
    const rejoined = await adminDb.collection("organizations").doc(orgA).collection("members").doc(joiner.uid).get();
    expect(rejoined.exists).toBe(false);

    const expiredRef = adminDb.collection("organizations").doc(orgA).collection("invites").doc();
    await expiredRef.set({
      email: expiredUser.email,
      role: "member",
      status: "pending",
      orgId: orgA,
      invitedBy: ownerA.uid,
      createdAt: Timestamp.fromDate(new Date(Date.now() - 8 * 24 * 60 * 60 * 1000)),
      expiresAt: Timestamp.fromDate(new Date(Date.now() - 60 * 1000)),
    });
    const expiredJoin = await call("bootstrapUser", expiredUser.token, { displayName: "Expired" });
    expect(expiredJoin.result?.joined).toEqual([]);
    expect((await expiredRef.get()).data()?.status).toBe("expired");
    expect((await adminDb.collection("organizations").doc(orgA).collection("members").doc(expiredUser.uid).get()).exists).toBe(false);
  });
});
