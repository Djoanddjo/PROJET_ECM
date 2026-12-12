import { useTranslations } from "next-intl";
import type { StudentStatus } from "../types/student";

const styles: Record<StudentStatus, string> = {
  admitted: "bg-jaune/30 text-ardoise",
  active: "bg-vert/15 text-vert",
  transferred: "bg-ardoise/10 text-ardoise",
  graduated: "bg-ardoise/10 text-ardoise",
  archived: "bg-gris/15 text-gris",
};

/** Le statut est toujours écrit en toutes lettres : la couleur n'est jamais seule porteuse du sens. */
export function StudentStatusBadge({ status }: { status: StudentStatus }) {
  const t = useTranslations("students.statusLabels");
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${styles[status]}`}>{t(status)}</span>;
}
