export interface AcademicYear { id: string; label: string; starts_on: string; ends_on: string; is_current: boolean }
export interface Campus { id: string; name: string; address: string | null; is_active: boolean }
export interface SchoolClass { id: string; academic_year_id: string; campus_id: string; name: string; level: string; capacity: number; enrolled_count: number }
/** Le coefficient est une chaîne décimale exacte ("2.50"), jamais un flottant. */
export interface Subject { id: string; code: string; name: string; coefficient: string }
export interface Enrollment {
  id: string; student_id: string; student_number: string; student_name: string;
  class_id: string; class_name: string; academic_year_id: string;
  status: "active" | "withdrawn" | "transferred"; enrolled_on: string; ended_on: string | null;
}
export interface Teacher { id: string; user_id: string | null; first_name: string; last_name: string; email: string | null; phone: string | null; is_active: boolean }
export interface ClassSubject {
  id: string; class_id: string; class_name: string; subject_id: string; subject_code: string; subject_name: string;
  coefficient: string; teacher_id: string | null; teacher_name: string | null; weekly_hours: number;
}
