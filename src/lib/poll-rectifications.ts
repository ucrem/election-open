import ledger from "../../public/data/v1/it/poll-rectifications.json";

const fieldworkEnd = new Map(
  ledger.corrections.map((entry) => [entry.documentId, entry]),
);

type DatedPoll = {
  documentId: number;
  fieldworkEnd: string;
};

export function applyPollRectifications<Poll extends DatedPoll>(polls: Poll[]) {
  return polls.map((poll) => {
    const correction = fieldworkEnd.get(poll.documentId);
    return correction && poll.fieldworkEnd === correction.previousValue
      ? { ...poll, fieldworkEnd: correction.value }
      : poll;
  });
}
