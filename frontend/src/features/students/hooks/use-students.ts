"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { studentService } from "../services/student-service";
import type { StudentListParams } from "../types/student";

export function useStudents(params: StudentListParams) {
  return useQuery({ queryKey: ["students", params], queryFn: () => studentService.list(params), placeholderData: keepPreviousData });
}
