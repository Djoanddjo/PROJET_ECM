"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { AcademicYear, Campus, ClassSubject, Enrollment, SchoolClass, Subject, Teacher } from "../types/academic";

const post = <T,>(path: string, body?: unknown) => api<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

function useCreate<T>(path: string, invalidate: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: unknown) => post<T>(path, body), onSuccess: () => qc.invalidateQueries({ queryKey: [invalidate] }) });
}

export const useYears = () => useQuery({ queryKey: ["years"], queryFn: () => api<AcademicYear[]>("/academic-years") });
export const useCampuses = () => useQuery({ queryKey: ["campuses"], queryFn: () => api<Campus[]>("/campuses") });
export const useSubjects = () => useQuery({ queryKey: ["subjects"], queryFn: () => api<Subject[]>("/subjects") });
export const useClasses = (yearId?: string) =>
  useQuery({ queryKey: ["classes", yearId], queryFn: () => api<SchoolClass[]>(`/classes${yearId ? `?academic_year_id=${yearId}` : ""}`) });
export const useClass = (id: string) => useQuery({ queryKey: ["class", id], queryFn: () => api<SchoolClass>(`/classes/${id}`) });
export const useEnrollments = (classId: string) =>
  useQuery({ queryKey: ["enrollments", classId], queryFn: () => api<Enrollment[]>(`/enrollments?class_id=${classId}`) });

export const useCreateYear = () => useCreate<AcademicYear>("/academic-years", "years");
export const useCreateCampus = () => useCreate<Campus>("/campuses", "campuses");
export const useCreateSubject = () => useCreate<Subject>("/subjects", "subjects");
export const useCreateClass = () => useCreate<SchoolClass>("/classes", "classes");

export function useSetCurrentYear() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => post<AcademicYear>(`/academic-years/${id}/set-current`), onSuccess: () => qc.invalidateQueries({ queryKey: ["years"] }) });
}

export function useEnroll(classId: string) {
  const qc = useQueryClient();
  const refresh = () => ["enrollments", "class", "classes", "students"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  return {
    enroll: useMutation({ mutationFn: (studentId: string) => post<Enrollment>("/enrollments", { student_id: studentId, class_id: classId }), onSuccess: refresh }),
    withdraw: useMutation({ mutationFn: (id: string) => post<Enrollment>(`/enrollments/${id}/withdraw`), onSuccess: refresh }),
  };
}

export const useTeachers = (includeInactive = false) =>
  useQuery({ queryKey: ["teachers", includeInactive], queryFn: () => api<Teacher[]>(`/teachers?include_inactive=${includeInactive}`) });
export const useCreateTeacher = () => useCreate<Teacher>("/teachers", "teachers");

export function useSetTeacherActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => api<Teacher>(`/teachers/${id}`, { method: "PATCH", body: JSON.stringify({ is_active: active }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teachers"] }),
  });
}

export const useAssignments = (classId: string) =>
  useQuery({ queryKey: ["assignments", classId], queryFn: () => api<ClassSubject[]>(`/class-subjects?class_id=${classId}`) });

export function useAssignmentMutations(classId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["assignments", classId] });
  return {
    add: useMutation({ mutationFn: (body: unknown) => post<ClassSubject>("/class-subjects", body), onSuccess: refresh }),
    setTeacher: useMutation({
      mutationFn: ({ id, teacherId }: { id: string; teacherId: string }) =>
        api<ClassSubject>(`/class-subjects/${id}`, { method: "PATCH", body: JSON.stringify(teacherId ? { teacher_id: teacherId } : { clear_teacher: true }) }),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => api<void>(`/class-subjects/${id}`, { method: "DELETE" }), onSuccess: refresh }),
  };
}
