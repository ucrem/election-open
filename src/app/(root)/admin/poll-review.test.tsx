// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { NationalVoteExtraction } from "@/lib/admin-poll-review";
import { OfficialPollReview } from "./poll-review";

const documentId = 900001;
const pdfSha256 = "a".repeat(64);
const publishedAt = "2026-12-10";
const deposit = {
  documentId,
  title: "Sondaggio di test",
  pollster: "Istituto di test",
  commissioner: "Committente di test",
  publishedAt,
  pdfSha256,
};
const extraction = {
  documentId,
  pdfSha256,
  status: "ready",
  origin: "pdf",
  averagePolicy: "eligible",
  dataVersion: "00000000-0000-4000-8000-000000000001",
  sourcePage: 1,
  question: "Intenzioni di voto",
  poll: {
    ...deposit,
    fieldworkStart: publishedAt,
    fieldworkEnd: publishedAt,
    mode: "CAWI",
    sampleSize: 1000,
    nonExpressedShare: null,
    questionType: "party-vote",
    results: [
      { label: "Lista A", share: 51 },
      { label: "Lista B", share: 49 },
    ],
  },
} satisfies NationalVoteExtraction;

it("shows a coalition blocker and preserves a publication error in the deposit row", async () => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  const archivePoll = vi.fn(async () => ({
    status: "pointer-changed" as const,
  }));
  const sourceUrl = "https://www.sondaggipoliticoelettorali.it/";
  render(
    <OfficialPollReview
      review={{
        checkedAt: null,
        since: null,
        sourceUrl,
        complete: true,
        polls: [],
        deposits: [deposit],
        warnings: [],
        unavailable: [],
      }}
      archive={[]}
      sourceUrl={sourceUrl}
      importPolls={vi.fn()}
      addDraft={vi.fn()}
      decisions={[
        {
          documentId,
          pdfSha256,
          decision: "approved",
          decidedAt: "2026-12-12T10:00:00Z",
        },
      ]}
      sourceLinks={[]}
      extractions={[extraction]}
      extractionJobs={[]}
      archivedDocumentIds={[]}
      archivedScenarioDocumentIds={[]}
      publishedDocumentIds={[]}
      coalitionReviewRequiredIds={[documentId]}
      publishOnline
      decide={vi.fn()}
      archivePoll={archivePoll}
      preparePoll={vi.fn()}
      extractPoll={vi.fn()}
    />,
  );
  const row = within(screen.getByRole("row", { name: /Istituto di test/ }));
  expect(row.getByText("PDF validato")).toBeVisible();
  expect(
    row.getByText("Manca la composizione delle coalizioni."),
  ).toBeVisible();
  fireEvent.click(
    row.getByRole("button", { name: "Apri deposito n. " + documentId }),
  );
  const dialog = within(screen.getByRole("dialog"));
  const source = dialog.getByRole("textbox", {
    name: "Fonte della composizione",
  });
  fireEvent.click(
    dialog.getByRole("button", { name: /Vai alla composizione/ }),
  );
  expect(source).toHaveFocus();
  const publish = dialog.getByRole("button", { name: "Valida e pubblica" });
  fireEvent.click(publish);
  expect(dialog.getByRole("alert")).toHaveTextContent(
    "Inserisci il link HTTPS",
  );
  expect(archivePoll).not.toHaveBeenCalled();

  fireEvent.change(source, {
    target: { value: "https://example.org/composition" },
  });
  const firstList = dialog.getByRole("combobox", { name: "Lista A" });
  fireEvent.change(firstList, { target: { value: "centreLeft" } });
  fireEvent.change(dialog.getByRole("combobox", { name: "Lista B" }), {
    target: { value: "centreRight" },
  });
  fireEvent.click(publish);
  const retryMessage = await dialog.findByText(
    "La versione online è cambiata. Riprova.",
  );
  expect(retryMessage).toBeVisible();
  expect(archivePoll).toHaveBeenCalledWith(
    expect.objectContaining({
      documentId,
      publish: true,
      coalitionComposition: {
        source: "https://example.org/composition",
        centreLeft: ["Lista A"],
        centreRight: ["Lista B"],
      },
    }),
  );
  expect(source).toHaveValue("https://example.org/composition");
  expect(firstList).toHaveValue("centreLeft");

  fireEvent.click(dialog.getByRole("button", { name: "Chiudi deposito" }));
  expect(
    row.getByText("La versione online è cambiata. Riprova."),
  ).toBeVisible();
  expect(
    row.getByText("Manca la composizione delle coalizioni."),
  ).toBeVisible();
});
