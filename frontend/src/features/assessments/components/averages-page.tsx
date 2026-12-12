"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { useClass } from "@/features/academic/hooks/use-academic";
import { PdfButton, type DocumentInfo } from "@/features/documents";
import { api } from "@/lib/api/client";
import { useAverages, useTerms } from "../hooks/use-assessments";

export function AveragesPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("assessments");
  const locale = useLocale();
  const cls = useClass(id);
  const terms = useTerms(cls.data?.academic_year_id);
  const [termId, setTermId] = useState("");
  const avg = useAverages(id, termId);
  const subjects = avg.data?.[0]?.subjects ?? [];
  const [docs, setDocs] = useState<Record<string, DocumentInfo>>({});
  const [genError, setGenError] = useState("");
  async function generateAll() {
    setGenError("");
    try {
      const list = await api<DocumentInfo[]>("/documents/report-cards/class", { method: "POST", body: JSON.stringify({ class_id: id, term_id: termId, regenerate: true }) });
      setDocs(Object.fromEntries(list.filter((d) => d.enrollment_id).map((d) => [d.enrollment_id as string, d])));
    } catch (e) { setGenError(e instanceof Error ? e.message : "Erreur"); }
  }
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <Link href={`/${locale}/dashboard/classes/${id}`} className="text-vert hover:underline">← {cls.data?.name ?? t("back")}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-semibold">{t("averages.title")}</h1>
        <select aria-label={t("term")} className="rounded-md border border-ardoise/30 bg-white px-3 py-2" value={termId} onChange={(e) => setTermId(e.target.value)}>
          <option value="">{t("averages.pickTerm")}</option>
          {terms.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      <p className="text-gris">{t("averages.note")}</p>
      {termId && <div className="flex items-center gap-3"><button onClick={generateAll} className="rounded-md bg-vert px-4 py-2 font-semibold text-white">{t("averages.generateAll")}</button>{genError && <span role="alert" className="text-red-700">{genError}</span>}</div>}
      {termId && <DataState isPending={avg.isPending} error={avg.error} />}
      {avg.data && (avg.data.length === 0 ? <p className="text-gris">{t("averages.empty")}</p> : (
        <Table heads={[t("averages.rank"), t("student"), ...subjects.map((s) => `${s.subject_code} (×${s.coefficient})`), t("averages.overall"), ""]}>
          {avg.data.map((s) => (
            <tr key={s.enrollment_id}>
              <td className={td}>{s.rank ?? "—"}</td>
              <td className={`${td} font-medium`}>{s.student_name}</td>
              {s.subjects.map((x) => <td key={x.subject_code} className={td}>{x.average ?? "—"}</td>)}
              <td className={`${td} font-semibold`}>{s.overall ?? "—"}</td>
              <td className={td}>{docs[s.enrollment_id] && <PdfButton label="PDF" request={async () => docs[s.enrollment_id] as DocumentInfo} />}</td>
            </tr>
          ))}
        </Table>
      ))}
    </main>
  );
}
