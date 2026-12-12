"use client";
import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { useCan } from "@/hooks/use-permissions";
import { useCampuses, useClasses, useCreateClass, useYears } from "../hooks/use-academic";
import { DataState, Table, td } from "./data-state";

export function ClassesPage() {
  const t = useTranslations("academic");
  const locale = useLocale();
  const years = useYears();
  const campuses = useCampuses();
  const [picked, setPicked] = useState<string>("");
  const yearId = picked || years.data?.find((y) => y.is_current)?.id || "";
  const classes = useClasses(yearId || undefined);
  const create = useCreateClass();
  const canManage = useCan("academic.class.manage");
  const yearOpts = years.data?.map((y) => ({ value: y.id, label: y.label })) ?? [];
  const campusName = (id: string) => campuses.data?.find((c) => c.id === id)?.name ?? "";

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">{t("classes.title")}</h1>
        <select aria-label={t("classes.year")} value={yearId} onChange={(e) => setPicked(e.target.value)} className="rounded-md border border-ardoise/30 bg-white px-3 py-2">
          <option value="">{t("classes.allYears")}</option>
          {yearOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      <DataState isPending={classes.isPending} error={classes.error} />
      {classes.data && (classes.data.length === 0 ? <p className="py-6 text-center text-gris">{t("classes.empty")}</p> : (
        <Table heads={[t("classes.name"), t("classes.level"), t("classes.campus"), t("classes.fill")]}>
          {classes.data.map((c) => (
            <tr key={c.id}>
              <td className={td}><Link className="font-medium text-vert hover:underline" href={`/${locale}/dashboard/classes/${c.id}`}>{c.name}</Link></td>
              <td className={td}>{c.level}</td>
              <td className={td}>{campusName(c.campus_id)}</td>
              <td className={td}>{c.enrolled_count} / {c.capacity}{c.enrolled_count >= c.capacity && <span className="ml-2 text-sm font-medium text-gris">({t("classes.full")})</span>}</td>
            </tr>
          ))}
        </Table>
      ))}
      {canManage && (
        <SimpleForm requiredMessage={t("required")} submitLabel={t("classes.add")}
          onSubmit={(v) => create.mutateAsync({ ...v, capacity: Number(v.capacity) })}
          fields={[
            { name: "academic_year_id", label: t("classes.year"), type: "select", options: yearOpts, required: true, defaultValue: yearId },
            { name: "campus_id", label: t("classes.campus"), type: "select", options: campuses.data?.map((c) => ({ value: c.id, label: c.name })) ?? [], required: true },
            { name: "name", label: t("classes.name"), required: true },
            { name: "level", label: t("classes.level"), required: true },
            { name: "capacity", label: t("classes.capacity"), type: "number", required: true, defaultValue: "40" },
          ]} />
      )}
    </main>
  );
}
