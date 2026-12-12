"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { DataState } from "@/features/academic/components/data-state";
import { useChildren } from "../hooks/use-portal";
import { ChildFinancePanel } from "./child-finance";
import { ChildGradesPanel } from "./child-grades";

export function PortalHome() {
  const t = useTranslations("portal");
  const { data: kids, error, isPending } = useChildren();
  const [sid, setSid] = useState("");
  const [tab, setTab] = useState<"grades" | "finance">("grades");
  const child = kids?.find((k) => k.student_id === sid) ?? kids?.[0];
  const tabBtn = (active: boolean) => `rounded-t-md border-b-2 px-4 py-2 font-medium ${active ? "border-vert text-ardoise" : "border-transparent text-gris"}`;

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6 sm:p-8">
      <h1 className="font-display text-3xl font-semibold">{t("title")}</h1>
      <DataState isPending={isPending} error={error} />
      {kids && kids.length === 0 && <p className="rounded-lg border border-ardoise/15 bg-white p-6 text-gris">{t("noChildren")}</p>}
      {kids && kids.length > 1 && (
        <div role="tablist" aria-label={t("children")} className="flex flex-wrap gap-2">
          {kids.map((k) => (
            <button key={k.student_id} role="tab" aria-selected={child?.student_id === k.student_id} onClick={() => setSid(k.student_id)}
              className={`rounded-full border px-4 py-1.5 ${child?.student_id === k.student_id ? "border-ardoise bg-ardoise text-craie" : "border-ardoise/30 bg-white"}`}>{k.first_name}</button>
          ))}
        </div>
      )}
      {child && (
        <>
          <header>
            <h2 className="font-display text-2xl font-semibold">{child.first_name} {child.last_name.toUpperCase()}</h2>
            <p className="text-gris">{child.student_number}{child.enrollment ? ` · ${child.enrollment.class_name} · ${child.enrollment.academic_year_label}` : ""}</p>
          </header>
          <div role="tablist" className="flex gap-1 border-b border-ardoise/15">
            <button role="tab" aria-selected={tab === "grades"} className={tabBtn(tab === "grades")} onClick={() => setTab("grades")}>{t("grades")}</button>
            {child.can_view_finance && <button role="tab" aria-selected={tab === "finance"} className={tabBtn(tab === "finance")} onClick={() => setTab("finance")}>{t("finance")}</button>}
          </div>
          {tab === "grades" || !child.can_view_finance ? <ChildGradesPanel key={child.student_id} child={child} /> : <ChildFinancePanel key={child.student_id} child={child} />}
        </>
      )}
    </main>
  );
}
