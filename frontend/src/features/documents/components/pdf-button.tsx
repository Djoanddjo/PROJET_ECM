"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { api, ApiError, downloadFile } from "@/lib/api/client";
import type { DocumentInfo } from "../types";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Demande le document, attend que le worker l'ait généré (≤ 60 s), puis le télécharge. */
export function PdfButton({ label, request, basePath = "/documents" }: { label: string; request: () => Promise<DocumentInfo>; basePath?: string }) {
  const t = useTranslations("documents");
  const [state, setState] = useState<"idle" | "busy" | "error" | "timeout">("idle");
  const [message, setMessage] = useState("");

  async function run() {
    setState("busy");
    try {
      let doc = await request();
      for (let i = 0; i < 60 && doc.status !== "ready" && doc.status !== "failed"; i++) {
        await sleep(1000);
        doc = await api<DocumentInfo>(`${basePath}/${doc.id}`);
      }
      if (doc.status === "failed") throw new Error(doc.last_error ?? t("failed"));
      if (doc.status !== "ready") return setState("timeout");
      await downloadFile(`${basePath}/${doc.id}/download`, doc.filename);
      setState("idle");
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : e instanceof Error ? e.message : t("failed"));
      setState("error");
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button onClick={run} disabled={state === "busy"} className="rounded-md border border-ardoise/30 px-3 py-1 text-sm font-medium disabled:opacity-60">
        {state === "busy" ? t("generating") : label}
      </button>
      {state === "timeout" && <span role="status" className="text-sm text-gris">{t("timeout")}</span>}
      {state === "error" && <span role="alert" className="max-w-xs text-sm text-red-700">{message}</span>}
    </span>
  );
}
