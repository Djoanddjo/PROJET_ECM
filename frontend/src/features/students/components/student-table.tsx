"use client";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { Student } from "../types/student";
import { StudentStatusBadge } from "./student-status-badge";

export function StudentTable({ students }: { students: Student[] }) {
  const t = useTranslations("students");
  const f = useFormatter();
  const locale = useLocale();
  if (students.length === 0) return <p className="py-10 text-center text-gris">{t("empty")}</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-ardoise/15 bg-white">
      <table className="w-full text-left">
        <thead className="bg-ardoise text-craie">
          <tr>{["number", "name", "birthDate", "status"].map((c) => <th key={c} scope="col" className="px-4 py-3 font-medium">{t(c)}</th>)}</tr>
        </thead>
        <tbody>
          {students.map((s) => (
            <tr key={s.id} className="border-t border-ardoise/10 hover:bg-craie">
              <td className="px-4 py-3 font-mono text-sm">{s.student_number}</td>
              <td className="px-4 py-3">
                <Link href={`/${locale}/dashboard/students/${s.id}`} className="font-medium text-vert underline-offset-2 hover:underline">
                  {s.last_name.toUpperCase()} {s.first_name}
                </Link>
              </td>
              <td className="px-4 py-3">{f.dateTime(new Date(s.birth_date), { dateStyle: "medium", timeZone: "UTC" })}</td>
              <td className="px-4 py-3"><StudentStatusBadge status={s.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
