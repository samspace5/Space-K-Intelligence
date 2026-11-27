import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { HttpsError, type CallableRequest } from "firebase-functions/v2/https";
import { z } from "zod";

if (getApps().length === 0) initializeApp();

export const db = getFirestore();
export const adminAuth = getAuth();

export function callableOptions() {
  const fromEnv = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  return {
    timeoutSeconds: 120,
    memory: "512MiB" as const,
    invoker: "public" as const,
    cors: fromEnv.length > 0 ? fromEnv : ["http://127.0.0.1:5173", "http://localhost:5173"],
  };
}

export function requireUser(request: CallableRequest) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const email = (request.auth.token.email ?? "").toLowerCase();
  return { uid: request.auth.uid, email };
}

export function parseInput<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new HttpsError("invalid-argument", parsed.error.issues[0]?.message ?? "That input is not valid.");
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
