"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useDebounce } from "@/hooks/use-debounce";
import { useMe } from "@/features/authentication/hooks/use-me";
import { ApiError } from "@/lib/api/client";
import { useStudents } from "../hooks/use-students";
import type { StudentStatus } from "../types/student";
import { StudentFilters } from "./student-filters";
import { StudentTable } from "./student-table";

export function StudentList() {
  const t = useTranslations("students");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { data: me } = useMe();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StudentStatus | "">("");
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  useEffect(() => setPage(1), [dq, status]);

  const { data, error, isPending } = useStudents({ page, q: dq, status });
  const canCreate = me?.permissions.includes("students.student.create");

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold">{t("title")}</h1>
        {canCreate && <Link href={`/${locale}/dashboard/students/new`} className="rounded-md bg-vert px-4 py-2 font-semibold text-white">{t("new")}</Link>}
      </div>
      <StudentFilters q={q} status={status} onQ={setQ} onStatus={setStatus} />
      {isPending && <p className="text-gris">{tc("loading")}</p>}
      {error && <p role="alert" className="text-red-700">{error instanceof ApiError && error.status === 403 ? error.message : tc("error")}</p>}
      {data && (
        <>
          <StudentTable students={data.data} />
          <nav className="flex items-center justify-between" aria-label="pagination">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-md border border-ardoise/30 px-3 py-1.5 disabled:opacity-40">{t("prev")}</button>
            <span className="text-gris">{t("pageOf", { page: data.meta.page, total: Math.max(1, data.meta.total_pages) })}</span>
            <button disabled={page >= data.meta.total_pages} onClick={() => setPage((p) => p + 1)} className="rounded-md border border-ardoise/30 px-3 py-1.5 disabled:opacity-40">{t("next")}</button>
          </nav>
        </>
      )}
    </main>
  );
}
