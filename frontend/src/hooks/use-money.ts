"use client";
import { useFormatter } from "next-intl";

/** Affichage uniquement (les montants restent des chaînes décimales dans les échanges avec l'API). */
export function useMoney() {
  const f = useFormatter();
  return (amount: string) => f.number(Number(amount), { style: "currency", currency: "XAF", maximumFractionDigits: 0 });
}
