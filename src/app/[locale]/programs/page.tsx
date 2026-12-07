import { Download, Columns2 } from "lucide-react";
import { notFound } from "next/navigation";
import { ProgramExplorer } from "@/components/program-explorer";
import { SiteHeader } from "@/components/site-header";
import { isLocale } from "@/lib/messages";
import { programCatalogPath } from "@/lib/program-catalog";
import { readProgramCatalog } from "@/lib/program-catalog-server";
import { programCopy } from "@/lib/program-copy";
import { pageMetadata } from "@/lib/seo";
import "./programs.css";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, "programs");
}

export default async function ProgramsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { records } = await readProgramCatalog();
  const copy = programCopy[locale];
  return (
    <>
      <SiteHeader locale={locale} page="programs/" />
      <main id="content" className="page-shell programs-page">
        <header className="program-hero italy-banner">
          <div>
            <p className="program-kicker">
              <span className="program-flag" aria-hidden="true" />
              {copy.italy}
            </p>
            <h1>{copy.title}</h1>
            <p className="program-intro">{copy.subtitle}</p>
          </div>
          <div className="program-actions">
            <a className="quiet-button" href="?view=compare">
              <Columns2 size={16} aria-hidden="true" /> {copy.comparison}
            </a>
            <a className="quiet-button" href={programCatalogPath} download>
              <Download size={16} aria-hidden="true" /> {copy.download}
            </a>
          </div>
        </header>
        <ProgramExplorer locale={locale} records={records} />
        <details className="program-methodology" id="program-methodology">
          <summary>{copy.reading}</summary>
          <p>{copy.methodology}</p>
        </details>
      </main>
    </>
  );
}
