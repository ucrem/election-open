import { notFound } from "next/navigation";
import { Dashboard } from "@/components/dashboard";
import { isLocale, messages } from "@/lib/messages";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return {
    ...pageMetadata(locale),
    title: messages[locale].homePolling.latest + " | ElectionOpen",
    robots: { index: false, follow: true },
  };
}

export default async function LatestPollPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <Dashboard locale={locale} mode="latest" />;
}
