"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useDebounce } from "@/hooks/use-debounce";
import { useCan } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api/client";
import { useStudents } from "@/features/students/hooks/use-students";
import { useClass, useEnroll, useEnrollments } from "../hooks/use-academic";
import { ClassSubjectsPanel } from "./class-subjects-panel";
import { DataState, Table, td } from "./data-state";

export function ClassRoster() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("academic");
  const locale = useLocale();
  const cls = useClass(id);
  const roster = useEnrollments(id);
  const { enroll, withdraw } = useEnroll(id);
  const canEnroll = useCan("students.enrollment.create");
  const [q, setQ] = useState("");
  const dq = useDebounce(q);
  const search = useStudents({ page: 1, q: dq });
  const enrolledIds = new Set(roster.data?.map((e) => e.student_id));
  const full = !!cls.data && cls.data.enrolled_count >= cls.data.capacity;
  const failure = [enroll.error, withdraw.error].find(Boolean);

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <Link href={`/${locale}/dashboard/classes`} className="text-vert hover:underline">← {t("classes.back")}</Link>
      <DataState isPending={cls.isPending} error={cls.error} />
      {cls.data && (
        <header>
          <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-3xl font-semibold">{cls.data.name}</h1><Link href={`/${locale}/dashboard/classes/${id}/averages`} className="rounded-md border border-ardoise/30 px-3 py-1.5 text-sm font-medium">{t("roster.averages")}</Link></div>
          <p className="text-gris">{cls.data.level} · {cls.data.enrolled_count} / {cls.data.capacity}</p>
        </header>
      )}
      {failure && <p role="alert" className="text-red-700">{failure instanceof ApiError ? failure.message : "Erreur"}</p>}
      <DataState isPending={roster.isPending} error={roster.error} />
      {roster.data && (roster.data.length === 0 ? <p className="py-4 text-gris">{t("roster.empty")}</p> : (
        <Table heads={[t("roster.number"), t("roster.student"), ""]}>
          {roster.data.map((e) => (
            <tr key={e.id}>
              <td className={`${td} font-mono text-sm`}>{e.student_number}</td>
              <td className={td}>{e.student_name}</td>
              <td className={td}>{canEnroll && <button disabled={withdraw.isPending} onClick={() => withdraw.mutate(e.id)} className="rounded-md border border-ardoise/30 px-3 py-1 text-sm">{t("roster.withdraw")}</button>}</td>
            </tr>
          ))}
        </Table>
      ))}
      {canEnroll && (
        <section aria-labelledby="enr" className="space-y-3 border-t border-ardoise/15 pt-5">
          <h2 id="enr" className="font-display text-xl font-semibold">{t("roster.enroll")}</h2>
          {full ? <p className="text-gris">{t("classes.full")}</p> : (
            <>
              <input type="search" aria-label={t("roster.search")} placeholder={t("roster.search")} value={q} onChange={(e) => setQ(e.target.value)} className="w-full rounded-md border border-ardoise/30 bg-white px-3 py-2" />
              <ul className="divide-y divide-ardoise/10 rounded-lg border border-ardoise/15 bg-white">
                {search.data?.data.filter((s) => !enrolledIds.has(s.id)).map((s) => (
                  <li key={s.id} className="flex items-center justify-between px-4 py-2">
                    <span><span className="mr-3 font-mono text-sm text-gris">{s.student_number}</span>{s.last_name.toUpperCase()} {s.first_name}</span>
                    <button disabled={enroll.isPending} onClick={() => enroll.mutate(s.id)} className="rounded-md bg-vert px-3 py-1 text-sm font-semibold text-white">{t("roster.enrollAction")}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      <ClassSubjectsPanel classId={id} />
    </main>
  );
}
