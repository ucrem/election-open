import { Dashboard } from "@/components/dashboard";
import { pageMetadata } from "@/lib/seo";

// The standalone export serves HTML here. The runtime redirects in next.config.
export const metadata = pageMetadata("it");

export default function Home() {
  return <Dashboard locale="it" />;
}
