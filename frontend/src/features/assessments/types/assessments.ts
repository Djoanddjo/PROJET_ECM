export interface Term { id: string; academic_year_id: string; name: string; starts_on: string; ends_on: string; position: number }
export interface Assessment {
  id: string; class_subject_id: string; class_id: string; class_name: string; subject_code: string; subject_name: string;
  term_id: string; term_name: string; title: string; kind: string; max_score: string; weight: string; held_on: string;
  status: "draft" | "published"; enrolled_count: number; graded_count: number;
}
export interface GradeRow { enrollment_id: string; student_id: string; student_number: string; student_name: string; score: string | null; absent: boolean; comment: string | null }
export interface SubjectAverage { subject_code: string; subject_name: string; coefficient: string; average: string | null }
export interface StudentAverages { enrollment_id: string; student_number: string; student_name: string; subjects: SubjectAverage[]; overall: string | null; rank: number | null }
