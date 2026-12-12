"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { useCan } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api/client";
import { useCreateTeacher, useSetTeacherActive, useTeachers } from "../hooks/use-academic";
import { DataState, Table, td } from "./data-state";

export function TeachersPage() {
  const t = useTranslations("academic");
  const [all, setAll] = useState(false);
  const { data, error, isPending } = useTeachers(all);
  const create = useCreateTeacher();
  const toggle = useSetTeacherActive();
  const canManage = useCan("academic.teacher.manage");

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">{t("teachers.title")}</h1>
        <label className="flex items-center gap-2"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />{t("teachers.showInactive")}</label>
      </div>
      <DataState isPending={isPending} error={error} />
      {toggle.error && <p role="alert" className="text-red-700">{toggle.error instanceof ApiError ? toggle.error.message : "Erreur"}</p>}
      {data && (data.length === 0 ? <p className="py-6 text-center text-gris">{t("teachers.empty")}</p> : (
        <Table heads={[t("teachers.name"), t("teachers.email"), t("teachers.phone"), t("teachers.status"), ""]}>
          {data.map((x) => (
            <tr key={x.id}>
              <td className={`${td} font-medium`}>{x.last_name.toUpperCase()} {x.first_name}</td>
              <td className={td}>{x.email ?? "—"}</td>
              <td className={td}>{x.phone ?? "—"}</td>
              <td className={td}>{x.is_active ? t("teachers.active") : t("teachers.inactive")}</td>
              <td className={td}>{canManage && <button onClick={() => toggle.mutate({ id: x.id, active: !x.is_active })} className="rounded-md border border-ardoise/30 px-3 py-1 text-sm">{x.is_active ? t("teachers.deactivate") : t("teachers.activate")}</button>}</td>
            </tr>
          ))}
        </Table>
      ))}
      {canManage && (
        <SimpleForm requiredMessage={t("required")} submitLabel={t("teachers.add")} onSubmit={(v) => create.mutateAsync(v)}
          fields={[{ name: "first_name", label: t("teachers.firstName"), required: true }, { name: "last_name", label: t("teachers.lastName"), required: true }, { name: "email", label: t("teachers.email"), }, { name: "phone", label: t("teachers.phone") }]} />
      )}
    </main>
  );
}
