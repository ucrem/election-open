import { Globe2 } from "lucide-react";
import { JsonLd } from "@/components/json-ld";
import { locales, messages, type Locale } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import type { SitePage } from "@/lib/seo";
import { breadcrumbSchema } from "@/lib/structured-data";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader({
  locale,
  page = "",
  latestPoll = false,
}: {
  locale: Locale;
  page?: SitePage;
  latestPoll?: boolean;
}) {
  const text = messages[locale];
  const home = `/${locale}/`;
  const navBase = page ? home : "";
  const suffix = latestPoll ? "latest-poll/" : page ? `${page}/` : "";

  return (
    <>
      {page && <JsonLd value={breadcrumbSchema(locale, page)} />}
      <a className="skip-link" href="#content">
        {text.skip}
      </a>
      <header className="site-header">
        <div className="site-header-inner page-shell">
          <a className="brand" href={home} aria-label="ElectionOpen">
            <span className="brand-icon" aria-hidden="true">
              <svg width="25" height="25" viewBox="0 0 28 28" fill="none">
                <path
                  d="M7 16.25H6a2.5 2.5 0 0 0-2.5 2.5V22a2 2 0 0 0 2 2h17a2 2 0 0 0 2-2v-3.25a2.5 2.5 0 0 0-2.5-2.5h-1"
                  fill="var(--brand-tray)"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="M9 19h10"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <g transform="rotate(-13 14 10.5)">
                  <rect
                    x="8.5"
                    y="4.25"
                    width="11"
                    height="12.5"
                    rx="2.25"
                    fill="var(--brand-ballot)"
                  />
                  <path
                    d="m11.6 10.6 1.6 1.6 3.3-3.45"
                    stroke="var(--brand-check)"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              </svg>
            </span>
            <span>
              Election<span className="brand-accent">Open</span>
            </span>
          </a>
          <nav className="main-nav" aria-label={text.mainNav}>
            <a href={`${navBase}#overview`}>{text.overview}</a>
            <a
              href={`${home}parties/`}
              aria-current={page === "parties" ? "page" : undefined}
            >
              {text.parties}
            </a>
            <a
              href={`${home}polls/`}
              aria-current={page === "polls" ? "page" : undefined}
            >
              {text.polls}
            </a>
            <a
              href={`${home}programs/`}
              aria-current={page === "programs" ? "page" : undefined}
            >
              {locale === "it" ? "Programmi" : "Programs"}
            </a>
            <a
              href={methodologyHref(locale)}
              aria-current={page === "methodology" ? "page" : undefined}
            >
              {text.methodology}
            </a>
            <a
              href={`${home}changelog/`}
              aria-current={page === "changelog" ? "page" : undefined}
            >
              Changelog
            </a>
          </nav>
          <div className="header-preferences">
            <ThemeToggle light={text.themeLight} dark={text.themeDark} />
            <div
              className="language-control"
              role="group"
              aria-label={text.language}
            >
              <Globe2 size={16} aria-hidden="true" />
              {locales.map((language) => (
                <a
                  key={language}
                  href={`/${language}/${suffix}`}
                  lang={language}
                  hrefLang={language}
                  aria-label={language === "it" ? "Italiano" : "English"}
                  aria-current={language === locale ? "page" : undefined}
                >
                  {language.toUpperCase()}
                </a>
              ))}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
