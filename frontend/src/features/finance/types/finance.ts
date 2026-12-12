export interface FeeStructure { id: string; academic_year_id: string; name: string; level: string | null; amount: string; is_active: boolean }
export type PaymentStatus = "unpaid" | "partial" | "paid" | "cancelled";
export interface Invoice {
  id: string; number: string; enrollment_id: string; student_id: string; student_number: string; student_name: string;
  academic_year_id: string; status: "issued" | "cancelled"; total: string; issued_on: string; due_on: string;
  paid: string; balance: string; payment_status: PaymentStatus;
}
export interface InvoiceLine { id: string; description: string; amount: string }
export interface Payment { id: string; receipt_number: string; invoice_id: string; amount: string; method: string; reference: string | null; paid_on: string; status: "validated" | "cancelled"; cancel_reason: string | null }
export interface InvoiceDetail { invoice: Invoice; lines: InvoiceLine[]; payments: Payment[] }
export interface Receipt {
  receipt_number: string; payment_id: string; amount: string; method: string; reference: string | null; paid_on: string; status: string;
  invoice_number: string; invoice_total: string; student_number: string; student_name: string;
}
