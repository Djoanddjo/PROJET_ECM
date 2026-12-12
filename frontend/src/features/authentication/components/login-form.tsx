"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, ApiError } from "@/lib/api/client";
import type { Me } from "@/types/auth";

export function LoginForm() {
  const t = useTranslations();
  const [failed, setFailed] = useState(false);
  const schema = z.object({
    email: z.string().min(1, t("validation.required")).email(t("validation.email")),
    password: z.string().min(1, t("validation.required")),
  });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  // L'endpoint /auth/login arrive à l'étape « Authentification » ; le branchement est déjà en place.
  const onSubmit = handleSubmit(async (values) => {
    setFailed(false);
    try {
      const me = await api<Me>("/auth/login", { method: "POST", body: JSON.stringify(values) });
      // Un compte dont la seule permission est « portal.access » (parent, élève) arrive sur le portail des familles.
      const portalOnly = me.permissions.length > 0 && me.permissions.every((p) => p === "portal.access");
      window.location.assign(portalOnly ? "./portal" : "./dashboard");
    } catch (e) {
      if (e instanceof ApiError) setFailed(true);
      else throw e;
    }
  });

  const field = "mt-1 w-full rounded-md border border-ardoise/30 bg-white px-3 py-2";
  return (
    <form onSubmit={onSubmit} noValidate className="w-full max-w-sm space-y-5">
      <h1 className="font-display text-3xl font-semibold">{t("login.title")}</h1>
      {failed && <p role="alert" className="text-red-700">{t("login.failed")}</p>}
      <label className="block">{t("login.email")}
        <input type="email" autoComplete="username" className={field} {...register("email")} />
        {errors.email && <span className="text-sm text-red-700">{errors.email.message}</span>}
      </label>
      <label className="block">{t("login.password")}
        <input type="password" autoComplete="current-password" className={field} {...register("password")} />
        {errors.password && <span className="text-sm text-red-700">{errors.password.message}</span>}
      </label>
      <button disabled={isSubmitting} className="w-full rounded-md bg-vert px-4 py-2.5 font-semibold text-white disabled:opacity-60">{t("login.submit")}</button>
    </form>
  );
}
