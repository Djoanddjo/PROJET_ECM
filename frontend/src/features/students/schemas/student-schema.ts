import { z } from "zod";

/** Validation de confort ; le backend reste l'autorité (mêmes règles, codes 422 mappés sur les champs). */
export function makeStudentSchema(t: (key: string) => string) {
  return z.object({
    first_name: z.string().trim().min(1, t("required")).max(100),
    last_name: z.string().trim().min(1, t("required")).max(100),
    birth_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, t("invalidDate"))
      .refine((d) => d < new Date().toISOString().slice(0, 10), t("future")),
    gender: z.enum(["F", "M", ""]).optional(),
  });
}

export type StudentInput = z.infer<ReturnType<typeof makeStudentSchema>>;
