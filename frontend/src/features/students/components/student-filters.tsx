"use client";
import { useTranslations } from "next-intl";
import type { StudentStatus } from "../types/student";

const STATUSES: StudentStatus[] = ["admitted", "active", "transferred", "graduated", "archived"];

interface Props {
  q: string;
  status: StudentStatus | "";
  onQ: (v: string) => void;
  onStatus: (v: StudentStatus | "") => void;
}

export function StudentFilters({ q, status, onQ, onStatus }: Props) {
  const t = useTranslations("students");
  const field = "rounded-md border border-ardoise/30 bg-white px-3 py-2";
  return (
    <div className="flex flex-wrap gap-3">
      <input type="search" aria-label={t("search")} placeholder={t("search")} value={q} onChange={(e) => onQ(e.target.value)} className={`${field} min-w-64 flex-1`} />
      <select aria-label={t("status")} value={status} onChange={(e) => onStatus(e.target.value as StudentStatus | "")} className={field}>
        <option value="">{t("allStatuses")}</option>
        {STATUSES.map((s) => <option key={s} value={s}>{t(`statusLabels.${s}`)}</option>)}
      </select>
    </div>
  );
}
