const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export interface ApiErrorBody {
  code: string;
  message: string;
  details: { field?: string; message: string }[];
  request_id: string | null;
}

export class ApiError extends Error {
  constructor(public status: number, public body: ApiErrorBody) {
    super(body.message);
  }
}

/** Client unique vers l'API Rust. Le tenant est résolu côté serveur ; l'en-tête x-tenant-slug n'est accepté qu'en développement. */
async function request(path: string, init: RequestInit = {}): Promise<unknown> {
  const dev = process.env.NODE_ENV === "development";
  const res = await fetch(`${BASE}/api/v1${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(dev && process.env.NEXT_PUBLIC_TENANT_SLUG ? { "x-tenant-slug": process.env.NEXT_PUBLIC_TENANT_SLUG } : {}),
      ...init.headers,
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, json?.error ?? { code: "UNKNOWN", message: res.statusText, details: [], request_id: null });
  return json;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const json = (await request(path, init)) as { data: T } | null;
  return json?.data as T; // 204 : pas de corps
}

export interface PageMeta { page: number; per_page: number; total: number; total_pages: number }

export async function apiPaged<T>(path: string): Promise<{ data: T; meta: PageMeta }> {
  return (await request(path)) as { data: T; meta: PageMeta };
}

/** Télécharge un fichier protégé (cookie de session) et déclenche l'enregistrement dans le navigateur. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const dev = process.env.NODE_ENV === "development";
  const res = await fetch(`${BASE}/api/v1${path}`, {
    credentials: "include",
    headers: dev && process.env.NEXT_PUBLIC_TENANT_SLUG ? { "x-tenant-slug": process.env.NEXT_PUBLIC_TENANT_SLUG } : {},
  });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new ApiError(res.status, json?.error ?? { code: "UNKNOWN", message: res.statusText, details: [], request_id: null });
  }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
