import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PartyDirectory } from "@/components/party-directory";
import { SiteHeader } from "@/components/site-header";
import { isLocale, messages } from "@/lib/messages";
import { hasDocumentedPartyActivity } from "@/lib/party-activity";
import { getPartyDetails } from "@/lib/party-details";
import { ballotOptionId } from "@/lib/electoral-lists";
import { partyProfiles, partySymbol } from "@/lib/party-profiles";
import { partyRegister, partyRegisterPath } from "@/lib/party-register";
import { pageMetadata } from "@/lib/seo";
import { sitePolling } from "@/lib/site-polling";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return pageMetadata(locale, "parties");
}

export default async function PartiesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const {
    current: nationalPolling,
    analytics: { averages: partyPolling },
  } = await sitePolling();
  const pollsById = new Map(
    nationalPolling.polls.map((poll) => [poll.documentId, poll]),
  );
  const entries = partyRegister.parties.map((party) => {
    const profile = partyProfiles[party.id];
    const poll = partyPolling.get(party.id);
    return {
      ...party,
      active: hasDocumentedPartyActivity(party.id),
      displayName: profile?.name ?? party.name,
      ...partySymbol(party.id, party.statuteUrl),
      details: getPartyDetails(party.id, party.statuteUrl),
      poll: poll && {
        ...poll,
        sources: poll.current.documents.flatMap((id) => {
          const item = pollsById.get(id);
          const result = item?.results.find(
            (row) => ballotOptionId(row, item.fieldworkEnd) === party.id,
          );
          return item && result
            ? [
                {
                  documentId: item.documentId,
                  depositId: item.sourcePublication
                    ? item.sourcePublication.depositId
                    : item.documentId,
                  pollster: item.pollster,
                  publishedAt: item.publishedAt,
                  publicationUrl: item.publicationUrl,
                  share: result.share,
                },
              ]
            : [];
        }),
      },
    };
  });
  entries.sort(
    (a, b) =>
      (b.poll?.current.share ?? -1) - (a.poll?.current.share ?? -1) ||
      a.displayName.localeCompare(b.displayName, "it"),
  );

  return (
    <>
      <SiteHeader locale={locale} page="parties" />
      <main id="content" className="page-shell">
        <PartyDirectory
          locale={locale}
          entries={entries}
          source={partyRegister.source}
          pollArchive={nationalPolling.sourceUrl}
          downloadPath={partyRegisterPath}
          text={messages[locale]}
        />
      </main>
    </>
  );
}
