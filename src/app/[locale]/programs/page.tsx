import { Download } from "lucide-react";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/json-ld";
import { OutboundLink } from "@/components/outbound-link";
import {
  ProgramExplorer,
  type ProgramSubject,
} from "@/components/program-explorer";
import { SiteHeader } from "@/components/site-header";
import { ballotOptionId, electoralLists } from "@/lib/electoral-lists";
import { formatDate } from "@/lib/date-format";
import { isLocale } from "@/lib/messages";
import {
  hasDocumentedPartyActivity,
  partyActivityCheckedOn,
  partyActivityPath,
} from "@/lib/party-activity";
import {
  groupByPartyAlignment,
  type PartyAlignmentGroup,
} from "@/lib/party-alignment";
import { getPartyAlignment } from "@/lib/party-details";
import { partyProfiles, partySymbol } from "@/lib/party-profiles";
import { partyRegister } from "@/lib/party-register";
import { partyPolling, currentPollCutoff } from "@/lib/party-polling";
import { publicProgramReview } from "@/lib/program-document-review";
import { programActorKey, programCatalogPath } from "@/lib/program-catalog";
import { readProgramCatalog } from "@/lib/program-catalog-server";
import { programCopy } from "@/lib/program-copy";
import { pageMetadata } from "@/lib/seo";
import { sitePolling } from "@/lib/site-polling";
import { datasetSchema } from "@/lib/structured-data";
import "./programs.css";

type Props = { params: Promise<{ locale: string }> };

const coalitionAlignments = new Map<string, PartyAlignmentGroup>([
  ["centrosinistra", "left"],
  ["il-centro", "centre"],
  ["centrodestra", "right"],
]);

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, "programs");
}

export default async function ProgramsPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [catalog, polling] = await Promise.all([
    readProgramCatalog(),
    process.env.VERCEL_ENV === "preview" ? undefined : sitePolling(),
  ]);
  const records = catalog.records.map((record) => ({
    ...record,
    documentReview: publicProgramReview(record),
  }));
  const lastChecked = records.reduce(
    (latest, { checkedOn }) => (checkedOn > latest ? checkedOn : latest),
    "",
  );
  const { averages, latest } = polling?.analytics ?? {
    averages: partyPolling,
    latest: currentPollCutoff,
  };
  const parties = new Map<string, ProgramSubject>();
  for (const { id, name, statuteUrl } of partyRegister.parties) {
    if (!hasDocumentedPartyActivity(id)) continue;
    const alignment = getPartyAlignment(id);
    parties.set(id, {
      id,
      name: (partyProfiles[id]?.name ?? name).replaceAll("'", "’"),
      group:
        alignment && !alignment.historical
          ? groupByPartyAlignment[alignment.position]
          : "unknown",
      logo: partySymbol(id, statuteUrl).logo,
      share: averages.get(id)?.current.share,
      partyIds: [id],
    });
  }
  const coalitions = new Map<string, ProgramSubject>();
  for (const record of records) {
    if (record.scope === "coalition") {
      coalitions.set(record.actor, {
        id: record.actor,
        name: record.actorName,
        group: coalitionAlignments.get(record.actor) ?? "unknown",
        partyIds: [],
      });
    }
    if (record.scope !== "party") continue;
    const id = programActorKey(record);
    if (parties.has(id)) continue;
    const groups = new Set(
      record.partyIds.map(
        (partyId) => parties.get(partyId)?.group ?? "unknown",
      ),
    );
    const option = ballotOptionId(
      {
        label: record.actorName,
      },
      latest,
    );
    const list = option ? electoralLists[option] : undefined;
    parties.set(id, {
      id,
      name: record.actorName,
      group: groups.size === 1 ? ([...groups][0] ?? "unknown") : "unknown",
      logo: list?.logo,
      share: option ? averages.get(option)?.current.share : undefined,
      partyIds: record.partyIds,
    });
  }
  const copy = programCopy[locale];
  return (
    <>
      <SiteHeader locale={locale} page="programs" />
      <JsonLd
        value={datasetSchema({
          locale,
          page: "programs",
          name:
            locale === "it"
              ? "Catalogo dei programmi elettorali italiani"
              : "Catalogue of Italian election programmes",
          description: copy.subtitle,
          download: programCatalogPath,
        })}
      />
      <main id="content" className="page-shell programs-page">
        <header className="program-hero italy-banner">
          <div>
            <p className="program-kicker">
              <span className="italy-flag" aria-hidden="true" />
              {copy.italy}
            </p>
            <h1>{copy.title}</h1>
            <p className="program-intro">{copy.subtitle}</p>
            {lastChecked && (
              <p className="program-intro">
                {copy.catalogChecked}{" "}
                <time dateTime={lastChecked}>
                  {formatDate(locale, lastChecked, { dateStyle: "long" })}
                </time>
              </p>
            )}
          </div>
        </header>
        <ProgramExplorer
          locale={locale}
          records={records}
          parties={[...parties.values()]}
          coalitions={[...coalitions.values()]}
        />
        <footer className="program-resources">
          <details className="program-methodology" id="program-methodology">
            <summary>{copy.reading}</summary>
            <p>{copy.methodology}</p>
            <p>
              {copy.activityChecked}{" "}
              <time dateTime={partyActivityCheckedOn}>
                {formatDate(locale, partyActivityCheckedOn, {
                  dateStyle: "long",
                })}
              </time>
            </p>
            <p>
              <a className="law-link" href={partyActivityPath}>
                {copy.activitySources}
              </a>
            </p>
            <p>
              <OutboundLink
                className="law-link"
                href="https://dait.interno.gov.it/elezioni/trasparenza/elezioni-politiche-2022"
              >
                {copy.officialArchive}
              </OutboundLink>
            </p>
          </details>
          <a className="quiet-button" href={programCatalogPath} download>
            <Download size={16} aria-hidden="true" /> {copy.download}
          </a>
        </footer>
      </main>
    </>
  );
}
