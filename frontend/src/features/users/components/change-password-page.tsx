"use client";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { SimpleForm } from "@/components/forms/simple-form";
import { useMe } from "@/features/authentication/hooks/use-me";
import { api, ApiError } from "@/lib/api/client";

export function ChangePasswordPage() {
  const t = useTranslations("users.password");
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();
  return (
    <main className="mx-auto max-w-md space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("title")}</h1>
      {me?.must_change_password && <p role="status" className="rounded-md border border-jaune bg-jaune/15 px-4 py-2">{t("required")}</p>}
      <p className="text-gris">{t("rules")}</p>
      <SimpleForm requiredMessage={t("requiredField")} submitLabel={t("submit")}
        onSubmit={async (v) => {
          if (v.new_password !== v.confirm) {
            throw new ApiError(422, { code: "VALIDATION_ERROR", message: "", details: [{ field: "confirm", message: t("mismatch") }], request_id: null });
          }
          await api("/auth/change-password", { method: "POST", body: JSON.stringify({ current_password: v.current_password, new_password: v.new_password }) });
          await qc.invalidateQueries({ queryKey: ["me"] });
          router.replace(`/${locale}/dashboard`);
        }}
        fields={[
          { name: "current_password", label: t("current"), type: "password", required: true },
          { name: "new_password", label: t("new"), type: "password", required: true },
          { name: "confirm", label: t("confirm"), type: "password", required: true },
        ]} />
    </main>
  );
}
