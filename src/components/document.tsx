import type { ReactNode } from "react";
import type { Locale } from "@/lib/messages";
import { macroareaPaletteStyle } from "@/lib/political-macroareas";
import { themeBootstrap } from "@/lib/theme";
import "@/app/styles.css";
import "@/app/light-theme.css";

export function Document({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <html lang={locale} style={macroareaPaletteStyle} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        {children}
      </body>
    </html>
  );
}
