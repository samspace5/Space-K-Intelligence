export const API_ERROR_CODES = [
  "unauthenticated",
  "permission-denied",
  "invalid-argument",
  "not-found",
  "already-exists",
  "resource-exhausted",
  "failed-precondition",
  "internal",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

const STATUS: Record<ApiErrorCode, { http: number; status: string }> = {
  unauthenticated: { http: 401, status: "UNAUTHENTICATED" },
  "permission-denied": { http: 403, status: "PERMISSION_DENIED" },
  "invalid-argument": { http: 400, status: "INVALID_ARGUMENT" },
  "not-found": { http: 404, status: "NOT_FOUND" },
  "already-exists": { http: 409, status: "ALREADY_EXISTS" },
  "resource-exhausted": { http: 429, status: "RESOURCE_EXHAUSTED" },
  "failed-precondition": { http: 400, status: "FAILED_PRECONDITION" },
  internal: { http: 500, status: "INTERNAL" },
};

export class ApiError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

export function apiErrorResponse(error: ApiError) {
  const mapped = STATUS[error.code];
  return { http: mapped.http, status: mapped.status, message: error.message };
}
