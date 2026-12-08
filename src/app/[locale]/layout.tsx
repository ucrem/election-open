import { Analytics } from "@vercel/analytics/next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Document } from "@/components/document";
import { isLocale, locales } from "@/lib/messages";

export const dynamicParams = false;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <Document locale={locale}>
      {children}
      {process.env.VERCEL_ENV === "production" && <Analytics />}
    </Document>
  );
}
