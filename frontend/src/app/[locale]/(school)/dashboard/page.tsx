import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

const MODULES = [
  { href: "students", key: "students" },
  { href: "classes", key: "classes" },
  { href: "academic-years", key: "years" },
  { href: "campuses", key: "campuses" },
  { href: "subjects", key: "subjects" },
  { href: "teachers", key: "teachers" },
  { href: "terms", key: "terms" },
  { href: "assessments", key: "assessments" },
  { href: "fees", key: "fees" },
  { href: "invoices", key: "invoices" },
  { href: "users", key: "users" },
] as const;

export default async function DashboardPage() {
  const t = await getTranslations("dashboard");
  const locale = await getLocale();
  return (
    <main className="mx-auto max-w-5xl p-10">
      <h1 className="font-display text-3xl font-semibold">{t("title")}</h1>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((m) => (
          <li key={m.href}>
            <Link href={`/${locale}/dashboard/${m.href}`} className="block rounded-lg border-2 border-ardoise px-6 py-5 font-display text-xl font-semibold hover:bg-ardoise hover:text-craie">
              {t(`modules.${m.key}`)} →
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
