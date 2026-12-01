export type AdminConfig =
  | { mode: "emulator"; projectId: string }
  | { mode: "service-account"; projectId: string; clientEmail: string; privateKey: string }
  | { mode: "missing" };

type Env = Record<string, string | undefined>;

function serviceAccountFromJson(json: string): AdminConfig {
  let parsed: { project_id?: unknown; client_email?: unknown; private_key?: unknown };
  try {
    parsed = JSON.parse(json) as { project_id?: unknown; client_email?: unknown; private_key?: unknown };
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.");
  }
  const projectId = typeof parsed.project_id === "string" ? parsed.project_id : "";
  const clientEmail = typeof parsed.client_email === "string" ? parsed.client_email : "";
  const privateKey = typeof parsed.private_key === "string" ? parsed.private_key : "";
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.");
  }
  return { mode: "service-account", projectId, clientEmail, privateKey };
}

export function resolveAdminConfig(env: Env): AdminConfig {
  if (env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST) {
    return {
      mode: "emulator",
      projectId: env.FIREBASE_PROJECT_ID || env.GCLOUD_PROJECT || "demo-space-k-intelligence",
    };
  }
  const json = env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (json) return serviceAccountFromJson(json);
  const projectId = env.FIREBASE_PROJECT_ID?.trim() ?? "";
  const clientEmail = env.FIREBASE_CLIENT_EMAIL?.trim() ?? "";
  const privateKey = (env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");
  if (projectId && clientEmail && privateKey.includes("BEGIN PRIVATE KEY")) {
    return { mode: "service-account", projectId, clientEmail, privateKey };
  }
  return { mode: "missing" };
}
