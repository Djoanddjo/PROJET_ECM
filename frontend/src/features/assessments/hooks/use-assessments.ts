"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Assessment, GradeRow, StudentAverages, Term } from "../types/assessments";

const send = <T,>(path: string, method: string, body?: unknown) => api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const useTerms = (yearId?: string) => useQuery({ queryKey: ["terms", yearId], queryFn: () => api<Term[]>(`/terms${yearId ? `?academic_year_id=${yearId}` : ""}`) });
export const useAssessments = (classId?: string, termId?: string) => {
  const q = new URLSearchParams();
  if (classId) q.set("class_id", classId);
  if (termId) q.set("term_id", termId);
  return useQuery({ queryKey: ["assessments", classId, termId], queryFn: () => api<Assessment[]>(`/assessments?${q}`) });
};
export const useAssessment = (id: string) => useQuery({ queryKey: ["assessment", id], queryFn: () => api<Assessment>(`/assessments/${id}`) });
export const useGrades = (id: string) => useQuery({ queryKey: ["grades", id], queryFn: () => api<GradeRow[]>(`/assessments/${id}/grades`) });
export const useAverages = (classId: string, termId: string) =>
  useQuery({ queryKey: ["averages", classId, termId], queryFn: () => api<StudentAverages[]>(`/classes/${classId}/averages?term_id=${termId}`), enabled: !!termId });

export function useCreateTerm() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: unknown) => send<Term>("/terms", "POST", b), onSuccess: () => qc.invalidateQueries({ queryKey: ["terms"] }) });
}
export function useCreateAssessment() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: unknown) => send<Assessment>("/assessments", "POST", b), onSuccess: () => qc.invalidateQueries({ queryKey: ["assessments"] }) });
}
export function useGradeActions(id: string) {
  const qc = useQueryClient();
  const refresh = () => ["assessment", "assessments", "grades", "averages"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  return {
    save: useMutation({ mutationFn: (grades: unknown[]) => send<GradeRow[]>(`/assessments/${id}/grades`, "PUT", { grades }), onSuccess: refresh }),
    publish: useMutation({ mutationFn: () => send<Assessment>(`/assessments/${id}/publish`, "POST"), onSuccess: refresh }),
    unpublish: useMutation({ mutationFn: () => send<Assessment>(`/assessments/${id}/unpublish`, "POST"), onSuccess: refresh }),
  };
}
