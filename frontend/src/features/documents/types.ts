export interface DocumentInfo {
  id: string; kind: "receipt" | "report_card"; filename: string; status: "pending" | "processing" | "ready" | "failed";
  last_error: string | null; enrollment_id: string | null; payment_id: string | null;
}
