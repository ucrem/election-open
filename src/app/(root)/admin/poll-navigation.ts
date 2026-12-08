export const pollSourcesHref = "/admin/?sezione=fonti";
export const pollDepositsHref = "/admin/?sezione=fonti&vista=depositi";

export function pollDepositHref(documentId: number) {
  return `${pollDepositsHref}#deposito-${documentId}`;
}

export function pollDepositPdfHref(documentId: number) {
  return `/admin/importazioni/sondaggio-${documentId}.pdf`;
}

export function pollSourceHref(series: string, surveyDate: string) {
  return `${pollSourcesHref}&rilevazione=${encodeURIComponent(`${series}:${surveyDate}`)}`;
}
