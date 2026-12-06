import { ArrowLeft, ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import {
  electoralLawArticleUrl,
  electoralLawGuide,
  electoralLawUrl,
} from "@/lib/electoral-law-guide";
import {
  governabilitySeats,
  governabilityThreshold,
} from "@/lib/governability";
import { isLocale, messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const guide = electoralLawGuide[locale];
  return {
    title: `${guide.title} | ElectionOpen`,
    description: guide.description,
    alternates: {
      canonical: `/${locale}/electoral-law/`,
      languages: { it: "/it/electoral-law/", en: "/en/electoral-law/" },
    },
  };
}

export default async function ElectoralLawPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const guide = electoralLawGuide[locale];
  const text = messages[locale];

  return (
    <>
      <SiteHeader locale={locale} page="electoral-law/" />
      <main id="content" className="page-shell law-guide">
        <a
          className="law-guide-back law-link"
          href={`/${locale}/#election-law`}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          {guide.back}
        </a>
        <article aria-labelledby="law-guide-title">
          <header className="law-guide-header">
            <h1 id="law-guide-title">{guide.title}</h1>
            <p>{guide.description}</p>
            <div className="law-guide-source">
              <p>
                {guide.publication} ·{" "}
                <time dateTime="2026-10-24">{guide.effective}</time>
              </p>
              <a className="quiet-button" href={electoralLawUrl}>
                {guide.officialText}
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
          </header>
          <dl className="law-guide-stats">
            <div>
              <dt>{text.electionLaw.threshold}</dt>
              <dd>{governabilityThreshold}%</dd>
            </div>
            <div>
              <dt>{text.camera}</dt>
              <dd>+{governabilitySeats.camera}</dd>
            </div>
            <div>
              <dt>{text.senato}</dt>
              <dd>+{governabilitySeats.senato}</dd>
            </div>
          </dl>
          <a
            className="law-link"
            href={methodologyHref(locale, "coalition-scenario")}
          >
            {text.methodology}
          </a>
          {guide.sections.map((section) => (
            <section
              id={section.id}
              className="law-guide-section"
              key={section.id}
            >
              <h2>{section.title}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              <ul className="law-guide-references">
                {section.articles.map((article) => (
                  <li key={article}>
                    <a
                      className="law-link"
                      href={electoralLawArticleUrl(article)}
                    >
                      {guide.article} {article}
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </article>
      </main>
    </>
  );
}
