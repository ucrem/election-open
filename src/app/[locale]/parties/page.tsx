import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PartyDirectory } from "@/components/party-directory";
import { SiteHeader } from "@/components/site-header";
import { isLocale, messages } from "@/lib/messages";
import { getPartyDetails } from "@/lib/party-details";
import { nationalPolling, partyPolling } from "@/lib/party-polling";
import { partyProfiles, partySymbol } from "@/lib/party-profiles";
import { partyRegister, partyRegisterPath } from "@/lib/party-register";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const text = messages[locale];
  return {
    title: `${text.registeredParties} | ElectionOpen`,
    description: text.partyDirectoryDescription,
    alternates: {
      canonical: `/${locale}/parties/`,
      languages: { it: "/it/parties/", en: "/en/parties/" },
    },
  };
}

export default async function PartiesPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const pollsById = new Map(
    nationalPolling.polls.map((poll) => [poll.documentId, poll]),
  );
  const entries = partyRegister.parties.map((party) => {
    const profile = partyProfiles[party.id];
    const poll = partyPolling.get(party.id);
    return {
      ...party,
      displayName: profile?.name ?? party.name,
      ...partySymbol(party.id, party.statuteUrl),
      details: getPartyDetails(party.id, party.statuteUrl),
      poll: poll && {
        ...poll,
        sources: poll.current.documents.flatMap((id) => {
          const item = pollsById.get(id);
          const result = item?.results.find(
            ({ partyId }) => partyId === party.id,
          );
          return item && result
            ? [
                {
                  documentId: item.documentId,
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
      <SiteHeader locale={locale} page="parties/" />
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
