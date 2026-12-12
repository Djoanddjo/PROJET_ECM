"use client";
import { useTranslations } from "next-intl";
import { ApiError } from "@/lib/api/client";

/** Chargement / erreur communs aux écrans de référentiel. */
export function DataState({ isPending, error }: { isPending: boolean; error: unknown }) {
  const tc = useTranslations("common");
  if (isPending) return <p className="text-gris">{tc("loading")}</p>;
  if (error) return <p role="alert" className="text-red-700">{error instanceof ApiError ? error.message : tc("error")}</p>;
  return null;
}

export function Table({ heads, children }: { heads: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-ardoise/15 bg-white">
      <table className="w-full text-left">
        <thead className="bg-ardoise text-craie"><tr>{heads.map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export const td = "px-4 py-3 border-t border-ardoise/10";
