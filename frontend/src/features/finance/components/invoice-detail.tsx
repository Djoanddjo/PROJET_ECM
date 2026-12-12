"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { useCan } from "@/hooks/use-permissions";
import { useMoney } from "@/hooks/use-money";
import { ApiError } from "@/lib/api/client";
import { useInvoice, useInvoiceActions } from "../hooks/use-finance";

const METHODS = ["cash", "bank_transfer", "mobile_money", "cheque"] as const;

function CancelBox({ label, onConfirm, placeholder }: { label: string; onConfirm: (reason: string) => void; placeholder: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) return <button onClick={() => setOpen(true)} className="rounded-md border border-ardoise/30 px-3 py-1 text-sm">{label}</button>;
  return (
    <span className="inline-flex items-center gap-2">
      <input aria-label={placeholder} placeholder={placeholder} value={reason} onChange={(e) => setReason(e.target.value)} className="rounded-md border border-ardoise/30 px-2 py-1 text-sm" />
      <button disabled={reason.trim().length < 3} onClick={() => { onConfirm(reason.trim()); setOpen(false); setReason(""); }} className="rounded-md bg-ardoise px-3 py-1 text-sm font-semibold text-craie disabled:opacity-40">{label}</button>
    </span>
  );
}

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const t = useTranslations("finance");
  const locale = useLocale();
  const f = useFormatter();
  const money = useMoney();
  const { data, error, isPending } = useInvoice(id);
  const { pay, cancelPayment, cancelInvoice } = useInvoiceActions(id);
  const canPay = useCan("finance.payment.create");
  const canCancelPayment = useCan("finance.payment.cancel");
  const canCancelInvoice = useCan("finance.invoice.cancel");
  // Même identifiant tant que le paiement n'a pas abouti : un rejeu réseau ne crée jamais de doublon.
  const requestId = useRef<string>(crypto.randomUUID());
  const date = (d: string) => f.dateTime(new Date(d), { dateStyle: "medium", timeZone: "UTC" });
  const failure = [cancelPayment.error, cancelInvoice.error].find(Boolean);

  if (isPending || error || !data) return <main className="p-8"><DataState isPending={isPending} error={error} /></main>;
  const inv = data.invoice;
  const open = inv.status === "issued" && Number(inv.balance) > 0;

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <Link href={`/${locale}/dashboard/invoices`} className="text-vert hover:underline">← {t("invoices.back")}</Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-gris">{inv.number}</p>
          <h1 className="font-display text-3xl font-semibold">{inv.student_name}</h1>
          <p className="text-gris">{t("invoices.due")} : {date(inv.due_on)}</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-gris">{t(`state.${inv.payment_status}`)}</p>
          <p className="font-display text-2xl font-semibold">{money(inv.balance)}</p>
          <p className="text-sm text-gris">{t("balance")} / {money(inv.total)}</p>
        </div>
      </header>
      {failure && <p role="alert" className="text-red-700">{failure instanceof ApiError ? failure.message : t("error")}</p>}

      <Table heads={[t("invoices.line"), t("amount")]}>{data.lines.map((l) => <tr key={l.id}><td className={td}>{l.description}</td><td className={td}>{money(l.amount)}</td></tr>)}</Table>

      <h2 className="font-display text-xl font-semibold">{t("payments.title")}</h2>
      {data.payments.length === 0 ? <p className="text-gris">{t("payments.empty")}</p> : (
        <Table heads={[t("payments.receipt"), t("payments.date"), t("payments.method"), t("amount"), ""]}>
          {data.payments.map((p) => (
            <tr key={p.id} className={p.status === "cancelled" ? "text-gris line-through" : ""}>
              <td className={td}><Link className="font-mono text-sm text-vert hover:underline" href={`/${locale}/dashboard/payments/${p.id}`}>{p.receipt_number}</Link></td>
              <td className={td}>{date(p.paid_on)}</td>
              <td className={td}>{t(`methods.${p.method}`)}{p.reference ? ` · ${p.reference}` : ""}</td>
              <td className={td}>{money(p.amount)}</td>
              <td className={`${td} no-underline`}>
                {p.status === "cancelled" ? <span className="text-sm">{t("payments.cancelled")}</span>
                  : canCancelPayment && <CancelBox label={t("payments.cancel")} placeholder={t("reason")} onConfirm={(reason) => cancelPayment.mutate({ id: p.id, reason })} />}
              </td>
            </tr>
          ))}
        </Table>
      )}

      {canPay && open && (
        <section aria-labelledby="pay" className="space-y-3 border-t border-ardoise/15 pt-5">
          <h2 id="pay" className="font-display text-xl font-semibold">{t("payments.record")}</h2>
          <SimpleForm key={inv.paid} requiredMessage={t("required")} submitLabel={t("payments.recordAction")}
            onSubmit={async (v) => {
              const created = await pay.mutateAsync({ invoice_id: id, amount: (v.amount ?? "").replace(",", "."), method: v.method, reference: v.reference || null, paid_on: v.paid_on || null, client_request_id: requestId.current });
              requestId.current = crypto.randomUUID();
              return created;
            }}
            fields={[
              { name: "amount", label: t("amount"), required: true, defaultValue: Number(inv.balance).toString() },
              { name: "method", label: t("payments.method"), type: "select", required: true, defaultValue: "cash", options: METHODS.map((m) => ({ value: m, label: t(`methods.${m}`) })) },
              { name: "reference", label: t("payments.reference") },
              { name: "paid_on", label: t("payments.date"), type: "date" },
            ]} />
        </section>
      )}
      {canCancelInvoice && inv.status === "issued" && (
        <div className="border-t border-ardoise/15 pt-5"><CancelBox label={t("invoices.cancel")} placeholder={t("reason")} onConfirm={(reason) => cancelInvoice.mutate(reason)} /></div>
      )}
    </main>
  );
}
