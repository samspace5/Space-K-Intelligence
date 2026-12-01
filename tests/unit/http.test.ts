import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../functions/src/errors";
import { callableName, dispatchCallable, originAllowed, rawBodyFromParts, type CallableHandler } from "../../functions/src/http";

const allowedOrigins = ["http://127.0.0.1:5173", "http://localhost:5173"];

function handlerResult(result: unknown): CallableHandler {
  return async () => result;
}

async function dispatch(overrides: Partial<Parameters<typeof dispatchCallable>[0]> = {}) {
  const verifyToken = overrides.verifyToken ?? (async () => ({ uid: "user-1", email: "Owner@Example.com" }));
  const handlers = overrides.handlers ?? { createOrganization: handlerResult({ orgId: "abc" }) };
  return dispatchCallable({
    method: "POST",
    url: "/api/callables/createOrganization",
    origin: undefined,
    host: "127.0.0.1:8787",
    authorization: "Bearer token-1",
    rawBody: JSON.stringify({ data: { name: "Org" } }),
    handlers,
    verifyToken,
    allowedOrigins,
    ...overrides,
  });
}

describe("callable HTTP adapter", () => {
  it("keeps a streamed body and falls back to a parsed Vercel body", () => {
    expect(rawBodyFromParts('{"data":{"name":"Org"}}', undefined)).toBe('{"data":{"name":"Org"}}');
    expect(rawBodyFromParts("", { data: { name: "Org" } })).toBe('{"data":{"name":"Org"}}');
    expect(rawBodyFromParts("  ", '{"data":{"ok":true}}')).toBe('{"data":{"ok":true}}');
    expect(rawBodyFromParts("", undefined)).toBe("");
  });

  it("reads the action name from the path or the route parameter", () => {
    expect(callableName("/api/callables/inviteMember")).toBe("inviteMember");
    expect(callableName("/api/callables/inviteMember?x=1")).toBe("inviteMember");
    expect(callableName("/", "saveProfileDraft")).toBe("saveProfileDraft");
    expect(callableName("/api/callables/../admin")).toBe("");
  });

  it("allows the local app origin and the same host", () => {
    expect(originAllowed("http://127.0.0.1:5173", "127.0.0.1:8787", allowedOrigins)).toBe(true);
    expect(originAllowed("https://evil.example", "api.example", allowedOrigins)).toBe(false);
    expect(originAllowed("https://space-k.vercel.app", "space-k.vercel.app", allowedOrigins)).toBe(true);
    expect(originAllowed(undefined, "space-k.vercel.app", allowedOrigins)).toBe(false);
  });

  it("answers a preflight for an allowed origin and omits the header otherwise", async () => {
    const allowed = await dispatch({ method: "OPTIONS", origin: "http://localhost:5173", rawBody: "" });
    expect(allowed.status).toBe(204);
    expect(allowed.body).toBeNull();
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173");

    const blocked = await dispatch({ method: "OPTIONS", origin: "https://evil.example", rawBody: "" });
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects a missing token before calling the handler", async () => {
    const verifyToken = vi.fn(async () => ({ uid: "user-1", email: "a@example.com" }));
    const createOrganization = vi.fn(handlerResult({ orgId: "abc" }));
    const response = await dispatch({ authorization: undefined, verifyToken, handlers: { createOrganization } });
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: { status: "UNAUTHENTICATED", message: "Sign in required." } });
    expect(verifyToken).not.toHaveBeenCalled();
    expect(createOrganization).not.toHaveBeenCalled();
  });

  it("passes the verified user and the data object to the handler", async () => {
    const createOrganization = vi.fn(handlerResult({ orgId: "org123" }));
    const response = await dispatch({ handlers: { createOrganization } });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ result: { orgId: "org123" } });
    expect(createOrganization).toHaveBeenCalledWith({
      auth: { uid: "user-1", token: { email: "Owner@Example.com" } },
      data: { name: "Org" },
    });
  });

  it("hides unknown actions and invalid JSON behind the public error shape", async () => {
    const missing = await dispatch({ url: "/api/callables/dropDatabase" });
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: { status: "NOT_FOUND", message: "That action does not exist." } });

    const invalid = await dispatch({ rawBody: "{not json" });
    expect(invalid.body).toEqual({ error: { status: "INVALID_ARGUMENT", message: "That input is not valid." } });
  });

  it("maps permission errors and strips unexpected failures", async () => {
    const denied = await dispatch({
      handlers: {
        createOrganization: async () => {
          throw new ApiError("permission-denied", "You do not belong to this organisation.");
        },
      },
    });
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({
      error: { status: "PERMISSION_DENIED", message: "You do not belong to this organisation." },
    });

    const leaked = await dispatch({
      handlers: {
        createOrganization: async () => {
          throw new Error("GEMINI_API_KEY=super-secret failed");
        },
      },
    });
    expect(leaked.status).toBe(500);
    expect(JSON.stringify(leaked.body)).not.toContain("super-secret");
    expect(leaked.body).toEqual({ error: { status: "INTERNAL", message: "The request failed." } });
  });
});
