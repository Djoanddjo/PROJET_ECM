"use client";
import { useEffect, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/client";
import { platformApi } from "@/lib/api/platform-client";
import { usePlatformMe } from "../hooks/use-platform";

/** Confort d'affichage ; l'API plateforme vérifie session et permissions à chaque appel. */
export function PlatformGuard({ children }: { children: ReactNode }) {
  const { data, error, isPending } = usePlatformMe();
  const router = useRouter();
  const locale = useLocale();
  const qc = useQueryClient();
  const t = useTranslations("platform");
  const unauthenticated = error instanceof ApiError && error.status === 401;
  useEffect(() => { if (unauthenticated) router.replace(`/${locale}/platform-login`); }, [unauthenticated, router, locale]);

  if (isPending || unauthenticated) return <p className="p-10 text-gris">{t("loading")}</p>;
  if (error || !data) return <p role="alert" className="p-10 text-red-700">{t("error")}</p>;
  async function logout() {
    await platformApi("/auth/logout", { method: "POST" }).catch(() => undefined);
    qc.clear();
    router.replace(`/${locale}/platform-login`);
  }
  return (
    <>
      <div className="flex items-center justify-between border-b border-ardoise/15 bg-ardoise px-8 py-3 text-craie">
        <span className="flex items-center gap-6"><span className="font-display text-xl font-extrabold">ECM · {t("console")}</span><nav className="flex gap-4 text-sm"><Link href={`/${locale}/platform/tenants`} className="hover:underline">{t("nav.tenants")}</Link><Link href={`/${locale}/platform/backups`} className="hover:underline">{t("nav.backups")}</Link></nav></span>
        <div className="flex items-center gap-4"><span>{data.full_name}</span><button onClick={logout} className="rounded-md border border-craie/40 px-3 py-1.5 text-sm">{t("logout")}</button></div>
      </div>
      {children}
    </>
  );
}
