"use client";
import { useFormatter, useTranslations } from "next-intl";
import { PdfButton } from "@/features/documents";
import { useMoney } from "@/hooks/use-money";
import { api } from "@/lib/api/client";
import { useChildInvoices, type ChildSummary } from "../hooks/use-portal";

export function ChildFinancePanel({ child }: { child: ChildSummary }) {
  const t = useTranslations("portal");
  const f = useFormatter();
  const money = useMoney();
  const { data, error, isPending } = useChildInvoices(child.student_id, child.can_view_finance);
  const date = (d: string) => f.dateTime(new Date(d), { dateStyle: "medium", timeZone: "UTC" });
  if (isPending) return <p className="text-gris">…</p>;
  if (error) return <p role="alert" className="text-red-700">{t("error")}</p>;
  if (!data || data.length === 0) return <p className="text-gris">{t("noInvoices")}</p>;
  return (
    <section aria-label={t("finance")} className="space-y-5">
      {data.map(({ invoice, lines, payments }) => (
        <article key={invoice.id} className="space-y-3 rounded-lg border border-ardoise/15 bg-white p-5">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div><p className="font-mono text-sm text-gris">{invoice.number}</p><p className="text-sm text-gris">{t("due")} : {date(invoice.due_on)}</p></div>
            <div className="text-right">
              <p className="text-sm text-gris">{t(`state.${invoice.payment_status}`)}</p>
              <p className="font-display text-2xl font-semibold">{money(invoice.balance)}</p>
              <p className="text-sm text-gris">{t("balance")} / {money(invoice.total)}</p>
            </div>
          </header>
          <ul className="divide-y divide-ardoise/10 text-sm">{lines.map((l) => <li key={l.id} className="flex justify-between py-1.5"><span>{l.description}</span><span>{money(l.amount)}</span></li>)}</ul>
          {payments.length > 0 && (
            <div>
              <h3 className="mb-1 font-semibold">{t("payments")}</h3>
              <ul className="space-y-2">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{date(p.paid_on)} · {money(p.amount)} · <span className="font-mono">{p.receipt_number}</span></span>
                    <PdfButton label={t("receipt")} basePath="/portal/documents" request={() => api(`/portal/children/${child.student_id}/receipts`, { method: "POST", body: JSON.stringify({ payment_id: p.id }) })} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
