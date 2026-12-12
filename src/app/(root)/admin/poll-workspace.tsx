"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowUpRight,
  ChartNoAxesCombined,
  ClipboardList,
  FileCheck2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { OutboundLink } from "@/components/outbound-link";
import type {
  AdminPollData,
  PollArchiveRequest,
  PollArchiveResult,
  PollDecisionChange,
  PollDocument,
  PollPreparation,
} from "@/lib/admin-poll-review";
import type { Survey } from "@/lib/party-polling";
import { pollDepositsHref } from "./poll-navigation";
import {
  averageLabels,
  OfficialPollReview,
  ScenarioResults,
} from "./poll-review";

const endpoint = "/admin/api/sondaggi/";
const localDate = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const newestFirst = (a: Survey, b: Survey) =>
  b.publishedAt.localeCompare(a.publishedAt) || b.documentId - a.documentId;

async function requestPollData(
  options?: RequestInit,
): Promise<AdminPollData & { importQueued?: boolean }> {
  const response = await fetch(endpoint, { ...options, cache: "no-store" });
  if (!response.ok)
    throw new Error(
      response.status === 403 ? "unauthorized" : "polls_unavailable",
    );
  return response.json();
}

function PollList({
  polls,
  averageStatus,
}: {
  polls: Survey[];
  averageStatus?: Map<number, string>;
}) {
  return (
    <ul className="admin-poll-list">
      {polls.map((poll) => (
        <li key={poll.documentId}>
          <div>
            <strong>{poll.pollster}</strong>
            <p>
              {poll.title} · deposito {poll.documentId}
            </p>
            {averageStatus?.has(poll.documentId) && (
              <span className="admin-import-meta">
                {averageStatus.get(poll.documentId)}
              </span>
            )}
          </div>
          <time dateTime={poll.publishedAt}>
            {localDate.format(new Date(poll.publishedAt))}
          </time>
          {poll.publicationUrl && (
            <OutboundLink
              className="admin-poll-source"
              href={poll.publicationUrl}
              aria-label={`Fonte per ${poll.title}`}
            >
              Fonte <ArrowUpRight size={15} aria-hidden="true" />
            </OutboundLink>
          )}
        </li>
      ))}
    </ul>
  );
}

function AdminOverview({
  data,
  archive,
}: {
  data: AdminPollData;
  archive: Survey[];
}) {
  const { current, review } = data;
  const recent = current.polls.toSorted(newestFirst).slice(0, 5);
  const institutes = new Set(archive.map((poll) => poll.pollster)).size;
  const handled = new Set([
    ...data.decisions.map(({ documentId }) => documentId),
    ...data.sourceLinks
      .filter(({ state }) => state !== "incomplete")
      .map(({ documentId }) => documentId),
  ]);
  const pending =
    review?.deposits.filter(({ documentId }) => !handled.has(documentId))
      .length ?? 0;
  return (
    <>
      <dl className="admin-metrics">
        <div>
          <dt>
            <ClipboardList size={17} aria-hidden="true" /> Rilevazioni in
            archivio
          </dt>
          <dd>{archive.length.toLocaleString("it-IT")}</dd>
        </div>
        <div>
          <dt>
            <ChartNoAxesCombined size={17} aria-hidden="true" /> Istituti
          </dt>
          <dd>{institutes.toLocaleString("it-IT")}</dd>
        </div>
        <div>
          <dt>
            <FileCheck2 size={17} aria-hidden="true" /> Dati acquisiti il
          </dt>
          <dd>
            <time dateTime={current.retrievedOn}>
              {localDate.format(new Date(current.retrievedOn))}
            </time>
          </dd>
        </div>
      </dl>
      <section className="admin-catalog" aria-labelledby="admin-work-inbox">
        <div className="admin-catalog-heading">
          <div>
            <h2 id="admin-work-inbox">Depositi da verificare</h2>
            <p>
              {pending === 0
                ? "Nessun deposito da verificare."
                : pending === 1
                  ? "Un deposito in attesa di verifica."
                  : `${pending} depositi in attesa di verifica.`}
            </p>
          </div>
          <Link href={pollDepositsHref} className="admin-secondary">
            Apri depositi <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </section>
      <section className="admin-catalog" aria-labelledby="admin-recent-title">
        <div className="admin-catalog-heading">
          <div>
            <h2 id="admin-recent-title">Ultime rilevazioni</h2>
            <p>Sondaggi nazionali presenti nell’archivio ElectionOpen.</p>
          </div>
          <a
            className="admin-secondary"
            href="/admin/importazioni/attuali.json/"
            download
          >
            <ArrowDownToLine size={16} aria-hidden="true" /> Scarica dataset
          </a>
        </div>
        <PollList polls={recent} />
      </section>
    </>
  );
}

