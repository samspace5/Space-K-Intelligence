import { ApiError, apiErrorResponse } from "./errors";

export type HeaderMap = Record<string, string>;

export type CallableHandler = (context: {
  auth?: { uid: string; token: { email?: string } };
  data: unknown;
}) => Promise<unknown>;

export type DispatchInput = {
  method: string;
  url: string;
  routeName?: string;
  origin?: string;
  host?: string;
  authorization?: string;
  rawBody: string;
  handlers: Record<string, CallableHandler>;
  verifyToken: (token: string) => Promise<{ uid: string; email?: string }>;
  allowedOrigins: string[];
};

export type DispatchResult = {
  status: number;
  headers: HeaderMap;
  body: unknown | null;
};

const NAME = /^[A-Za-z0-9]+$/;

export function callableName(url: string, routeName?: string) {
  if (routeName && NAME.test(routeName)) return routeName;
  const path = url.split("?")[0] ?? "";
  const match = path.match(/\/api\/callables\/([A-Za-z0-9]+)\/?$/);
  return match?.[1] ?? "";
}

export function originAllowed(origin: string | undefined, host: string | undefined, allowedOrigins: string[]) {
  if (!origin) return false;
  if (allowedOrigins.includes(origin)) return true;
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function corsHeaders(origin: string | undefined, host: string | undefined, allowedOrigins: string[]): HeaderMap {
  const headers: HeaderMap = {
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "authorization, content-type",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
  if (origin && originAllowed(origin, host, allowedOrigins)) headers["access-control-allow-origin"] = origin;
  return headers;
}

function jsonResult(status: number, body: unknown | null, headers: HeaderMap): DispatchResult {
  return { status, headers, body };
}

export function rawBodyFromParts(streamed: string, parsed: unknown) {
  if (streamed.trim()) return streamed;
  if (typeof parsed === "string") return parsed;
  if (parsed && typeof parsed === "object") return JSON.stringify(parsed);
  return streamed;
}

function parseData(rawBody: string): unknown {
  if (!rawBody.trim()) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new ApiError("invalid-argument", "That input is not valid.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ApiError("invalid-argument", "That input is not valid.");
  }
  if (!("data" in parsed)) return undefined;
  return parsed.data;
}

export async function dispatchCallable(input: DispatchInput): Promise<DispatchResult> {
  const headers = corsHeaders(input.origin, input.host, input.allowedOrigins);
  const method = input.method.toUpperCase();
  if (method === "OPTIONS") return jsonResult(204, null, headers);
  if (method !== "POST") {
    return jsonResult(405, { error: { status: "INVALID_ARGUMENT", message: "Use POST." } }, headers);
  }
  try {
    const match = input.authorization?.match(/^Bearer\s+(\S+)$/i);
    if (!match?.[1]) throw new ApiError("unauthenticated", "Sign in required.");
    const user = await input.verifyToken(match[1]);
    const name = callableName(input.url, input.routeName);
    const handler = name ? input.handlers[name] : undefined;
    if (!handler) throw new ApiError("not-found", "That action does not exist.");
    const data = parseData(input.rawBody);
    const result = await handler({ auth: { uid: user.uid, token: { email: user.email } }, data });
    return jsonResult(200, { result }, headers);
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("callable failed", error instanceof Error ? error.name : "error");
    const apiError = error instanceof ApiError ? error : new ApiError("internal", "The request failed.");
    const mapped = apiErrorResponse(apiError);
    return jsonResult(mapped.http, { error: { status: mapped.status, message: mapped.message } }, headers);
  }
}
