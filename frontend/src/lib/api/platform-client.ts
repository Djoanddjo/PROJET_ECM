import { ApiError } from "./client";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

/** Client de la console plateforme : /api/platform/v1, session distincte, aucun en-tête tenant. */
export async function platformApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}/api/platform/v1${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...init.headers } });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, json?.error ?? { code: "UNKNOWN", message: res.statusText, details: [], request_id: null });
  return json?.data as T;
}
