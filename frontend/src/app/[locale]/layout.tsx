import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Bricolage_Grotesque, Public_Sans } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { Providers } from "@/components/shared/providers";
import "../globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });
const sans = Public_Sans({ subsets: ["latin"], variable: "--font-public" });

export const metadata = { title: "ECM" };

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as "fr" | "en")) notFound();
  const messages = await getMessages();
  return (
    <html lang={locale} className={`${display.variable} ${sans.variable}`}>
      <body>
        <NextIntlClientProvider messages={messages}><Providers>{children}</Providers></NextIntlClientProvider>
      </body>
    </html>
  );
}
