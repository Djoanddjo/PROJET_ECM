"use client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiPaged } from "@/lib/api/client";
import type { FeeStructure, Invoice, InvoiceDetail, Payment, PaymentStatus, Receipt } from "../types/finance";

const send = <T,>(path: string, body?: unknown) => api<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const useFees = (yearId?: string) => useQuery({ queryKey: ["fees", yearId], queryFn: () => api<FeeStructure[]>(`/fee-structures${yearId ? `?academic_year_id=${yearId}` : ""}`) });
export function useCreateFee() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: unknown) => send<FeeStructure>("/fee-structures", b), onSuccess: () => qc.invalidateQueries({ queryKey: ["fees"] }) });
}

export interface InvoiceParams { page: number; q: string; status: PaymentStatus | ""; overdue: boolean }
export const useInvoices = (p: InvoiceParams) => {
  const u = new URLSearchParams({ page: String(p.page), per_page: "20" });
  if (p.q) u.set("q", p.q);
  if (p.status) u.set("payment_status", p.status);
  if (p.overdue) u.set("overdue", "true");
  return useQuery({ queryKey: ["invoices", p], queryFn: () => apiPaged<Invoice[]>(`/invoices?${u}`), placeholderData: keepPreviousData });
};
export const useInvoice = (id: string) => useQuery({ queryKey: ["invoice", id], queryFn: () => api<InvoiceDetail>(`/invoices/${id}`) });
export const useReceipt = (id: string) => useQuery({ queryKey: ["receipt", id], queryFn: () => api<Receipt>(`/payments/${id}/receipt`) });

export function useGenerateInvoice() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: unknown) => send<InvoiceDetail>("/invoices/generate", b), onSuccess: () => qc.invalidateQueries({ queryKey: ["invoices"] }) });
}

export function useInvoiceActions(invoiceId: string) {
  const qc = useQueryClient();
  const refresh = () => ["invoice", "invoices"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  return {
    pay: useMutation({ mutationFn: (b: unknown) => send<Payment>("/payments", b), onSuccess: refresh }),
    cancelPayment: useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => send<Payment>(`/payments/${id}/cancel`, { reason }), onSuccess: refresh }),
    cancelInvoice: useMutation({ mutationFn: (reason: string) => send<InvoiceDetail>(`/invoices/${invoiceId}/cancel`, { reason }), onSuccess: refresh }),
  };
}