function AdminHistory({
  archive,
  data,
}: {
  archive: Survey[];
  data: AdminPollData;
}) {
  const archived = new Set(data.archivedDocumentIds);
  const averageStatus = new Map(
    data.extractions.flatMap((entry) =>
      entry.status === "ready" && archived.has(entry.documentId)
        ? [[entry.documentId, averageLabels[entry.averagePolicy]]]
        : [],
    ),
  );
  return (
    <>
      {data.scenarioArchive.length > 0 && (
        <section
          className="admin-catalog"
          aria-labelledby="admin-scenario-history-title"
        >
          <div className="admin-catalog-heading">
            <div>
              <h2 id="admin-scenario-history-title">Scenari di voto</h2>
              <p>
                {data.scenarioArchive.length.toLocaleString("it-IT")} depositi
                con scenari fuori dalle medie.
              </p>
            </div>
            <a
              className="admin-secondary"
              href="/admin/importazioni/scenari.json/"
              download
            >
              <ArrowDownToLine size={16} aria-hidden="true" /> Scarica gli
              scenari
            </a>
          </div>
          {data.scenarioArchive.map(
            ({ title, pollster, publishedAt, extraction }) => (
              <details
                className="admin-review-issues"
                key={extraction.documentId}
              >
                <summary>
                  {pollster} · #{extraction.documentId} · {title}
                </summary>
                {publishedAt && (
                  <time dateTime={publishedAt}>
                    {localDate.format(new Date(publishedAt))}
                  </time>
                )}
                <ScenarioResults
                  extraction={extraction}
                  pdf={`/admin/importazioni/sondaggio-${extraction.documentId}.pdf`}
                />
              </details>
            ),
          )}
        </section>
      )}
      <section className="admin-catalog" aria-labelledby="admin-history-title">
        <div className="admin-catalog-heading">
          <div>
            <h2 id="admin-history-title">Storico locale</h2>
            <p>
              {archive.length.toLocaleString("it-IT")} rilevazioni nazionali per
              numero di deposito.
            </p>
          </div>
          <a
            className="admin-secondary"
            href="/admin/importazioni/storico.json/"
            download
          >
            <ArrowDownToLine size={16} aria-hidden="true" /> Scarica file
            storico
          </a>
        </div>
        <PollList polls={archive} averageStatus={averageStatus} />
      </section>
    </>
  );
}

