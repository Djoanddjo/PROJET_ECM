"use client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiPaged } from "@/lib/api/client";

export interface UserSummary {
  id: string; email: string; first_name: string; last_name: string; status: "active" | "suspended" | "archived";
  must_change_password: boolean; last_login_at: string | null; roles: string[];
}
export interface RoleInfo { code: string; name: string; permission_count: number }
export interface CreatedUser { user: UserSummary; temporary_password: string | null }

export const useUsers = (p: { page: number; q: string }) => {
  const u = new URLSearchParams({ page: String(p.page), per_page: "20" });
  if (p.q) u.set("q", p.q);
  return useQuery({ queryKey: ["users", p], queryFn: () => apiPaged<UserSummary[]>(`/users?${u}`), placeholderData: keepPreviousData });
};
export const useRoles = () => useQuery({ queryKey: ["roles"], queryFn: () => api<RoleInfo[]>("/roles") });

export function useUserActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["users"] });
  const send = <T,>(path: string, method: string, body?: unknown) => api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  return {
    create: useMutation({ mutationFn: (b: unknown) => send<CreatedUser>("/users", "POST", b), onSuccess: refresh }),
    setStatus: useMutation({ mutationFn: ({ id, status }: { id: string; status: "active" | "suspended" }) => send<UserSummary>(`/users/${id}`, "PATCH", { status }), onSuccess: refresh }),
    setRoles: useMutation({ mutationFn: ({ id, roles }: { id: string; roles: string[] }) => send<UserSummary>(`/users/${id}/roles`, "PUT", { roles }), onSuccess: refresh }),
    reset: useMutation({ mutationFn: (id: string) => send<{ temporary_password: string }>(`/users/${id}/reset-password`, "POST"), onSuccess: refresh }),
  };
}
