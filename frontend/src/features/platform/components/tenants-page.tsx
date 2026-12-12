"use client";
import { useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { ApiError } from "@/lib/api/client";
import { useTenantActions, usePlatformMe, useTenants } from "../hooks/use-platform";

const PLANS = ["starter", "standard", "premium"];

export function TenantsPage() {
  const t = useTranslations("platform");
  const { data: me } = usePlatformMe();
  const { data, error, isPending } = useTenants();
  const { create, retry, suspend, reactivate } = useTenantActions();
  const can = (p: string) => !!me?.permissions.includes(p);
  const failure = [retry.error, suspend.error, reactivate.error].find(Boolean);
  const btn = "rounded-md border border-ardoise/30 px-3 py-1 text-sm";

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("tenants.title")}</h1>
      <DataState isPending={isPending} error={error} />
      {failure && <p role="alert" className="text-red-700">{failure instanceof ApiError ? failure.message : t("error")}</p>}
      {data && (data.length === 0 ? <p className="py-6 text-center text-gris">{t("tenants.empty")}</p> : (
        <Table heads={[t("tenants.slug"), t("tenants.name"), t("tenants.status"), t("tenants.job"), ""]}>
          {data.map((x) => (
            <tr key={x.id}>
              <td className={`${td} font-mono text-sm`}>{x.slug}</td>
              <td className={`${td} font-medium`}>{x.name}</td>
              <td className={td}>{t(`status.${x.status}`)}</td>
              <td className={td}>
                {x.job_status ? <>{t(`job.${x.job_status}`)}{x.job_status !== "succeeded" && x.job_step ? ` · ${x.job_step}` : ""}{x.last_error && <span className="mt-1 block max-w-xs truncate text-sm text-red-700" title={x.last_error}>{x.last_error}</span>}</> : "—"}
              </td>
              <td className={`${td} space-x-2`}>
                {can("platform.tenant.manage") && x.job_status === "failed" && <button className={btn} onClick={() => retry.mutate(x.id)}>{t("tenants.retry")}</button>}
                {can("platform.tenant.manage") && x.status === "active" && <button className={btn} onClick={() => suspend.mutate(x.id)}>{t("tenants.suspend")}</button>}
                {can("platform.tenant.manage") && x.status === "suspended" && <button className={btn} onClick={() => reactivate.mutate(x.id)}>{t("tenants.reactivate")}</button>}
              </td>
            </tr>
          ))}
        </Table>
      ))}
      {can("platform.tenant.create") && (
        <section aria-labelledby="new" className="space-y-3 border-t border-ardoise/15 pt-5">
          <h2 id="new" className="font-display text-xl font-semibold">{t("tenants.create")}</h2>
          <SimpleForm requiredMessage={t("required")} submitLabel={t("tenants.createAction")}
            onSubmit={(v) => create.mutateAsync({
              slug: v.slug, name: v.name, plan_code: v.plan_code,
              admin: { email: v["admin.email"], first_name: v["admin.first_name"], last_name: v["admin.last_name"], password: v["admin.password"] },
            })}
            fields={[
              { name: "slug", label: t("tenants.slugHelp"), required: true },
              { name: "name", label: t("tenants.name"), required: true },
              { name: "plan_code", label: t("tenants.plan"), type: "select", required: true, defaultValue: "starter", options: PLANS.map((p) => ({ value: p, label: p })) },
              { name: "admin.email", label: t("tenants.adminEmail"), type: "email", required: true },
              { name: "admin.first_name", label: t("tenants.adminFirst"), required: true },
              { name: "admin.last_name", label: t("tenants.adminLast"), required: true },
              { name: "admin.password", label: t("tenants.adminPassword"), type: "password", required: true },
            ]} />
        </section>
      )}
    </main>
  );
}
