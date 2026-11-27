import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import { INVITE_TTL_MS, inviteAcceptance } from "../../shared/src/invites";
import { ROLES, type Role } from "../../shared/src/profile";
import { canInvite, canManageTeam, canRemoveMember, removalKeepsOwner } from "../../shared/src/permissions";
import { audit, callableOptions, db, parseInput, requireUser } from "./admin";
import { docIdSchema, membershipRole, orgIdSchema } from "./members";

const displayNameSchema = z.string().trim().min(2).max(80);

async function acceptPendingInvites(uid: string, email: string, displayName: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [] as string[];
  const invites = await db.collectionGroup("invites").where("email", "==", normalized).where("status", "==", "pending").limit(20).get();
  const joined: string[] = [];
  for (const invite of invites.docs) {
    const data = invite.data();
    const expiresAt = typeof data.expiresAt?.toDate === "function" ? data.expiresAt.toDate() : null;
    const decision = inviteAcceptance(String(data.status ?? ""), expiresAt, new Date());
    if (decision === "expired") {
      await invite.ref.set({ status: "expired", expiredAt: FieldValue.serverTimestamp() }, { merge: true });
      continue;
    }
    if (decision !== "accept") continue;
    const orgId = String(data.orgId ?? "");
    const role = data.role as Role;
    if (!orgId || !ROLES.includes(role)) continue;
    const org = await db.collection("organizations").doc(orgId).get();
    if (!org.exists) continue;
    const batch = db.batch();
    batch.set(
      db.collection("organizations").doc(orgId).collection("members").doc(uid),
      { role, email: normalized, displayName, status: "active", joinedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
    batch.set(
      db.collection("users").doc(uid).collection("memberships").doc(orgId),
      { orgId, name: org.data()?.name ?? "Organisation", role, profileStatus: org.data()?.profileStatus ?? "unconfirmed" },
      { merge: true },
    );
    batch.set(invite.ref, { status: "accepted", acceptedBy: uid, acceptedAt: FieldValue.serverTimestamp() }, { merge: true });
    await batch.commit();
    await audit(orgId, uid, "member.joined", `${email} joined from an invite.`);
    joined.push(orgId);
  }
  return joined;
}

export const bootstrapUser = onCall(callableOptions(), async (request) => {
  const user = requireUser(request);
  const input = parseInput(z.object({ displayName: displayNameSchema.optional() }), request.data ?? {});
  const displayName = input.displayName || user.email || "Member";
  await db.collection("users").doc(user.uid).set(
    { email: user.email, displayName, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  const joined = await acceptPendingInvites(user.uid, user.email ?? "", displayName);
  return { ok: true, joined };
});

export const createOrganization = onCall(callableOptions(), async (request) => {
  const user = requireUser(request);
  const input = parseInput(
    z.object({
      name: displayNameSchema,
      websiteUrl: z.string().trim().max(300),
      displayName: displayNameSchema.optional(),
    }),
    request.data,
  );
  let website: URL;
  try {
    website = new URL(input.websiteUrl);
  } catch {
    throw new HttpsError("invalid-argument", "Enter an http or https URL.");
  }
  if (website.protocol !== "http:" && website.protocol !== "https:") {
    throw new HttpsError("invalid-argument", "Enter an http or https URL.");
  }
  const displayName = input.displayName || user.email || "Owner";
  const orgRef = db.collection("organizations").doc();
  const batch = db.batch();
  batch.set(db.collection("users").doc(user.uid), { email: user.email, displayName, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  batch.set(orgRef, {
    name: input.name,
    websiteUrl: website.toString(),
    profileStatus: "unconfirmed",
    confirmedVersionId: null,
    draftVersionId: null,
    outreachScope: "b2b",
    createdBy: user.uid,
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.set(orgRef.collection("members").doc(user.uid), {
    role: "owner",
    email: user.email,
    displayName,
    status: "active",
    joinedAt: FieldValue.serverTimestamp(),
  });
  batch.set(db.collection("users").doc(user.uid).collection("memberships").doc(orgRef.id), {
    orgId: orgRef.id,
    name: input.name,
    role: "owner",
    profileStatus: "unconfirmed",
  });
  await batch.commit();
  await audit(orgRef.id, user.uid, "org.created", `Created ${input.name}.`);
  await acceptPendingInvites(user.uid, user.email ?? "", displayName);
  return { orgId: orgRef.id };
});

export const inviteMember = onCall(callableOptions(), async (request) => {
  const user = requireUser(request);
  const input = parseInput(
    z.object({
      orgId: orgIdSchema,
      email: z.string().trim().email().max(160),
      role: z.enum(ROLES),
    }),
    request.data,
  );
  const actor = await membershipRole(input.orgId, user.uid);
  if (!canInvite(actor, input.role)) throw new HttpsError("permission-denied", "You cannot invite that role.");
  const email = input.email.toLowerCase();
  const pending = await db.collection("organizations").doc(input.orgId).collection("invites").where("status", "==", "pending").limit(50).get();
  if (pending.docs.some((doc) => doc.data().email === email)) {
    throw new HttpsError("already-exists", "That email already has a pending invite.");
  }
  const ref = db.collection("organizations").doc(input.orgId).collection("invites").doc();
  const now = Date.now();
  await ref.set({
    email,
    role: input.role,
    status: "pending",
    orgId: input.orgId,
    invitedBy: user.uid,
    createdAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(now + INVITE_TTL_MS),
  });
  await audit(input.orgId, user.uid, "member.invited", `Invite saved for ${email}. No email was sent.`);
  return { inviteId: ref.id, emailed: false };
});

export const revokeInvite = onCall(callableOptions(), async (request) => {
  const user = requireUser(request);
  const input = parseInput(z.object({ orgId: orgIdSchema, inviteId: docIdSchema }), request.data);
  const actor = await membershipRole(input.orgId, user.uid);
  if (!canManageTeam(actor)) throw new HttpsError("permission-denied", "Only an owner or admin can revoke an invite.");
  const ref = db.collection("organizations").doc(input.orgId).collection("invites").doc(input.inviteId);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.status !== "pending") throw new HttpsError("not-found", "That invite is not pending.");
  await ref.set({ status: "revoked", revokedBy: user.uid, revokedAt: FieldValue.serverTimestamp() }, { merge: true });
  await audit(input.orgId, user.uid, "invite.revoked", "A pending invite was revoked.");
  return { ok: true };
});

export const removeMember = onCall(callableOptions(), async (request) => {
  const user = requireUser(request);
  const input = parseInput(z.object({ orgId: orgIdSchema, memberId: z.string().min(1).max(128) }), request.data);
  const actor = await membershipRole(input.orgId, user.uid);
  const targetSnap = await db.collection("organizations").doc(input.orgId).collection("members").doc(input.memberId).get();
  const targetRole = targetSnap.data()?.role as Role | undefined;
  if (!targetSnap.exists || !targetRole || !ROLES.includes(targetRole)) throw new HttpsError("not-found", "That member was not found.");
  if (!canRemoveMember(actor, targetRole, user.uid === input.memberId)) {
    throw new HttpsError("permission-denied", "You cannot remove that member.");
  }
  const owners = await db.collection("organizations").doc(input.orgId).collection("members").where("role", "==", "owner").get();
  if (!removalKeepsOwner(owners.size, targetRole)) throw new HttpsError("failed-precondition", "The last owner cannot be removed.");
  const batch = db.batch();
  batch.delete(targetSnap.ref);
  batch.delete(db.collection("users").doc(input.memberId).collection("memberships").doc(input.orgId));
  await batch.commit();
  await audit(input.orgId, user.uid, "member.removed", "A member was removed.");
  return { ok: true };
});
