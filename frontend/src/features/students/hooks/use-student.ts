"use client";
import { useQuery } from "@tanstack/react-query";
import { studentService } from "../services/student-service";

export function useStudent(id: string) {
  return useQuery({ queryKey: ["student", id], queryFn: () => studentService.get(id) });
}
