export type StudentStatus = "admitted" | "active" | "transferred" | "graduated" | "archived";
export type Gender = "F" | "M";

export interface Student {
  id: string;
  student_number: string;
  first_name: string;
  last_name: string;
  birth_date: string; // AAAA-MM-JJ
  gender: Gender | null;
  status: StudentStatus;
  /** Calculé par l'API : le frontend ne duplique pas les règles du cycle de vie. */
  allowed_transitions: StudentStatus[];
}

export interface StudentListParams {
  page: number;
  q?: string;
  status?: StudentStatus | "";
}
