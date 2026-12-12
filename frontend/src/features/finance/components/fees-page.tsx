"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { useYears } from "@/features/academic/hooks/use-academic";
import { useCan } from "@/hooks/use-permissions";
import { useMoney } from "@/hooks/use-money";
import { useCreateFee, useFees } from "../hooks/use-finance";

export function FeesPage() {
  const t = useTranslations("finance");
  const money = useMoney();
  const years = useYears();
  const [picked, setPicked] = useState("");
  const yearId = picked || years.data?.find((y) => y.is_current)?.id || "";
  const fees = useFees(yearId || undefined);
  const create = useCreateFee();
  const canManage = useCan("finance.fee.manage");
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">{t("fees.title")}</h1>
        <select aria-label={t("year")} value={yearId} onChange={(e) => setPicked(e.target.value)} className="rounded-md border border-ardoise/30 bg-white px-3 py-2">
          {years.data?.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
        </select>
      </div>
      <DataState isPending={fees.isPending} error={fees.error} />
      {fees.data && (fees.data.length === 0 ? <p className="py-6 text-center text-gris">{t("fees.empty")}</p> : (
        <Table heads={[t("fees.name"), t("fees.level"), t("amount")]}>
          {fees.data.map((f) => <tr key={f.id}><td className={`${td} font-medium`}>{f.name}</td><td className={td}>{f.level ?? t("fees.allLevels")}</td><td className={td}>{money(f.amount)}</td></tr>)}
        </Table>
      ))}
      {canManage && yearId && (
        <SimpleForm requiredMessage={t("required")} submitLabel={t("fees.add")} onSubmit={(v) => create.mutateAsync({ ...v, academic_year_id: yearId, level: v.level || null })}
          fields={[{ name: "name", label: t("fees.name"), required: true }, { name: "level", label: `${t("fees.level")} (${t("fees.optional")})` }, { name: "amount", label: t("amount"), required: true }]} />
      )}
    </main>
  );
}
