"use client";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { InvoiceDetail } from "@/features/finance/types/finance";
import type { Term } from "@/features/assessments/types/assessments";

export interface ChildSummary {
  student_id: string; student_number: string; first_name: string; last_name: string; relationship: string | null;
  is_self: boolean; can_view_finance: boolean; terms: Term[];
  enrollment: { enrollment_id: string; class_id: string; class_name: string; academic_year_id: string; academic_year_label: string } | null;
}
export interface AssessmentGrade { title: string; kind: string; held_on: string; max_score: string; weight: string; score: string | null; absent: boolean; comment: string | null }
export interface SubjectBlock { subject_code: string; subject_name: string; coefficient: string; average: string | null; assessments: AssessmentGrade[] }
export interface ChildGrades { term_id: string; class_name: string; subjects: SubjectBlock[]; overall: string | null; rank: number | null; class_size: number }

export const useChildren = () => useQuery({ queryKey: ["portal-children"], queryFn: () => api<ChildSummary[]>("/portal/children") });
export const useChildGrades = (studentId: string, termId: string) =>
  useQuery({ queryKey: ["portal-grades", studentId, termId], queryFn: () => api<ChildGrades>(`/portal/children/${studentId}/grades?term_id=${termId}`), enabled: !!termId });
export const useChildInvoices = (studentId: string, enabled: boolean) =>
  useQuery({ queryKey: ["portal-invoices", studentId], queryFn: () => api<InvoiceDetail[]>(`/portal/children/${studentId}/invoices`), enabled });
