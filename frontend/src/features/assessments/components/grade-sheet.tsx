"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { useCan } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api/client";
import { useAssessment, useGradeActions, useGrades } from "../hooks/use-assessments";

type Entry = { score: string; absent: boolean; comment: string };

export function GradeSheet() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("assessments");
  const locale = useLocale();
  const assessment = useAssessment(id);
  const grades = useGrades(id);
  const { save, publish, unpublish } = useGradeActions(id);
  const canWrite = useCan("assessments.grade.create");
  const canPublish = useCan("assessments.assessment.publish");
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (grades.data) setEntries(Object.fromEntries(grades.data.map((g) => [g.enrollment_id, { score: g.score ?? "", absent: g.absent, comment: g.comment ?? "" }])));
  }, [grades.data]);

  const published = assessment.data?.status === "published";
  const locked = published || !canWrite;
  const failure = [save.error, publish.error, unpublish.error].find(Boolean);
  const set = (eid: string, patch: Partial<Entry>) => { setSaved(false); setEntries((e) => ({ ...e, [eid]: { ...e[eid]!, ...patch } })); };

  async function onSave() {
    const rows = Object.entries(entries).map(([enrollment_id, e]) => ({
      enrollment_id, absent: e.absent, score: e.absent || !e.score.trim() ? null : e.score.trim().replace(",", "."), comment: e.comment || null,
    }));
    await save.mutateAsync(rows);
    setSaved(true);
  }

  const input = "w-24 rounded-md border border-ardoise/30 bg-white px-2 py-1 disabled:bg-craie";
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <Link href={`/${locale}/dashboard/assessments`} className="text-vert hover:underline">← {t("back")}</Link>
      <DataState isPending={assessment.isPending} error={assessment.error} />
      {assessment.data && (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-semibold">{assessment.data.title}</h1>
            <p className="text-gris">{assessment.data.subject_code} · {assessment.data.class_name} · {assessment.data.term_name} · /{assessment.data.max_score} · {t("weight")} {assessment.data.weight}</p>
          </div>
          <span className="rounded-full bg-ardoise/10 px-3 py-1 font-medium">{t(`state.${assessment.data.status}`)}</span>
        </header>
      )}
      {failure && <p role="alert" className="text-red-700">{failure instanceof ApiError ? (failure.body.details[0]?.message ?? failure.message) : "Erreur"}</p>}
      <DataState isPending={grades.isPending} error={grades.error} />
      {grades.data && (
        <Table heads={[t("number"), t("student"), t("score"), t("absent"), t("comment")]}>
          {grades.data.map((g) => {
            const e = entries[g.enrollment_id];
            if (!e) return null;
            return (
              <tr key={g.enrollment_id}>
                <td className={`${td} font-mono text-sm`}>{g.student_number}</td>
                <td className={td}>{g.student_name}</td>
                <td className={td}><input aria-label={`${t("score")} ${g.student_name}`} inputMode="decimal" className={input} disabled={locked || e.absent} value={e.score} onChange={(ev) => set(g.enrollment_id, { score: ev.target.value })} /></td>
                <td className={td}><input type="checkbox" aria-label={`${t("absent")} ${g.student_name}`} disabled={locked} checked={e.absent} onChange={(ev) => set(g.enrollment_id, { absent: ev.target.checked, score: ev.target.checked ? "" : e.score })} /></td>
                <td className={td}><input aria-label={`${t("comment")} ${g.student_name}`} className={`${input} w-56`} disabled={locked} value={e.comment} onChange={(ev) => set(g.enrollment_id, { comment: ev.target.value })} /></td>
              </tr>
            );
          })}
        </Table>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {!locked && <button onClick={onSave} disabled={save.isPending} className="rounded-md bg-vert px-4 py-2 font-semibold text-white disabled:opacity-60">{t("save")}</button>}
        {canPublish && !published && <button onClick={() => publish.mutate()} disabled={publish.isPending} className="rounded-md border border-ardoise px-4 py-2 font-semibold">{t("publish")}</button>}
        {canPublish && published && <button onClick={() => unpublish.mutate()} disabled={unpublish.isPending} className="rounded-md border border-ardoise px-4 py-2 font-semibold">{t("unpublish")}</button>}
        {saved && <span role="status" className="text-vert">{t("saved")}</span>}
      </div>
    </main>
  );
}
