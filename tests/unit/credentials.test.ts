import { describe, expect, it } from "vitest";
import { resolveAdminConfig } from "../../functions/src/credentials";

const serviceAccount = {
  project_id: "space-k-dev",
  client_email: "api@space-k-dev.iam.gserviceaccount.com",
  private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
};

describe("Firebase Admin credentials", () => {
  it("uses the emulator project and ignores a service account when emulator hosts are set", () => {
    const config = resolveAdminConfig({
      FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
      FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
      GCLOUD_PROJECT: "demo-space-k-intelligence",
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount),
    });
    expect(config).toEqual({ mode: "emulator", projectId: "demo-space-k-intelligence" });
  });

  it("reads a service account JSON without putting the key in the error", () => {
    const config = resolveAdminConfig({ FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount) });
    expect(config).toEqual({
      mode: "service-account",
      projectId: "space-k-dev",
      clientEmail: "api@space-k-dev.iam.gserviceaccount.com",
      privateKey: serviceAccount.private_key,
    });

    const secret = "-----BEGIN PRIVATE KEY-----\nsuper-secret\n-----END PRIVATE KEY-----";
    expect(() => resolveAdminConfig({ FIREBASE_SERVICE_ACCOUNT_JSON: `{${secret}` })).toThrow(
      "FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.",
    );
    try {
      resolveAdminConfig({ FIREBASE_SERVICE_ACCOUNT_JSON: `{${secret}` });
    } catch (error) {
      expect(error instanceof Error ? error.message : "").not.toContain("super-secret");
    }
  });

  it("accepts the split env fields and turns escaped newlines back into a private key", () => {
    const config = resolveAdminConfig({
      FIREBASE_PROJECT_ID: "space-k-dev",
      FIREBASE_CLIENT_EMAIL: "api@space-k-dev.iam.gserviceaccount.com",
      FIREBASE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n",
    });
    expect(config).toEqual({
      mode: "service-account",
      projectId: "space-k-dev",
      clientEmail: "api@space-k-dev.iam.gserviceaccount.com",
      privateKey: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
    });
  });

  it("reports missing credentials instead of inventing a project", () => {
    expect(resolveAdminConfig({})).toEqual({ mode: "missing" });
    expect(() => resolveAdminConfig({ FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: "only-id" }) })).toThrow(
      /project_id, client_email, or private_key/,
    );
  });
});
