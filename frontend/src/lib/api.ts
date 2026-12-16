// Use the relative API path by default; separate frontend hosts can set VITE_API_BASE_URL.
export const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");
const DEVICE_TOKEN_KEY = "tp_device_token";

// Mobile browsers may block cookies between the separately hosted frontend and API.
export function setDeviceSessionToken(token: string): void {
  if (typeof window !== "undefined") window.localStorage.setItem(DEVICE_TOKEN_KEY, token);
}

function deviceSessionHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = window.localStorage.getItem(DEVICE_TOKEN_KEY);
  return token ? { "X-Device-Token": token } : {};
}

// Fields are declared, not constructor parameter properties: tsconfig sets
// erasableSyntaxOnly, which rejects `constructor(readonly status: number)`.
export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type JsonBody = unknown;

// Include cookies for device-license sessions when the API is hosted on another origin. Token
// sign-in (Clerk) registers getToken via configureAuthSession (lib/session) or setAuthTokenGetter.
export type TokenGetter = () => Promise<string | null | undefined>;
let getAuthToken: TokenGetter | null = null;
export function setAuthTokenGetter(getter: TokenGetter | null): void {
  getAuthToken = getter;
}

async function request<T>(method: string, path: string, body?: JsonBody): Promise<T> {
  const headers: Record<string, string> = {};
  Object.assign(headers, deviceSessionHeaders());
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = await getAuthToken?.();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: "include",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // FastAPI reports request-validation failures as 422 with a {detail: [...]} body.
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Multipart upload that returns the raw Response (binary downloads such as the MP4 export). */
export async function apiUpload(path: string, form: FormData): Promise<Response> {
  const headers: Record<string, string> = {};
  Object.assign(headers, deviceSessionHeaders());
  const token = await getAuthToken?.();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    credentials: "include",
    headers,
    body: form,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }
  return res;
}

/** Human-readable message from an ApiError body ({detail: string | {message} | [...]}) */
export function errorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (err instanceof ApiError) {
    const body = err.body as { detail?: unknown } | null;
    const d = body?.detail;
    if (typeof d === "string") return d;
    if (d && typeof d === "object" && "message" in d) return String((d as { message: unknown }).message);
    if (Array.isArray(d)) return "Please check the values you entered.";
  }
  return fallback;
}

export function errorCode(err: unknown): string | null {
  if (err instanceof ApiError) {
    const d = (err.body as { detail?: unknown } | null)?.detail;
    if (d && typeof d === "object" && "code" in d) return String((d as { code: unknown }).code);
  }
  return null;
}

// The response type is yours to declare: nothing infers across the Python boundary, so a
// TS interface here mirrors the endpoint's Pydantic model by hand — keep the two in sync.
export const apiGet = <T>(path: string) => request<T>("GET", path);
export const apiPost = <T>(path: string, body?: JsonBody) => request<T>("POST", path, body ?? null);
export const apiPut = <T>(path: string, body?: JsonBody) => request<T>("PUT", path, body ?? null);
export const apiPatch = <T>(path: string, body?: JsonBody) =>
  request<T>("PATCH", path, body ?? null);
export const apiDelete = <T>(path: string) => request<T>("DELETE", path);
