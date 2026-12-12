"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { studentService } from "../services/student-service";
import type { StudentStatus } from "../types/student";

export function useChangeStudentStatus(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (status: StudentStatus) => studentService.changeStatus(id, status),
    onSuccess: (student) => {
      qc.setQueryData(["student", id], student);
      qc.invalidateQueries({ queryKey: ["students"] });
    },
  });
}
