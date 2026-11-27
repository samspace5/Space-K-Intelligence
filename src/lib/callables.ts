import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

export async function callFunction<T>(name: string, data: unknown) {
  if (!functions) throw new Error("Firebase is not configured.");
  const callable = httpsCallable(functions, name);
  const result = await callable(data);
  return result.data as T;
}

export function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    const message = String((error as { message: string }).message);
    const code = "code" in error ? String((error as { code: string }).code) : "";
    if (code.includes("unauthenticated")) return "Sign in required.";
    if (code.includes("unavailable") || message.includes("Failed to fetch") || message.includes("internal")) {
      return "The server could not be reached. If you are running locally, start the Firebase emulators.";
    }
    const clean = message.replace(/^FirebaseError:\s*/i, "").trim();
    if (clean && clean.length < 240 && !/api[_ ]?key|secret|token|BEGIN /i.test(clean)) return clean;
  }
  return "The request failed.";
}
