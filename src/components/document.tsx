import type { Metadata } from "next";
import type { ReactNode } from "react";
import type { Locale } from "@/lib/messages";
import { themeBootstrap } from "@/lib/theme";
import "@/app/styles.css";
import "@/app/light-theme.css";

export const metadataBase = new URL("https://electionopen.com");

export function pageMetadata(locale: Locale): Metadata {
  return {
    metadataBase,
    title:
      locale === "it"
        ? "ElectionOpen | Elezioni in Italia"
        : "ElectionOpen | Elections in Italy",
    description:
      locale === "it"
        ? "Sondaggi elettorali e simulazioni. Dati aperti e metodi riproducibili."
        : "Election polling and simulations. Open data and reproducible methods.",
    alternates: {
      canonical: `/${locale}/`,
      languages: { it: "/it/", en: "/en/", "x-default": "/" },
    },
    icons: {
      icon: { url: "/favicon-italy.svg", type: "image/svg+xml", sizes: "any" },
    },
    robots: {
      index:
        process.env.ELECTIONOPEN_INDEXABLE === "1" &&
        process.env.VERCEL_ENV !== "preview",
      follow: true,
    },
  };
}

export function Document({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        {children}
      </body>
    </html>
  );
}
