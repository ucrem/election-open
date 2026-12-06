import { notFound } from "next/navigation";
import { Dashboard } from "@/components/dashboard";
import { isLocale } from "@/lib/messages";

export default async function LocalizedHome({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <Dashboard locale={locale} />;
}
