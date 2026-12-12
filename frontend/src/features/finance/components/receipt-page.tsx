"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { PdfButton } from "@/features/documents";
import { api } from "@/lib/api/client";
import { DataState } from "@/features/academic/components/data-state";
import { useMoney } from "@/hooks/use-money";
import { useReceipt } from "../hooks/use-finance";

/** Reçu imprimable (Ctrl+P). Le PDF généré côté serveur (worker + stockage S3) viendra avec les documents. */
export function ReceiptPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("finance");
  const f = useFormatter();
  const locale = useLocale();
  const money = useMoney();
  const { data: r, error, isPending } = useReceipt(id);
  if (isPending || error || !r) return <main className="p-8"><DataState isPending={isPending} error={error} /></main>;
  const row = "flex justify-between border-b border-ardoise/10 py-2";
  return (
    <main className="mx-auto max-w-xl space-y-6 p-8">
      <div className="flex gap-3 print:hidden">
        <PdfButton label={t("receipt.pdf")} request={() => api("/documents/receipts", { method: "POST", body: JSON.stringify({ payment_id: id }) })} />
        <button onClick={() => window.print()} className="rounded-md bg-vert px-4 py-2 font-semibold text-white">{t("receipt.print")}</button>
        <Link href={`/${locale}/dashboard/invoices`} className="rounded-md border border-ardoise/30 px-4 py-2">{t("invoices.back")}</Link>
      </div>
      <article className="rounded-lg border-2 border-ardoise bg-white p-8">
        <header className="mb-4 flex items-baseline justify-between">
          <span className="font-display text-3xl font-extrabold">ECM</span>
          <span className="font-mono">{r.receipt_number}</span>
        </header>
        <h1 className="font-display text-2xl font-semibold">{t("receipt.title")}{r.status === "cancelled" && ` — ${t("payments.cancelled").toUpperCase()}`}</h1>
        <dl className="mt-4">
          <div className={row}><dt className="text-gris">{t("invoices.student")}</dt><dd>{r.student_name} ({r.student_number})</dd></div>
          <div className={row}><dt className="text-gris">{t("receipt.invoice")}</dt><dd className="font-mono">{r.invoice_number}</dd></div>
          <div className={row}><dt className="text-gris">{t("payments.date")}</dt><dd>{f.dateTime(new Date(r.paid_on), { dateStyle: "long", timeZone: "UTC" })}</dd></div>
          <div className={row}><dt className="text-gris">{t("payments.method")}</dt><dd>{t(`methods.${r.method}`)}{r.reference ? ` · ${r.reference}` : ""}</dd></div>
          <div className={`${row} text-xl font-semibold`}><dt>{t("receipt.paid")}</dt><dd>{money(r.amount)}</dd></div>
        </dl>
      </article>
    </main>
  );
}
