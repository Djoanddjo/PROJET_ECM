"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { studentService } from "../services/student-service";

export function useCreateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: studentService.create,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["students"] }),
  });
}
