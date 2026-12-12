"use client";
import { useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { useCan } from "@/hooks/use-permissions";
import { useCampuses, useCreateCampus } from "../hooks/use-academic";
import { DataState, Table, td } from "./data-state";

export function CampusesPage() {
  const t = useTranslations("academic");
  const { data, error, isPending } = useCampuses();
  const create = useCreateCampus();
  const canManage = useCan("academic.campus.manage");
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("campuses.title")}</h1>
      <DataState isPending={isPending} error={error} />
      {data && <Table heads={[t("campuses.name"), t("campuses.address")]}>{data.map((c) => <tr key={c.id}><td className={`${td} font-medium`}>{c.name}</td><td className={td}>{c.address ?? "—"}</td></tr>)}</Table>}
      {canManage && <SimpleForm requiredMessage={t("required")} submitLabel={t("campuses.add")} onSubmit={(v) => create.mutateAsync(v)} fields={[{ name: "name", label: t("campuses.name"), required: true }, { name: "address", label: t("campuses.address") }]} />}
    </main>
  );
}
