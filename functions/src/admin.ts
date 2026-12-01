import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { resolveAdminConfig } from "./credentials";
import { ApiError } from "./errors";

export function initAdmin() {
  if (getApps().length > 0) return;
  const config = resolveAdminConfig(process.env);
  if (config.mode === "emulator") {
    initializeApp({ projectId: config.projectId });
    return;
  }
  if (config.mode === "service-account") {
    initializeApp({
      credential: cert({
        projectId: config.projectId,
        clientEmail: config.clientEmail,
        privateKey: config.privateKey,
      }),
      projectId: config.projectId,
    });
    return;
  }
  throw new Error("Firebase Admin credentials are missing. Set FIREBASE_SERVICE_ACCOUNT_JSON on the server.");
}

initAdmin();

export const db = getFirestore();
export const adminAuth = getAuth();

export type CallContext = {
  auth?: { uid: string; token: { email?: string } };
  data: unknown;
};

export function requireUser(request: CallContext) {
  if (!request.auth?.uid) throw new ApiError("unauthenticated", "Sign in required.");
  const email = (request.auth.token.email ?? "").toLowerCase();
  return { uid: request.auth.uid, email };
}

export function parseInput<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError("invalid-argument", parsed.error.issues[0]?.message ?? "That input is not valid.");
  return parsed.data;
}

export async function audit(orgId: string, actorId: string, action: string, summary: string) {
  await db.collection("organizations").doc(orgId).collection("auditLogs").add({
    action,
    actorId,
    summary,
    createdAt: new Date(),
  });
}
