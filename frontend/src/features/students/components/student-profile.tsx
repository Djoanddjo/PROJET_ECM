"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useMe } from "@/features/authentication/hooks/use-me";
import { ApiError } from "@/lib/api/client";
import { useChangeStudentStatus } from "../hooks/use-change-student-status";
import { useStudent } from "../hooks/use-student";
import { StudentGuardians } from "@/features/portal/components/student-guardians";
import { StudentStatusBadge } from "./student-status-badge";

export function StudentProfile() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("students");
  const tc = useTranslations("common");
  const f = useFormatter();
  const locale = useLocale();
  const { data: me } = useMe();
  const { data: s, error, isPending } = useStudent(id);
  const change = useChangeStudentStatus(id);

  if (isPending) return <p className="p-8 text-gris">{tc("loading")}</p>;
  if (error || !s) return <p role="alert" className="p-8 text-red-700">{error instanceof ApiError ? error.message : tc("error")}</p>;
  const canUpdate = me?.permissions.includes("students.student.update");

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-8">
      <Link href={`/${locale}/dashboard/students`} className="text-vert underline-offset-2 hover:underline">← {t("back")}</Link>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-gris">{s.student_number}</p>
          <h1 className="font-display text-3xl font-semibold">{s.last_name.toUpperCase()} {s.first_name}</h1>
        </div>
        <StudentStatusBadge status={s.status} />
      </header>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
        <dt className="text-gris">{t("birthDate")}</dt>
        <dd>{f.dateTime(new Date(s.birth_date), { dateStyle: "long", timeZone: "UTC" })}</dd>
        <dt className="text-gris">{t("gender")}</dt>
        <dd>{s.gender === "F" ? t("genderF") : s.gender === "M" ? t("genderM") : t("genderNone")}</dd>
      </dl>
      {canUpdate && s.allowed_transitions.length > 0 && (
        <section aria-labelledby="chg" className="space-y-3 border-t border-ardoise/15 pt-5">
          <h2 id="chg" className="font-display text-xl font-semibold">{t("changeStatus")}</h2>
          <div className="flex flex-wrap gap-3">
            {s.allowed_transitions.map((next) => (
              <button key={next} disabled={change.isPending} onClick={() => change.mutate(next)} className="rounded-md border border-ardoise/30 px-3 py-1.5 disabled:opacity-50">{t(`actions.${next}`)}</button>
            ))}
          </div>
          {change.error && <p role="alert" className="text-red-700">{change.error instanceof ApiError ? change.error.message : tc("error")}</p>}
        </section>
      )}
      <StudentGuardians studentId={s.id} />
    </main>
  );
}
