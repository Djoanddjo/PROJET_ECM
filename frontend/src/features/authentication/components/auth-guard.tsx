"use client";
import { useEffect, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/client";
import { useMe } from "../hooks/use-me";

/** Confort d'affichage uniquement : l'autorisation réelle reste côté API (401/403). */
export function AuthGuard({ children }: { children: ReactNode }) {
  const { data, error, isPending } = useMe();
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("common");
  const pathname = usePathname();
  const unauthenticated = error instanceof ApiError && error.status === 401;
  const mustChange = !!data?.must_change_password && !pathname.endsWith("/change-password");

  useEffect(() => {
    if (unauthenticated) router.replace(`/${locale}/login`);
  }, [unauthenticated, router, locale]);

  // Mot de passe temporaire : la seule page accessible est le changement de mot de passe (le serveur l'impose aussi).
  useEffect(() => { if (mustChange) router.replace(`/${locale}/dashboard/change-password`); }, [mustChange, router, locale]);

  if (isPending || unauthenticated || mustChange) return <p className="p-10 text-gris">{t("loading")}</p>;
  if (error) return <p role="alert" className="p-10 text-red-700">{t("error")}</p>;
  return data ? <>{children}</> : null;
}
