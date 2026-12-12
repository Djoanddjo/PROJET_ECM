"use client";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { PdfButton } from "@/features/documents";
import { api } from "@/lib/api/client";
import { useChildGrades, type ChildSummary } from "../hooks/use-portal";

export function ChildGradesPanel({ child }: { child: ChildSummary }) {
  const t = useTranslations("portal");
  const f = useFormatter();
  const [picked, setPicked] = useState("");
  const termId = picked || child.terms[0]?.id || "";
  const { data, error, isPending } = useChildGrades(child.student_id, termId);
  const num = (v: string | null) => (v == null ? "—" : f.number(Number(v), { maximumFractionDigits: 2, minimumFractionDigits: 2 }));
  const date = (d: string) => f.dateTime(new Date(d), { dateStyle: "medium", timeZone: "UTC" });

  if (!child.enrollment) return <p className="text-gris">{t("noEnrollment")}</p>;
  return (
    <section aria-label={t("grades")} className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label={t("term")} value={termId} onChange={(e) => setPicked(e.target.value)} className="rounded-md border border-ardoise/30 bg-white px-3 py-2">
          {child.terms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        {termId && <PdfButton label={t("reportCard")} basePath="/portal/documents" request={() => api(`/portal/children/${child.student_id}/report-cards`, { method: "POST", body: JSON.stringify({ term_id: termId }) })} />}
      </div>
      {isPending && termId && <p className="text-gris">…</p>}
      {error && <p role="alert" className="text-red-700">{t("error")}</p>}
      {data && (data.subjects.length === 0 ? <p className="text-gris">{t("nothingPublished")}</p> : (
        <>
          <div className="flex flex-wrap items-baseline gap-6 rounded-lg border-2 border-ardoise bg-white px-6 py-4">
            <div><p className="text-sm text-gris">{t("overall")}</p><p className="font-display text-4xl font-extrabold">{num(data.overall)}<span className="text-lg font-normal text-gris"> / 20</span></p></div>
            {data.rank != null && <div><p className="text-sm text-gris">{t("rank")}</p><p className="font-display text-2xl font-semibold">{data.rank} / {data.class_size}</p></div>}
          </div>
          {data.subjects.map((s) => (
            <article key={s.subject_code} className="overflow-hidden rounded-lg border border-ardoise/15 bg-white">
              <header className="flex items-baseline justify-between bg-ardoise px-4 py-2 text-craie">
                <h3 className="font-semibold">{s.subject_code} — {s.subject_name} <span className="text-sm font-normal opacity-80">(×{s.coefficient})</span></h3>
                <span className="font-display text-lg font-semibold">{num(s.average)}</span>
              </header>
              <table className="w-full text-left text-sm">
                <tbody>
                  {s.assessments.map((a, i) => (
                    <tr key={i} className="border-t border-ardoise/10">
                      <td className="px-4 py-2">{a.title}<span className="block text-gris">{date(a.held_on)}{a.comment ? ` · ${a.comment}` : ""}</span></td>
                      <td className="px-4 py-2 text-right font-medium">{a.absent ? t("absent") : `${num(a.score)} / ${f.number(Number(a.max_score))}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          ))}
        </>
      ))}
    </section>
  );
}
