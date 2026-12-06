import type { ReactNode } from "react";
import { Document, pageMetadata } from "@/components/document";

export const metadata = pageMetadata("it");

export default function RootLayout({ children }: { children: ReactNode }) {
  return <Document locale="it">{children}</Document>;
}
