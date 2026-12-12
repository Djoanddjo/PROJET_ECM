"use client";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { useYears } from "@/features/academic/hooks/use-academic";
import { useCan } from "@/hooks/use-permissions";
import { useCreateTerm, useTerms } from "../hooks/use-assessments";

export function TermsPage() {
  const t = useTranslations("assessments");
  const f = useFormatter();
  const years = useYears();
  const [picked, setPicked] = useState("");
  const yearId = picked || years.data?.find((y) => y.is_current)?.id || "";
  const terms = useTerms(yearId || undefined);
  const create = useCreateTerm();
  const canManage = useCan("academic.term.manage");
  const date = (d: string) => f.dateTime(new Date(d), { dateStyle: "medium", timeZone: "UTC" });
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">{t("terms.title")}</h1>
        <select aria-label={t("year")} value={yearId} onChange={(e) => setPicked(e.target.value)} className="rounded-md border border-ardoise/30 bg-white px-3 py-2">
          {years.data?.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
        </select>
      </div>
      <DataState isPending={terms.isPending} error={terms.error} />
      {terms.data && <Table heads={[t("terms.name"), t("terms.start"), t("terms.end")]}>{terms.data.map((x) => <tr key={x.id}><td className={`${td} font-medium`}>{x.name}</td><td className={td}>{date(x.starts_on)}</td><td className={td}>{date(x.ends_on)}</td></tr>)}</Table>}
      {canManage && yearId && (
        <SimpleForm requiredMessage={t("required")} submitLabel={t("terms.add")} onSubmit={(v) => create.mutateAsync({ ...v, academic_year_id: yearId })}
          fields={[{ name: "name", label: t("terms.name"), required: true }, { name: "starts_on", label: t("terms.start"), type: "date", required: true }, { name: "ends_on", label: t("terms.end"), type: "date", required: true }]} />
      )}
    </main>
  );
}
