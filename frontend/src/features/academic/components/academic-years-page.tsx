"use client";
import { useFormatter, useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { useCan } from "@/hooks/use-permissions";
import { useCreateYear, useSetCurrentYear, useYears } from "../hooks/use-academic";
import { DataState, Table, td } from "./data-state";

export function AcademicYearsPage() {
  const t = useTranslations("academic");
  const f = useFormatter();
  const { data, error, isPending } = useYears();
  const create = useCreateYear();
  const setCurrent = useSetCurrentYear();
  const canManage = useCan("academic.year.manage");
  const date = (d: string) => f.dateTime(new Date(d), { dateStyle: "medium", timeZone: "UTC" });

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("years.title")}</h1>
      <DataState isPending={isPending} error={error} />
      {data && (
        <Table heads={[t("years.label"), t("years.start"), t("years.end"), ""]}>
          {data.map((y) => (
            <tr key={y.id}>
              <td className={`${td} font-medium`}>{y.label}</td>
              <td className={td}>{date(y.starts_on)}</td>
              <td className={td}>{date(y.ends_on)}</td>
              <td className={td}>
                {y.is_current ? <span className="rounded-full bg-vert/15 px-2.5 py-0.5 text-sm font-medium text-vert">{t("years.current")}</span>
                  : canManage && <button onClick={() => setCurrent.mutate(y.id)} className="rounded-md border border-ardoise/30 px-3 py-1 text-sm">{t("years.setCurrent")}</button>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {canManage && (
        <SimpleForm requiredMessage={t("required")} submitLabel={t("years.add")} onSubmit={(v) => create.mutateAsync(v)}
          fields={[{ name: "label", label: `${t("years.label")} (2026-2027)`, required: true }, { name: "starts_on", label: t("years.start"), type: "date", required: true }, { name: "ends_on", label: t("years.end"), type: "date", required: true }]} />
      )}
    </main>
  );
}
