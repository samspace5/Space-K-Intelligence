import type { IncomingMessage, ServerResponse } from "node:http";
import { adminAuth } from "./admin";
import { ApiError } from "./errors";
import { handlers } from "./handlers";
import { dispatchCallable, rawBodyFromParts, type HeaderMap } from "./http";

const MAX_BODY_BYTES = 1_000_000;

function header(req: IncomingMessage, name: string) {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function readRawBody(req: IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const fail = (error: ApiError) => {
      if (settled) return;
      settled = true;
      reject(error);
      req.destroy();
    };
    req.on("data", (chunk: Buffer | string) => {
      const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      size += buffer.length;
      if (size > MAX_BODY_BYTES) {
        fail(new ApiError("invalid-argument", "That input is not valid."));
        return;
      }
      chunks.push(buffer);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", () => fail(new ApiError("invalid-argument", "That input is not valid.")));
  });
}

export function configuredOrigins(env: Record<string, string | undefined> = process.env) {
  const fromEnv = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : ["http://127.0.0.1:5173", "http://localhost:5173"];
}

async function verifyToken(token: string) {
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return { uid: decoded.uid, email: decoded.email };
  } catch (error) {
    console.error("token verification failed", error instanceof Error ? error.name : "error");
    throw new ApiError("unauthenticated", "Sign in required.");
  }
}

export function writeJson(res: ServerResponse, status: number, body: unknown | null, extra?: HeaderMap) {
  if (status === 204) {
    res.writeHead(status, extra);
    res.end();
    return;
  }
  const payload = JSON.stringify(body ?? {});
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(payload),
    ...extra,
  });
  res.end(payload);
}

export async function handleNodeRequest(req: IncomingMessage, res: ServerResponse, routeName?: string) {
  let rawBody = "";
  if (req.method !== "GET" && req.method !== "OPTIONS") {
    try {
      const streamed = await readRawBody(req);
      let parsed: unknown;
      if (!streamed.trim()) {
        try {
          parsed = (req as IncomingMessage & { body?: unknown }).body;
        } catch {
          throw new ApiError("invalid-argument", "That input is not valid.");
        }
      }
      rawBody = Buffer.isBuffer(parsed) ? parsed.toString("utf8") : rawBodyFromParts(streamed, parsed);
    } catch (error) {
      const apiError = error instanceof ApiError ? error : new ApiError("invalid-argument", "That input is not valid.");
      writeJson(res, 400, { error: { status: "INVALID_ARGUMENT", message: apiError.message } });
      return;
    }
  }
  const result = await dispatchCallable({
    method: req.method ?? "GET",
    url: req.url ?? "/",
    routeName,
    origin: header(req, "origin"),
    host: header(req, "host"),
    authorization: header(req, "authorization"),
    rawBody,
    handlers,
    verifyToken,
    allowedOrigins: configuredOrigins(),
  });
  writeJson(res, result.status, result.body, result.headers);
}
