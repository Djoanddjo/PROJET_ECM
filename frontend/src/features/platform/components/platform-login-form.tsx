"use client";
import { useLocale, useTranslations } from "next-intl";
import { SimpleForm } from "@/components/forms/simple-form";
import { platformApi } from "@/lib/api/platform-client";

export function PlatformLoginForm() {
  const t = useTranslations("platform");
  const locale = useLocale();
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("login.title")}</h1>
      <SimpleForm requiredMessage={t("required")} submitLabel={t("login.submit")}
        onSubmit={async (v) => { await platformApi("/auth/login", { method: "POST", body: JSON.stringify(v) }); window.location.assign(`/${locale}/platform/tenants`); }}
        fields={[{ name: "email", label: t("login.email"), type: "email", required: true }, { name: "password", label: t("login.password"), type: "password", required: true }]} />
    </main>
  );
}
