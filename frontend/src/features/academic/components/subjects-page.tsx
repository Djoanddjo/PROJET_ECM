"use client";
import { useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { useCan } from "@/hooks/use-permissions";
import { useCreateSubject, useSubjects } from "../hooks/use-academic";
import { DataState, Table, td } from "./data-state";

export function SubjectsPage() {
  const t = useTranslations("academic");
  const { data, error, isPending } = useSubjects();
  const create = useCreateSubject();
  const canManage = useCan("academic.subject.manage");
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("subjects.title")}</h1>
      <DataState isPending={isPending} error={error} />
      {data && <Table heads={[t("subjects.code"), t("subjects.name"), t("subjects.coefficient")]}>{data.map((s) => <tr key={s.id}><td className={`${td} font-mono text-sm`}>{s.code}</td><td className={td}>{s.name}</td><td className={td}>{s.coefficient}</td></tr>)}</Table>}
      {canManage && <SimpleForm requiredMessage={t("required")} submitLabel={t("subjects.add")} onSubmit={(v) => create.mutateAsync(v)} fields={[{ name: "code", label: t("subjects.code"), required: true }, { name: "name", label: t("subjects.name"), required: true }, { name: "coefficient", label: t("subjects.coefficient"), defaultValue: "1.00", required: true }]} />}
    </main>
  );
}
