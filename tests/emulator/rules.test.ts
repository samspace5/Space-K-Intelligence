import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { afterAll, beforeAll, describe, it } from "vitest";

const projectId = "demo-space-k-intelligence";
const orgA = "orgAorgAorgAorgAorgA";
const orgB = "orgBorgBorgBorgBorgB";
const userA = "userAuserAuserAuserA";
const userB = "userBuserBuserBuserB";
const adminA = "adminAadminAadminAad";
const managerA = "managerAmanagerAmana";
const memberA = "memberAmemberAmember";

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules: readFileSync("firebase/firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 18080,
    },
    storage: {
      rules: readFileSync("firebase/storage.rules", "utf8"),
      host: "127.0.0.1",
      port: 19199,
    },
  });
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, `users/${userA}`), { email: "a@example.com" });
    await setDoc(doc(db, `users/${userA}/memberships/${orgA}`), { orgId: orgA, role: "owner" });
    await setDoc(doc(db, `users/${userB}`), { email: "b@example.com" });
    await setDoc(doc(db, `organizations/${orgA}`), { name: "Org A" });
    await setDoc(doc(db, `organizations/${orgA}/members/${userA}`), { role: "owner", email: "a@example.com" });
    await setDoc(doc(db, `organizations/${orgA}/members/${adminA}`), { role: "admin", email: "admin-a@example.com" });
    await setDoc(doc(db, `organizations/${orgA}/members/${managerA}`), { role: "manager", email: "manager-a@example.com" });
    await setDoc(doc(db, `organizations/${orgA}/members/${memberA}`), { role: "member", email: "member-a@example.com" });
    await setDoc(doc(db, `organizations/${orgA}/companies/companyAcompanyAcomp`), { name: "A company" });
    await setDoc(doc(db, `organizations/${orgA}/invites/inviteAinviteAinviteA`), { email: "invite@example.com", status: "pending" });
    await setDoc(doc(db, `organizations/${orgA}/auditLogs/auditAauditAauditAaa`), { action: "org.created" });
    await setDoc(doc(db, `organizations/${orgB}`), { name: "Org B" });
    await setDoc(doc(db, `organizations/${orgB}/members/${userB}`), { role: "owner", email: "b@example.com" });
    await setDoc(doc(db, `organizations/${orgB}/companies/companyBcompanyBcomp`), { name: "B company" });
    await setDoc(doc(db, `organizations/${orgB}/invites/inviteBinviteBinviteB`), { email: "other@example.com", status: "pending" });
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe("firestore tenant isolation", () => {
  it("blocks a signed-out read", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, `organizations/${orgA}`)));
  });

  it("lets a member read their own organisation and blocks the other organisation", async () => {
    const db = testEnv.authenticatedContext(userA).firestore();
    await assertSucceeds(getDoc(doc(db, `organizations/${orgA}`)));
    await assertSucceeds(getDoc(doc(db, `organizations/${orgA}/companies/companyAcompanyAcomp`)));
    await assertFails(getDoc(doc(db, `organizations/${orgB}`)));
    await assertFails(getDoc(doc(db, `organizations/${orgB}/companies/companyBcompanyBcomp`)));
    await assertFails(getDoc(doc(db, `organizations/${orgB}/invites/inviteBinviteBinviteB`)));
  });

  it("blocks every client write, including inside the caller's own organisation", async () => {
    const db = testEnv.authenticatedContext(userA).firestore();
    await assertFails(setDoc(doc(db, `organizations/${orgA}/companies/newCompanyNewCompa`), { name: "nope" }));
    await assertFails(setDoc(doc(db, `organizations/${orgB}/companies/newCompanyNewCompb`), { name: "nope" }));
  });

  it("hides another user's account", async () => {
    const db = testEnv.authenticatedContext(userA).firestore();
    await assertSucceeds(getDoc(doc(db, `users/${userA}`)));
    await assertFails(getDoc(doc(db, `users/${userB}`)));
  });

  it("limits invites and audit logs to owners and admins", async () => {
    const owner = testEnv.authenticatedContext(userA).firestore();
    const admin = testEnv.authenticatedContext(adminA).firestore();
    const manager = testEnv.authenticatedContext(managerA).firestore();
    const member = testEnv.authenticatedContext(memberA).firestore();
    await assertSucceeds(getDoc(doc(owner, `organizations/${orgA}/invites/inviteAinviteAinviteA`)));
    await assertSucceeds(getDoc(doc(admin, `organizations/${orgA}/invites/inviteAinviteAinviteA`)));
    await assertSucceeds(getDoc(doc(owner, `organizations/${orgA}/auditLogs/auditAauditAauditAaa`)));
    await assertFails(getDoc(doc(manager, `organizations/${orgA}/invites/inviteAinviteAinviteA`)));
    await assertFails(getDoc(doc(member, `organizations/${orgA}/invites/inviteAinviteAinviteA`)));
    await assertFails(getDoc(doc(manager, `organizations/${orgA}/auditLogs/auditAauditAauditAaa`)));
    await assertFails(getDoc(doc(member, `organizations/${orgA}/auditLogs/auditAauditAauditAaa`)));
  });
});

describe("storage rules", () => {
  it("blocks authenticated and signed-out access", async () => {
    const signedIn = testEnv.authenticatedContext(userA).storage();
    const signedOut = testEnv.unauthenticatedContext().storage();
    await assertFails(Promise.resolve(signedIn.ref(`organizations/${orgA}/file.txt`).putString("secret")));
    await assertFails(Promise.resolve(signedOut.ref(`organizations/${orgB}/file.txt`).putString("secret")));
  });
});
