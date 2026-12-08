import partyActivity from "../../public/data/v1/it/party-activity.json";

const activeParties = new Set(Object.keys(partyActivity.evidence));

export function hasDocumentedPartyActivity(id: string) {
  return activeParties.has(id);
}

export const partyActivityPath = "/data/v1/it/party-activity.json";
export const partyActivityCheckedOn = partyActivity.checkedOn;
