"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useMe } from "../hooks/use-me";

export function UserMenu() {
  const { data } = useMe();
  const t = useTranslations("dashboard");
  const router = useRouter();
  const locale = useLocale();
  const qc = useQueryClient();

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    qc.clear();
    router.replace(`/${locale}/login`);
  }
  if (!data) return null;
  return (
    <div className="flex items-center justify-between border-b border-ardoise/15 bg-white px-8 py-3">
      <span className="font-display text-xl font-extrabold">ECM</span>
      <div className="flex items-center gap-4">
        <Link href={`/${locale}/dashboard/change-password`} className="text-sm underline underline-offset-2">{t("changePassword")}</Link>
        <span>{t("welcome", { name: `${data.first_name} ${data.last_name}` })}</span>
        <button onClick={logout} className="rounded-md border border-ardoise/30 px-3 py-1.5 text-sm font-medium">{t("logout")}</button>
      </div>
    </div>
  );
}
