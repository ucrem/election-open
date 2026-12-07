"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import {
  programScopes,
  programSourceKinds,
  programStatuses,
  programTopics,
  type ProgramRecord,
  type ProgramRevision,
  type ProgramSignal,
} from "@/lib/program-catalog";
import {
  programScopeCopy,
  programStatusCopy,
  programTopicsCopy,
} from "@/lib/program-copy";
import { editProgram } from "./program-actions";

const emptyEvidence: ProgramRecord["sources"][number] = {
  label: "",
  url: "",
  kind: "party",
};

function newRecord(): ProgramRecord {
  return {
    id: "",
    actor: "",
    actorName: "",
    scope: "party",
    contest: "it-next-politics",
    partyIds: [],
    topics: [],
    status: "proposal",
    title: { it: "", en: "" },
    summary: { it: "", en: "" },
    checkedOn: new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/Rome",
    }).format(new Date()),
    sources: [emptyEvidence],
  };
}

export function ProgramEditor({
  revision,
  signal,
}: {
  revision?: ProgramRevision;
  signal?: ProgramSignal;
}) {
  const router = useRouter();
  const [record, setRecord] = useState(
    () =>
      revision?.record ?? {
        ...newRecord(),
        sources: signal
          ? [{ ...emptyEvidence, label: signal.label, url: signal.url }]
          : [emptyEvidence],
      },
  );
  const [partyIds, setPartyIds] = useState(() => record.partyIds.join(", "));
  const [state, dispatch, pending] = useActionState(editProgram, {
    message: "",
  });

  useEffect(() => {
    if (!state.success || !state.id) return;
    if (revision) router.refresh();
    else
      router.replace(
        `/admin/?sezione=programmi&programma=${encodeURIComponent(state.id)}`,
      );
  }, [router, state, revision]);

  function set<Key extends keyof ProgramRecord>(
    field: Key,
    value: ProgramRecord[Key],
  ) {
    setRecord((current) => ({ ...current, [field]: value }));
  }
  function source(
    index: number,
    patch: Partial<ProgramRecord["sources"][number]>,
  ) {
    setRecord((current) => ({
      ...current,
      sources: current.sources.map((item, position) =>
        position === index ? { ...item, ...patch } : item,
      ),
    }));
  }

  return (
    <form action={dispatch} className="admin-program-form">
      <input type="hidden" name="action" value="save" />
      <input type="hidden" name="id" value={record.id} />
      <input type="hidden" name="revision" value={revision?.revision ?? 0} />
      <input
        type="hidden"
        name="record"
        value={JSON.stringify({
          ...record,
          partyIds: partyIds
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean),
          sources: record.sources.map((item) => ({
            ...item,
            detail:
              item.detail?.it || item.detail?.en ? item.detail : undefined,
          })),
        })}
      />
      <div className="admin-program-fields">
        <label>
          ID scheda
          <input
            value={record.id}
            readOnly={Boolean(revision)}
            required
            maxLength={80}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            onChange={(event) => set("id", event.target.value)}
          />
        </label>
        <label>
          Soggetto
          <input
            value={record.actorName}
            required
            maxLength={200}
            onChange={(event) => set("actorName", event.target.value)}
          />
        </label>
        <label>
          ID soggetto
          <input
            value={record.actor}
            required
            maxLength={80}
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            onChange={(event) => set("actor", event.target.value)}
          />
        </label>
        <label>
          ID del registro partiti
          <input
            value={partyIds}
            placeholder="it-ir-29, it-ir-63"
            onChange={(event) => setPartyIds(event.target.value)}
          />
        </label>
        <label>
          Sezione
          <select
            aria-label="Sezione"
            value={record.scope}
            onChange={(event) => {
              const scope = event.target.value as ProgramRecord["scope"];
              setRecord((current) => ({
                ...current,
                scope,
                contest:
                  scope === "archive"
                    ? "it-politics-2022"
                    : scope === "government"
                      ? "it-legislature-19"
                      : "it-next-politics",
              }));
            }}
          >
            {programScopes.map((value) => (
              <option key={value} value={value}>
                {programScopeCopy[value].it}
              </option>
            ))}
          </select>
        </label>
        <label>
          Stato della fonte
          <select
            aria-label="Stato della fonte"
            value={record.status}
            onChange={(event) =>
              set("status", event.target.value as ProgramRecord["status"])
            }
          >
            {programStatuses.map((value) => (
              <option key={value} value={value}>
                {programStatusCopy[value].it}
              </option>
            ))}
          </select>
        </label>
        <label>
          Data del documento
          <input
            type="date"
            value={record.date ?? ""}
            onChange={(event) => set("date", event.target.value || undefined)}
          />
        </label>
        <label>
          Verificato il
          <input
            type="date"
            required
            value={record.checkedOn}
            min={record.date}
            onChange={(event) => set("checkedOn", event.target.value)}
          />
        </label>
        {(["it", "en"] as const).map((lang) => (
          <div className="admin-program-translation" key={lang}>
            <label>
              Titolo {lang.toUpperCase()}
              <input
                value={record.title[lang]}
                required
                maxLength={200}
                onChange={(event) =>
                  set("title", { ...record.title, [lang]: event.target.value })
                }
              />
            </label>
            <label>
              Sintesi {lang.toUpperCase()}
              <textarea
                aria-label={`Sintesi ${lang.toUpperCase()}`}
                value={record.summary[lang]}
                required
                maxLength={1200}
                rows={3}
                onChange={(event) =>
                  set("summary", {
                    ...record.summary,
                    [lang]: event.target.value,
                  })
                }
              />
            </label>
          </div>
        ))}
      </div>
      <fieldset className="admin-program-fieldset">
        <legend>Temi</legend>
        <div className="admin-program-topics">
          {programTopics.map((topic) => (
            <label key={topic}>
              <input
                type="checkbox"
                checked={record.topics.includes(topic)}
                onChange={(event) =>
                  set(
                    "topics",
                    event.target.checked
                      ? [...record.topics, topic]
                      : record.topics.filter((value) => value !== topic),
                  )
                }
              />
              {programTopicsCopy[topic].it}
            </label>
          ))}
        </div>
      </fieldset>
      {record.scope === "coalition" && (
        <fieldset className="admin-program-fieldset">
          <legend>Stato delle adesioni</legend>
          {(record.electoralLinks ?? []).map((item, index) => {
            const change = (patch: Partial<typeof item>) =>
              set(
                "electoralLinks",
                record.electoralLinks?.map((row, position) =>
                  position === index ? { ...row, ...patch } : row,
                ),
              );
            return (
              <div
                className="admin-program-fields admin-program-source"
                key={index}
              >
                <label>
                  Partito
                  <input
                    value={item.actorName}
                    required
                    onChange={(event) =>
                      change({ actorName: event.target.value })
                    }
                  />
                </label>
                <label>
                  Stato IT
                  <input
                    value={item.label.it}
                    required
                    onChange={(event) =>
                      change({
                        label: { ...item.label, it: event.target.value },
                      })
                    }
                  />
                </label>
                <label>
                  Stato EN
                  <input
                    value={item.label.en}
                    required
                    onChange={(event) =>
                      change({
                        label: { ...item.label, en: event.target.value },
                      })
                    }
                  />
                </label>
                <button
                  type="button"
                  className="admin-secondary"
                  onClick={() =>
                    set(
                      "electoralLinks",
                      record.electoralLinks?.filter(
                        (_, position) => position !== index,
                      ),
                    )
                  }
                >
                  Rimuovi adesione
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="admin-secondary"
            onClick={() =>
              set("electoralLinks", [
                ...(record.electoralLinks ?? []),
                { actorName: "", label: { it: "", en: "" } },
              ])
            }
          >
            Aggiungi adesione
          </button>
        </fieldset>
      )}
      <fieldset className="admin-program-fieldset">
        <legend>Fonti originali</legend>
        {record.sources.map((item, index) => (
          <div
            key={index}
            className="admin-program-fields admin-program-source"
          >
            <label>
              Nome fonte
              <input
                value={item.label}
                required
                maxLength={170}
                onChange={(event) =>
                  source(index, { label: event.target.value })
                }
              />
            </label>
            <label>
              URL HTTPS
              <input
                type="url"
                required
                value={item.url}
                onChange={(event) => source(index, { url: event.target.value })}
              />
            </label>
            <label>
              Tipo
              <select
                value={item.kind}
                onChange={(event) =>
                  source(index, {
                    kind: event.target.value as typeof item.kind,
                  })
                }
              >
                {programSourceKinds.map((value) => (
                  <option key={value} value={value}>
                    {value.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Riferimento o pagina
              <input
                value={item.locator ?? ""}
                onChange={(event) =>
                  source(index, { locator: event.target.value || undefined })
                }
              />
            </label>
            <label>
              Data della fonte
              <input
                type="date"
                value={item.date ?? ""}
                onChange={(event) =>
                  source(index, { date: event.target.value || undefined })
                }
              />
            </label>
            {record.sources.length > 1 && (
              <button
                className="admin-secondary"
                type="button"
                onClick={() =>
                  set(
                    "sources",
                    record.sources.filter((_, position) => position !== index),
                  )
                }
              >
                Rimuovi fonte
              </button>
            )}
            {(["it", "en"] as const).map((lang) => (
              <label key={lang}>
                Evidenza {lang.toUpperCase()}
                <textarea
                  rows={2}
                  maxLength={800}
                  value={item.detail?.[lang] ?? ""}
                  onChange={(event) =>
                    source(index, {
                      detail: {
                        it: item.detail?.it ?? "",
                        en: item.detail?.en ?? "",
                        [lang]: event.target.value,
                      },
                    })
                  }
                />
              </label>
            ))}
          </div>
        ))}
        <button
          type="button"
          className="admin-secondary"
          disabled={record.sources.length >= 25}
          onClick={() => set("sources", [...record.sources, emptyEvidence])}
        >
          Aggiungi fonte
        </button>
      </fieldset>
      <button type="submit" className="admin-secondary" disabled={pending}>
        Salva bozza
      </button>
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}
