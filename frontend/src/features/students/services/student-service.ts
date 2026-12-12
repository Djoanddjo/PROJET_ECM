import { api, apiPaged } from "@/lib/api/client";
import type { Student, StudentListParams, StudentStatus } from "../types/student";
import type { StudentInput } from "../schemas/student-schema";

function qs(p: StudentListParams) {
  const u = new URLSearchParams({ page: String(p.page), per_page: "20" });
  if (p.q) u.set("q", p.q);
  if (p.status) u.set("status", p.status);
  return u.toString();
}

export const studentService = {
  list: (p: StudentListParams) => apiPaged<Student[]>(`/students?${qs(p)}`),
  get: (id: string) => api<Student>(`/students/${id}`),
  create: (v: StudentInput) => api<Student>("/students", { method: "POST", body: JSON.stringify({ ...v, gender: v.gender || null }) }),
  changeStatus: (id: string, status: StudentStatus) => api<Student>(`/students/${id}/status`, { method: "POST", body: JSON.stringify({ status }) }),
};
