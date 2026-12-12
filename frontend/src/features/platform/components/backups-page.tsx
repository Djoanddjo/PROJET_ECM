"use client";
import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { platformApi } from "@/lib/api/platform-client";

interface Backup {
  id: string; scope: "control" | "tenant"; tenant_slug: string | null; status: "running" | "succeeded" | "failed" | "pruned";
  size_bytes: number | null; started_at: string; verified_at: string | null; verify_status: "ok" | "failed" | null; error: string | null; verify_error: string | null;
}

export function BackupsPage() {
  const t = useTranslations("platform.backups");
  const f = useFormatter();
  const { data, error, isPending } = useQuery({ queryKey: ["platform-backups"], queryFn: () => platformApi<Backup[]>("/backups"), refetchInterval: 30000 });
  const date = (d: string) => f.dateTime(new Date(d), { dateStyle: "short", timeStyle: "short" });
  const mib = (n: number | null) => (n == null ? "—" : `${(n / 1048576).toFixed(1)} Mio`);
  const problems = data?.filter((b) => b.status === "failed" || b.verify_status === "failed").length ?? 0;
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("title")}</h1>
      <p className="text-gris">{t("note")}</p>
      {problems > 0 && <p role="alert" className="rounded-md border border-red-700 bg-red-50 px-4 py-2 font-medium text-red-700">{t("problems", { count: problems })}</p>}
      <DataState isPending={isPending} error={error} />
      {data && (data.length === 0 ? <p className="py-6 text-center text-gris">{t("empty")}</p> : (
        <Table heads={[t("scope"), t("date"), t("size"), t("status"), t("verified")]}>
          {data.map((b) => (
            <tr key={b.id}>
              <td className={`${td} font-medium`}>{b.scope === "control" ? t("control") : b.tenant_slug}</td>
              <td className={td}>{date(b.started_at)}</td>
              <td className={td}>{mib(b.size_bytes)}</td>
              <td className={td}>{t(`state.${b.status}`)}{b.error && <span className="block max-w-xs truncate text-sm text-red-700" title={b.error}>{b.error}</span>}</td>
              <td className={td}>{b.verify_status ? <>{t(`verify.${b.verify_status}`)} · {b.verified_at && date(b.verified_at)}{b.verify_error && <span className="block max-w-xs truncate text-sm text-red-700" title={b.verify_error}>{b.verify_error}</span>}</> : "—"}</td>
            </tr>
          ))}
        </Table>
      ))}
    </main>
  );
}