export function AdminPollWorkspace({
  section,
  initialData,
}: {
  section: "panoramica" | "storico" | "depositi";
  initialData: AdminPollData;
}) {
  const [data, setData] = useState(initialData);
  const router = useRouter();
  const activeRequest = useRef<AbortController | null>(null);
  const pendingExtraction = data.extractionJobs.some(
    ({ status }) => status === "queued" || status === "running",
  );

  useEffect(() => {
    const request = new AbortController();
    activeRequest.current = request;
    void requestPollData({ signal: request.signal })
      .then((result) => {
        if (!request.signal.aborted) setData(result);
      })
      .catch(() => {
        // Initial data came from the same authorized database read.
      });
    return () => request.abort();
  }, []);

  useEffect(() => {
    if (!pendingExtraction) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      const request = new AbortController();
      activeRequest.current?.abort();
      activeRequest.current = request;
      try {
        const result = await requestPollData({ signal: request.signal });
        if (active && !request.signal.aborted) setData(result);
      } catch {
        // Keep the last known state while the local worker or database reconnects.
      } finally {
        if (active) timer = setTimeout(refresh, 1500);
      }
    };
    timer = setTimeout(refresh, 1500);
    return () => {
      active = false;
      clearTimeout(timer);
      activeRequest.current?.abort();
    };
  }, [pendingExtraction]);

  function applyMutation(result: AdminPollData) {
    activeRequest.current?.abort();
    setData(result);
  }

  async function importPolls() {
    activeRequest.current?.abort();
    const known = new Set(
      data.review?.deposits.map(
        ({ documentId, pdfSha256 }) => `${documentId}:${pdfSha256}`,
      ),
    );
    let result = await requestPollData({ method: "POST" });
    if (result.importQueued) {
      const previous = result.review?.checkedAt;
      let updated = false;
      for (let attempt = 0; attempt < 60 && !updated; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 3_000));
        result = await requestPollData();
        updated = result.review?.checkedAt !== previous;
      }
      if (!updated) {
        applyMutation(result);
        return {
          notice: "Controllo avviato. Aggiorna la pagina per vedere l’esito.",
        };
      }
    }
    applyMutation(result);
    const deposits =
      result.review?.deposits.filter(
        ({ documentId, pdfSha256 }) => !known.has(`${documentId}:${pdfSha256}`),
      ) ?? [];
    const added = deposits.length;
    const status =
      added === 1
        ? "1 nuovo PDF acquisito."
        : added > 1
          ? `${added} nuovi PDF acquisiti.`
          : "Nessun nuovo PDF dai depositi controllati.";
    const newest = deposits.toSorted(
      (a, b) =>
        (b.importedAt ?? "").localeCompare(a.importedAt ?? "") ||
        (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") ||
        b.documentId - a.documentId,
    )[0];
    return {
      notice: result.review?.complete
        ? status
        : `${status} Il controllo dell’archivio è parziale.`,
      pollKind: newest && (newest.pollKind ?? "unclassified"),
    };
  }

  async function addDraft(form: FormData) {
    activeRequest.current?.abort();
    const response = await fetch(`${endpoint}bozze/`, {
      method: "POST",
      body: form,
      cache: "no-store",
    });
    if (!response.ok) {
      const errors: Record<number, string> = {
        400: "invalid",
        409: "duplicate",
        413: "size",
        415: "pdf",
      };
      throw new Error(errors[response.status] ?? "unavailable");
    }
    const result: AdminPollData = await response.json();
    applyMutation(result);
    const id = Number(form.get("documentId"));
    return (
      result.review?.deposits.find(({ documentId }) => documentId === id)
        ?.pollKind ?? "unclassified"
    );
  }

  async function decide(change: PollDecisionChange) {
    activeRequest.current?.abort();
    const response = await fetch(endpoint, {
      method: "PATCH",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(change),
    });
    if (response.status === 409) {
      applyMutation(await response.json());
      throw new Error("decision_changed");
    }
    if (!response.ok) throw new Error("decision_unavailable");
    applyMutation(await response.json());
  }

  async function updatePoll(
    method: "POST" | "PUT" | "PATCH",
    input: PollArchiveRequest | PollPreparation,
  ) {
    activeRequest.current?.abort();
    const response = await fetch(`${endpoint}dati/`, {
      method,
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const result = await response.json();
    if (result.workspace) applyMutation(result.workspace);
    return result;
  }

  async function archivePoll(
    input: PollArchiveRequest,
  ): Promise<PollArchiveResult> {
    const result = await updatePoll("POST", input);
    if (result.status === "published") router.refresh();
    return result;
  }

  async function preparePoll(input: PollPreparation) {
    const result = await updatePoll("PUT", input);
    if (result.status !== "prepared") throw new Error(result.status);
  }

  async function extractPoll(input: PollDocument) {
    const result = await updatePoll("PATCH", input);
    if (result.status !== "queued" && result.status !== "unchanged")
      throw new Error(result.status);
  }

  const archive = data.archive.polls.toSorted(newestFirst);

  if (section === "panoramica")
    return <AdminOverview data={data} archive={archive} />;
  if (section === "storico")
    return <AdminHistory archive={archive} data={data} />;
  return (
    <OfficialPollReview
      review={data.review}
      archive={archive}
      sourceUrl={data.current.sourceUrl}
      importPolls={importPolls}
      addDraft={addDraft}
      decisions={data.decisions}
      sourceLinks={data.sourceLinks}
      extractions={data.extractions}
      extractionJobs={data.extractionJobs}
      archivedDocumentIds={data.archivedDocumentIds}
      archivedScenarioDocumentIds={data.archivedScenarioDocumentIds}
      publishOnline={data.publishOnline}
      publishedDocumentIds={data.publishedDocumentIds}
      coalitionReviewRequiredIds={data.coalitionReviewRequiredIds}
      decide={decide}
      archivePoll={archivePoll}
      preparePoll={preparePoll}
      extractPoll={extractPoll}
    />
  );
}
