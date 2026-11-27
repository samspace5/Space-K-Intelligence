import { HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";
import { ROLES, type Role } from "../../shared/src/profile";
import { db } from "./admin";

export const orgIdSchema = z.string().regex(/^[A-Za-z0-9]{16,40}$/, "That organisation id is not valid.");
export const docIdSchema = z.string().regex(/^[A-Za-z0-9]{16,40}$/, "That id is not valid.");

export async function membershipRole(orgId: string, uid: string): Promise<Role> {
  const snap = await db.collection("organizations").doc(orgId).collection("members").doc(uid).get();
  const role = snap.data()?.role;
  if (!snap.exists || !ROLES.includes(role)) throw new HttpsError("permission-denied", "You do not belong to this organisation.");
  return role as Role;
}
