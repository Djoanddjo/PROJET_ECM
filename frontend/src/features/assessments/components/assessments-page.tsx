"use client";
import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { useAssignments, useClasses, useYears } from "@/features/academic/hooks/use-academic";
import { useCan } from "@/hooks/use-permissions";
import { useAssessments, useCreateAssessment, useTerms } from "../hooks/use-assessments";

const KINDS = ["quiz", "homework", "test", "exam"] as const;

export function AssessmentsPage() {
  const t = useTranslations("assessments");
  const locale = useLocale();
  const years = useYears();
  const yearId = years.data?.find((y) => y.is_current)?.id;
  const classes = useClasses(yearId);
  const terms = useTerms(yearId);
  const [classId, setClassId] = useState("");
  const [termId, setTermId] = useState("");
  const list = useAssessments(classId || undefined, termId || undefined);
  const assignments = useAssignments(classId);
  const create = useCreateAssessment();
  const canCreate = useCan("assessments.assessment.create");
  const select = "rounded-md border border-ardoise/30 bg-white px-3 py-2";

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("title")}</h1>
      <div className="flex flex-wrap gap-3">
        <select aria-label={t("class")} className={select} value={classId} onChange={(e) => setClassId(e.target.value)}>
          <option value="">{t("allClasses")}</option>
          {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label={t("term")} className={select} value={termId} onChange={(e) => setTermId(e.target.value)}>
          <option value="">{t("allTerms")}</option>
          {terms.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      <DataState isPending={list.isPending} error={list.error} />
      {list.data && (list.data.length === 0 ? <p className="py-6 text-center text-gris">{t("empty")}</p> : (
        <Table heads={[t("name"), t("subject"), t("class"), t("term"), t("max"), t("weight"), t("status")]}>
          {list.data.map((a) => (
            <tr key={a.id}>
              <td className={td}><Link className="font-medium text-vert hover:underline" href={`/${locale}/dashboard/assessments/${a.id}`}>{a.title}</Link></td>
              <td className={td}>{a.subject_code}</td><td className={td}>{a.class_name}</td><td className={td}>{a.term_name}</td>
              <td className={td}>{a.max_score}</td><td className={td}>{a.weight}</td>
              <td className={td}>{t(`state.${a.status}`)} · {a.graded_count}/{a.enrolled_count}</td>
            </tr>
          ))}
        </Table>
      ))}
      {canCreate && classId && (
        <SimpleForm requiredMessage={t("required")} submitLabel={t("add")} onSubmit={(v) => create.mutateAsync({ ...v })}
          fields={[
            { name: "class_subject_id", label: t("subject"), type: "select", required: true, options: assignments.data?.map((a) => ({ value: a.id, label: `${a.subject_code} — ${a.subject_name}` })) ?? [] },
            { name: "term_id", label: t("term"), type: "select", required: true, options: terms.data?.map((x) => ({ value: x.id, label: x.name })) ?? [] },
            { name: "title", label: t("name"), required: true },
            { name: "kind", label: t("kind"), type: "select", required: true, options: KINDS.map((k) => ({ value: k, label: t(`kinds.${k}`) })), defaultValue: "test" },
            { name: "max_score", label: t("max"), required: true, defaultValue: "20" },
            { name: "weight", label: t("weight"), required: true, defaultValue: "1" },
            { name: "held_on", label: t("heldOn"), type: "date", required: true },
          ]} />
      )}
    </main>
  );
}
