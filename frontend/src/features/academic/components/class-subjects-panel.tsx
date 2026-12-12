"use client";
import { useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { useCan } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api/client";
import { useAssignmentMutations, useAssignments, useSubjects, useTeachers } from "../hooks/use-academic";
import { DataState, Table, td } from "./data-state";

/** Matières enseignées dans une classe et leur enseignant. */
export function ClassSubjectsPanel({ classId }: { classId: string }) {
  const t = useTranslations("academic");
  const assignments = useAssignments(classId);
  const subjects = useSubjects();
  const teachers = useTeachers(false);
  const { add, setTeacher, remove } = useAssignmentMutations(classId);
  const canManage = useCan("academic.assignment.manage");
  const failure = [setTeacher.error, remove.error].find(Boolean);
  const taken = new Set(assignments.data?.map((a) => a.subject_id));
  const teacherOpts = teachers.data?.map((x) => ({ value: x.id, label: `${x.last_name.toUpperCase()} ${x.first_name}` })) ?? [];
  const select = "rounded-md border border-ardoise/30 bg-white px-2 py-1";

  return (
    <section aria-labelledby="subj" className="space-y-4 border-t border-ardoise/15 pt-5">
      <h2 id="subj" className="font-display text-xl font-semibold">{t("assignments.title")}</h2>
      <DataState isPending={assignments.isPending} error={assignments.error} />
      {failure && <p role="alert" className="text-red-700">{failure instanceof ApiError ? failure.message : "Erreur"}</p>}
      {assignments.data && (assignments.data.length === 0 ? <p className="text-gris">{t("assignments.empty")}</p> : (
        <Table heads={[t("subjects.code"), t("subjects.name"), t("subjects.coefficient"), t("assignments.hours"), t("assignments.teacher"), ""]}>
          {assignments.data.map((a) => (
            <tr key={a.id}>
              <td className={`${td} font-mono text-sm`}>{a.subject_code}</td>
              <td className={td}>{a.subject_name}</td>
              <td className={td}>{a.coefficient}</td>
              <td className={td}>{a.weekly_hours}</td>
              <td className={td}>
                {canManage ? (
                  <select aria-label={t("assignments.teacher")} className={select} value={a.teacher_id ?? ""} onChange={(e) => setTeacher.mutate({ id: a.id, teacherId: e.target.value })}>
                    <option value="">{t("assignments.none")}</option>
                    {a.teacher_id && !teacherOpts.some((o) => o.value === a.teacher_id) && <option value={a.teacher_id}>{a.teacher_name}</option>}
                    {teacherOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (a.teacher_name ?? t("assignments.none"))}
              </td>
              <td className={td}>{canManage && <button onClick={() => remove.mutate(a.id)} className="rounded-md border border-ardoise/30 px-3 py-1 text-sm">{t("assignments.remove")}</button>}</td>
            </tr>
          ))}
        </Table>
      ))}
      {canManage && (
        <SimpleForm requiredMessage={t("required")} submitLabel={t("assignments.add")}
          onSubmit={(v) => add.mutateAsync({ class_id: classId, subject_id: v.subject_id, teacher_id: v.teacher_id || null, weekly_hours: Number(v.weekly_hours) })}
          fields={[
            { name: "subject_id", label: t("subjects.name"), type: "select", required: true, options: subjects.data?.filter((s) => !taken.has(s.id)).map((s) => ({ value: s.id, label: `${s.code} — ${s.name}` })) ?? [] },
            { name: "teacher_id", label: t("assignments.teacher"), type: "select", options: teacherOpts },
            { name: "weekly_hours", label: t("assignments.hours"), type: "number", required: true, defaultValue: "2" },
          ]} />
      )}
    </section>
  );
}
