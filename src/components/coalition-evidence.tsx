import { OutboundLink } from "@/components/outbound-link";
import { type coalitionTotals } from "@/lib/coalition-average";
import { formatDate } from "@/lib/date-format";
import { messages, type Locale } from "@/lib/messages";

export function CoalitionEvidence({
  locale,
  id,
  result,
}: {
  locale: Locale;
  id: string;
  result: ReturnType<typeof coalitionTotals>;
}) {
  const text = messages[locale];
  const it = locale === "it";
  const groups = {
    centreLeft: text.coalitionSides["centre-left"],
    centreRight: text.coalitionSides["centre-right"],
    unassigned: it ? "Non attribuite" : "Unassigned",
  };
  const decimal = new Intl.NumberFormat(text.snapshotDateFormat, {
    maximumFractionDigits: 4,
  });
  const number = new Intl.NumberFormat(text.snapshotDateFormat);
  const heading =
    id === "coalition-latest"
      ? it
        ? "Composizione dell’ultima rilevazione"
        : "Composition of the latest poll"
      : text.coalitionAverage.title;
  return (
    <section id={id} className="methodology-detail">
      <h3>{heading}</h3>
      {id === "coalition-average" && (
        <>
          <p>{text.coalitionAverage.method}</p>
          <p>
            {it
              ? "Ogni scheda riporta una composizione dello scenario di voto pubblicato per quell’istituto. La composizione può variare tra rilevazioni e l’eventuale alleanza elettorale formale va accertata separatamente. La somma delle medie dei partiti è un altro calcolo, poiché ciascuna lista può avere istituti e pesi diversi. I quesiti diretti raccolgono risposte a una domanda distinta. La classificazione per orientamento politico e lo scenario sul premio di governabilità sono presentati nelle relative sezioni."
              : "Each ballot uses the voting scenario published for that pollster. Compositions can vary by survey and any formal electoral alliance requires separate evidence. Adding the party averages is a separate calculation because pollsters and weights can differ by list. Direct coalition polls use a separate question. The political-orientation breakdown and the governability bonus scenario are presented in their own sections."}
          </p>
          <p>
            {it
              ? "Per ogni scheda dividiamo le somme grezze per il totale delle quote riportate e moltiplichiamo per 100. Il peso è il campione totale dichiarato. Il residuo resta nel denominatore e comprende tutte le voci senza attribuzione."
              : "For each ballot we divide the raw sums by the total of the reported shares and multiply by 100. The weight is the declared full sample. All unassigned rows stay in the denominator."}
          </p>
        </>
      )}
      {result.shares ? (
        <p>
          {it ? "Denominatore dei pesi" : "Sum of sample weights"}{" "}
          {number.format(result.sampleSize)}
          {" · "}
          {groups.centreLeft} {decimal.format(result.shares.centreLeft)}%{" · "}
          {groups.centreRight} {decimal.format(result.shares.centreRight)}%
          {" · "}
          {groups.unassigned} {decimal.format(result.shares.unassigned)}%
        </p>
      ) : (
        <p>
          {it ? "Composizione verificata" : "Reviewed compositions"}{" "}
          {result.sources.length}/{result.selectedCount}
        </p>
      )}
      {result.sources.map((poll) => (
        <details key={poll.documentId} className="methodology-detail">
          <summary>
            {poll.pollster} ·{" "}
            {formatDate(text.snapshotDateFormat, poll.publishedAt, {
              dateStyle: "medium",
            })}
          </summary>
          <p>
            {it ? "Rilevazione conclusa il" : "Fieldwork ended"}{" "}
            <time dateTime={poll.fieldworkEnd}>
              {formatDate(text.snapshotDateFormat, poll.fieldworkEnd, {
                dateStyle: "medium",
              })}
            </time>
            {" · "}
            {text.sample} {number.format(poll.sampleSize)}
            {" · "}
            {it
              ? "Totale delle quote originali"
              : "Total of original shares"}{" "}
            {decimal.format(poll.total)}%{" · "}
            <OutboundLink className="law-link" href={poll.source}>
              {it ? "Fonte della composizione" : "Composition source"}
            </OutboundLink>
          </p>
          <p>
            {poll.questionType === "party-vote-in-coalition-scenario"
              ? it
                ? "Quesito di lista in uno scenario esplicito di coalizione."
                : "List-vote question in an explicit coalition scenario."
              : it
                ? "Quesito di lista con attribuzioni ricavate dalla fonte indicata."
                : "List-vote question with groups drawn from the linked source."}
          </p>
          {Object.entries(groups).map(([group, label]) => {
            const lists = poll.lists.filter((list) => list.group === group);
            const share = poll[group as keyof typeof groups];
            return (
              <div key={group} className="methodology-detail">
                <h4>
                  {label} · {decimal.format(share)}%
                </h4>
                {lists.length > 0 && (
                  <ul>
                    {lists.map(({ label, share }) => (
                      <li key={label}>
                        {label} · {decimal.format(share)}%
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </details>
      ))}
    </section>
  );
}
