"use client";
import { useMe } from "@/features/authentication/hooks/use-me";

/** Affichage conditionnel uniquement ; le serveur vérifie toujours la permission. */
export function useCan(permission: string): boolean {
  const { data } = useMe();
  return !!data?.permissions.includes(permission);
}
