"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { platformApi } from "@/lib/api/platform-client";

export interface PlatformMe { id: string; email: string; full_name: string; permissions: string[] }
export interface TenantSummary {
  id: string; slug: string; name: string; status: "pending" | "provisioning" | "active" | "suspended" | "archived"; created_at: string;
  job_status: "queued" | "running" | "succeeded" | "failed" | null; job_step: string | null; job_attempts: number | null; last_error: string | null;
}

export const usePlatformMe = () => useQuery({ queryKey: ["platform-me"], queryFn: () => platformApi<PlatformMe>("/auth/me"), retry: false });

/** Rafraîchit toutes les 4 s tant qu'un établissement est en cours de provisionnement. */
export const useTenants = () =>
  useQuery({
    queryKey: ["platform-tenants"],
    queryFn: () => platformApi<TenantSummary[]>("/tenants"),
    refetchInterval: (q) => (q.state.data?.some((t) => t.status === "provisioning" && t.job_status !== "failed") ? 4000 : false),
  });

export function useTenantActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["platform-tenants"] });
  const post = (path: string, body?: unknown) => platformApi<TenantSummary>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
  return {
    create: useMutation({ mutationFn: (b: unknown) => post("/tenants", b), onSuccess: refresh }),
    retry: useMutation({ mutationFn: (id: string) => post(`/tenants/${id}/retry`), onSuccess: refresh }),
    suspend: useMutation({ mutationFn: (id: string) => post(`/tenants/${id}/suspend`), onSuccess: refresh }),
    reactivate: useMutation({ mutationFn: (id: string) => post(`/tenants/${id}/reactivate`), onSuccess: refresh }),
  };
}
