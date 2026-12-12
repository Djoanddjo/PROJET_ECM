"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { useClasses, useEnrollments, useYears } from "@/features/academic/hooks/use-academic";
import { useCan } from "@/hooks/use-permissions";
import { useDebounce } from "@/hooks/use-debounce";
import { useMoney } from "@/hooks/use-money";
import { useGenerateInvoice, useInvoices } from "../hooks/use-finance";
import type { PaymentStatus } from "../types/finance";

const STATUSES: PaymentStatus[] = ["unpaid", "partial", "paid", "cancelled"];

export function InvoicesPage() {
  const t = useTranslations("finance");
  const locale = useLocale();
  const f = useFormatter();
  const money = useMoney();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<PaymentStatus | "">("");
  const [overdue, setOverdue] = useState(false);
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  useEffect(() => setPage(1), [dq, status, overdue]);
  const list = useInvoices({ page, q: dq, status, overdue });

  const years = useYears();
  const classes = useClasses(years.data?.find((y) => y.is_current)?.id);
  const [classId, setClassId] = useState("");
  const roster = useEnrollments(classId);
  const generate = useGenerateInvoice();
  const canCreate = useCan("finance.invoice.create");
  const field = "rounded-md border border-ardoise/30 bg-white px-3 py-2";

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("invoices.title")}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" aria-label={t("invoices.search")} placeholder={t("invoices.search")} value={q} onChange={(e) => setQ(e.target.value)} className={`${field} min-w-64 flex-1`} />
        <select aria-label={t("invoices.status")} value={status} onChange={(e) => setStatus(e.target.value as PaymentStatus | "")} className={field}>
          <option value="">{t("invoices.allStatuses")}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`state.${s}`)}</option>)}
        </select>
        <label className="flex items-center gap-2"><input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} />{t("invoices.overdue")}</label>
      </div>
      <DataState isPending={list.isPending} error={list.error} />
      {list.data && (list.data.data.length === 0 ? <p className="py-6 text-center text-gris">{t("invoices.empty")}</p> : (
        <>
          <Table heads={[t("invoices.number"), t("invoices.student"), t("invoices.due"), t("total"), t("balance"), t("invoices.status")]}>
            {list.data.data.map((i) => (
              <tr key={i.id}>
                <td className={td}><Link className="font-mono text-sm font-medium text-vert hover:underline" href={`/${locale}/dashboard/invoices/${i.id}`}>{i.number}</Link></td>
                <td className={td}>{i.student_name}</td>
                <td className={td}>{f.dateTime(new Date(i.due_on), { dateStyle: "medium", timeZone: "UTC" })}</td>
                <td className={td}>{money(i.total)}</td>
                <td className={td}>{money(i.balance)}</td>
                <td className={td}>{t(`state.${i.payment_status}`)}</td>
              </tr>
            ))}
          </Table>
          <nav className="flex items-center justify-between" aria-label="pagination">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-md border border-ardoise/30 px-3 py-1.5 disabled:opacity-40">{t("prev")}</button>
            <span className="text-gris">{t("pageOf", { page: list.data.meta.page, total: Math.max(1, list.data.meta.total_pages) })}</span>
            <button disabled={page >= list.data.meta.total_pages} onClick={() => setPage((p) => p + 1)} className="rounded-md border border-ardoise/30 px-3 py-1.5 disabled:opacity-40">{t("next")}</button>
          </nav>
        </>
      ))}
      {canCreate && (
        <section aria-labelledby="gen" className="space-y-3 border-t border-ardoise/15 pt-5">
          <h2 id="gen" className="font-display text-xl font-semibold">{t("invoices.generate")}</h2>
          <select aria-label={t("invoices.class")} className={field} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">{t("invoices.pickClass")}</option>
            {classes.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {classId && (
            <SimpleForm key={classId} requiredMessage={t("required")} submitLabel={t("invoices.generateAction")} onSubmit={(v) => generate.mutateAsync(v)}
              fields={[
                { name: "enrollment_id", label: t("invoices.student"), type: "select", required: true, options: roster.data?.map((e) => ({ value: e.id, label: `${e.student_number} — ${e.student_name}` })) ?? [] },
                { name: "due_on", label: t("invoices.due"), type: "date", required: true },
              ]} />
          )}
        </section>
      )}
    </main>
  );
}
