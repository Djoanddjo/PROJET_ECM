import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/features/authentication/components/login-form";

export default async function LoginPage() {
  const t = await getTranslations("brand");
  return (
    <main className="grid min-h-screen md:grid-cols-[5fr_4fr]">
      <section className="flex flex-col justify-between bg-ardoise p-10 text-craie">
        <span className="font-display text-7xl font-extrabold tracking-tight">ECM</span>
        <p className="max-w-md font-display text-3xl leading-tight">{t("tagline")}</p>
      </section>
      <section className="flex items-center justify-center p-8"><LoginForm /></section>
    </main>
  );
}
