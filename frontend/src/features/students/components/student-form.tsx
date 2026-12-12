"use client";
import { useMemo } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@/lib/api/client";
import { useCreateStudent } from "../hooks/use-create-student";
import { makeStudentSchema, type StudentInput } from "../schemas/student-schema";

export function StudentForm() {
  const t = useTranslations("students");
  const te = useTranslations("students.errors");
  const locale = useLocale();
  const router = useRouter();
  const schema = useMemo(() => makeStudentSchema((k) => te(k)), [te]);
  const create = useCreateStudent();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<StudentInput>({ resolver: zodResolver(schema), defaultValues: { gender: "" } });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const s = await create.mutateAsync(values);
      router.push(`/${locale}/dashboard/students/${s.id}`);
    } catch (e) {
      // Erreurs 422 de l'API (source de vérité) rattachées aux champs concernés.
      if (e instanceof ApiError && e.status === 422) {
        e.body.details.forEach((d) => d.field && setError(d.field as keyof StudentInput, { message: d.message }));
      } else throw e;
    }
  });

  const input = "mt-1 w-full rounded-md border border-ardoise/30 bg-white px-3 py-2";
  const err = (m?: string) => m && <span role="alert" className="text-sm text-red-700">{m}</span>;
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="mb-6 font-display text-3xl font-semibold">{t("new")}</h1>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <label className="block">{t("firstName")}<input className={input} autoComplete="off" {...register("first_name")} />{err(errors.first_name?.message)}</label>
        <label className="block">{t("lastName")}<input className={input} autoComplete="off" {...register("last_name")} />{err(errors.last_name?.message)}</label>
        <label className="block">{t("birthDate")}<input type="date" className={input} {...register("birth_date")} />{err(errors.birth_date?.message)}</label>
        <label className="block">{t("gender")}
          <select className={input} {...register("gender")}>
            <option value="">{t("genderNone")}</option>
            <option value="F">{t("genderF")}</option>
            <option value="M">{t("genderM")}</option>
          </select>
        </label>
        <div className="flex gap-3">
          <button disabled={isSubmitting} className="rounded-md bg-vert px-4 py-2 font-semibold text-white disabled:opacity-60">{isSubmitting ? t("saving") : t("save")}</button>
          <Link href={`/${locale}/dashboard/students`} className="rounded-md border border-ardoise/30 px-4 py-2">{t("cancel")}</Link>
        </div>
      </form>
    </main>
  );
}
