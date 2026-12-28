import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { headers } from "next/headers";
import Script from "next/script";
import { getLocale, getMessages } from "next-intl/server";

import { Providers } from "@/components/providers";
import type { Locale } from "@/lib/i18n/locale";
import { NONCE_HEADER } from "@/lib/security/content-security-policy";
import { themeInitializationScript } from "@/lib/theme-script";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return {
    title: "Finance",
    description: locale === "en"
      ? "Personal finance dashboard with transactions, recurring items, and investments."
      : "Painel financeiro pessoal com dashboard, lançamentos, recorrências e carteira.",
    other: { google: "notranslate" },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, messages, requestHeaders] = await Promise.all([getLocale(), getMessages(), headers()]);

  return (
    <html
      lang={locale === "pt" ? "pt-BR" : "en"}
      translate="no"
      suppressHydrationWarning
      className={`${inter.variable} h-full notranslate`}
    >
      <body
        translate="no"
        suppressHydrationWarning
        className="min-h-full font-sans text-content-strong notranslate"
      >
        <Script id="theme-initialization" strategy="beforeInteractive" nonce={requestHeaders.get(NONCE_HEADER) ?? undefined}>
          {themeInitializationScript}
        </Script>
        <Providers initialLocale={locale as Locale} initialMessages={messages}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
