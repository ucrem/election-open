import { Scale } from "lucide-react";
import { italianElectoralLaw } from "@/lib/italian-electoral-law";
import {
  ballotLeader,
  governabilitySeats,
  governabilityThreshold,
  governabilityWinner,
} from "@/lib/governability";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";

export function ElectionLawCard({
  locale,
  text,
  results,
}: {
  locale: Locale;
  text: Messages;
  results: { id: string; share: number }[];
}) {
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/Rome",
  });
  const active = today >= italianElectoralLaw.effectiveFrom;
  const leader = ballotLeader(results);
  const eligible = active && governabilityWinner(results, results);
  const copy = text.electionLaw;

  return (
    <section
      id="election-law"
      className="seat-panel law-panel"
      aria-labelledby="election-law-title"
    >
      <div className="rail-header seat-header">
        <span className="seat-icon">
          <Scale size={19} aria-hidden="true" />
        </span>
        <div>
          <h2 id="election-law-title">
            <a className="law-link" href={`/${locale}/electoral-law/`}>
              {copy.title}
            </a>
          </h2>
          <p>
            {text.homePolling.bonusBasis}{" "}
            <a
              className="law-link"
              href={methodologyHref(locale, "coalition-scenario")}
            >
              {text.methodology}
            </a>
          </p>
        </div>
      </div>
      <div className="law-bonus">
        <div className="law-bonus-heading">
          <h3>{copy.bonus}</h3>
          <span>
            {governabilityThreshold}% · {copy.threshold}
          </span>
        </div>
        <p className="law-bonus-status" data-eligible={Boolean(eligible)}>
          {eligible
            ? copy.qualifies
            : leader && active
              ? copy.doesNotQualify
              : copy.undetermined}
        </p>
        {eligible && (
          <>
            <dl>
              <div>
                <dt>{text.camera}</dt>
                <dd>+{governabilitySeats.camera}</dd>
              </div>
              <div>
                <dt>{text.senato}</dt>
                <dd>+{governabilitySeats.senato}</dd>
              </div>
            </dl>
            <p>{copy.caps}</p>
          </>
        )}
        <p>{copy.assumption}</p>
        <p>{copy.rule}</p>
      </div>
    </section>
  );
}
