import { auth } from "./firebase";

function apiBase() {
  return (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
}

export async function callFunction<T>(name: string, data: unknown) {
  if (!auth?.currentUser) throw Object.assign(new Error("Sign in required."), { code: "unauthenticated" });
  const token = await auth.currentUser.getIdToken();
  let response: Response;
  try {
    response = await fetch(`${apiBase()}/api/callables/${name}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ data: data ?? {} }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch";
    throw Object.assign(new Error(message), { code: "unavailable" });
  }
  const body = (await response.json().catch(() => null)) as { result?: T; error?: { status?: string; message?: string } } | null;
  if (!response.ok || body?.error) {
    const status = body?.error?.status ?? "internal";
    const message = body?.error?.message ?? "The request failed.";
    throw Object.assign(new Error(message), { code: status.toLowerCase().replaceAll("_", "-") });
  }
  return body?.result as T;
}

export function errorMessage(error: unknown) {
  if (error && typeof error === "object" && "message" in error) {
    const message = String((error as { message: string }).message);
    const code = "code" in error ? String((error as { code: string }).code).toLowerCase() : "";
    if (code.includes("unauthenticated")) return "Sign in required.";
    if (code.includes("unavailable") || message.includes("Failed to fetch") || message.includes("NetworkError")) {
      return "The server could not be reached. If you are running locally, start the Firebase emulators and npm run api.";
    }
    const clean = message.replace(/^FirebaseError:\s*/i, "").trim();
    if (clean && clean.length < 240 && !/api[_ ]?key|secret|token|BEGIN /i.test(clean)) return clean;
  }
  return "The request failed.";
}
