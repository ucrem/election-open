import { ChartBar } from "lucide-react";
import type { Locale, Messages } from "@/lib/messages";
import { macroareaLabel } from "@/lib/political-macroareas";
import { methodologyHref } from "@/lib/methodology";
import { pollingWindowStart, type Survey } from "@/lib/party-polling";
import { politicalOrientation } from "@/lib/political-orientation";
import { orientationRegister } from "@/lib/political-orientation-register";

export function PoliticalOrientation({
  locale,
  text,
  polls,
  latest,
}: {
  locale: Locale;
  text: Messages;
  polls: Survey[];
  latest: string;
}) {
  const aggregate = politicalOrientation(polls, latest);
  const percentage = new Intl.NumberFormat(text.snapshotDateFormat, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const period = new Intl.DateTimeFormat(text.snapshotDateFormat, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).formatRange(new Date(pollingWindowStart(latest)), new Date(latest));
  const copy = text.politicalOrientation;

  return (
    <section
      className="seat-panel orientation-panel"
      aria-labelledby="orientation-title"
      data-orientation-version={orientationRegister.methodVersion}
    >
      <header className="orientation-heading">
        <div className="orientation-heading-text">
          <span className="seat-icon" aria-hidden="true">
            <ChartBar size={18} />
          </span>
          <div>
            <h2 id="orientation-title">{copy.title}</h2>
            <p>{copy.description}</p>
          </div>
        </div>
        <a
          className="law-link"
          href={methodologyHref(locale, "political-orientation")}
        >
          {text.methodology}
        </a>
      </header>
      {aggregate ? (
        <>
          <dl className="orientation-shares">
            {aggregate.shares.map(({ id, share }) => (
              <div
                className="orientation-row"
                data-orientation={id}
                data-macroarea={id}
                key={id}
              >
                <dt>
                  <span aria-hidden="true" />
                  {macroareaLabel(id, locale)}
                </dt>
                <dd>
                  <span className="orientation-track" aria-hidden="true">
                    <span style={{ width: `${share}%` }} />
                  </span>
                  <strong>{percentage.format(share / 100)}</strong>
                </dd>
              </div>
            ))}
          </dl>
          <div className="orientation-footer">
            <div>
              <p>
                <strong>
                  {copy.coverage.replace(
                    "{count}",
                    String(aggregate.pollsters.length),
                  )}
                </strong>{" "}
                · {period}
              </p>
              <p>{aggregate.pollsters.join(" · ")}</p>
            </div>
            <p>{copy.unclassifiedNote}</p>
          </div>
        </>
      ) : (
        <p className="orientation-footer">{copy.insufficient}</p>
      )}
    </section>
  );
}
