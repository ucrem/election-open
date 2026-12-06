import type { ReactNode } from "react";
import { Document } from "@/components/document";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("it");

export default function RootLayout({ children }: { children: ReactNode }) {
  return <Document locale="it">{children}</Document>;
}
