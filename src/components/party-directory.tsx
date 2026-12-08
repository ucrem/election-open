"use client";

import { Archive, ArrowDownToLine, ChevronRight, Search } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { OutboundLink } from "@/components/outbound-link";
import {
  partyAlignmentLabel,
  PartyDrawer,
  PartyMark,
  type PartyEntry,
} from "@/components/party-drawer";
import { formatDate } from "@/lib/date-format";
import type { Locale, Messages } from "@/lib/messages";
import { methodologyHref } from "@/lib/methodology";
import {
  groupByPartyAlignment,
  partyAlignmentGroups,
  type PartyAlignmentGroup,
} from "@/lib/party-alignment";
import type { PartyRegister } from "@/lib/party-register";

function searchKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function subscribeToPartyLink(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

function readPartyLink() {
  return window.location.hash;
}

function partyLink(id: string) {
  return `#party=${id}`;
}

export function PartyDirectory({
  locale,
  entries,
  source,
  pollArchive,
  downloadPath,
  text,
}: {
  locale: Locale;
  entries: PartyEntry[];
  source: PartyRegister["source"];
  pollArchive: string;
  downloadPath: string;
  text: Messages;
}) {
  const [query, setQuery] = useState("");
  const [pollingOnly, setPollingOnly] = useState(false);
  const hash = useSyncExternalStore(
    subscribeToPartyLink,
    readPartyLink,
    () => "",
  );
  const selected = entries.find((party) => partyLink(party.id) === hash);
  const drawer = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const archive = useRef<HTMLDetailsElement>(null);
  const previousSelection = useRef<PartyEntry | undefined>(undefined);
  const term = searchKey(query);
  const active = entries.filter((entry) => entry.active);
  const archived = entries
    .filter((entry) => !entry.active)
    .sort((a, b) => a.displayName.localeCompare(b.displayName, locale));
  const visible = active.filter(
    ({ name, displayName, poll }) =>
      (!pollingOnly || !!poll) &&
      (searchKey(name).includes(term) || searchKey(displayName).includes(term)),
  );
  const grouped: Record<PartyAlignmentGroup, PartyEntry[]> = {
    left: [],
    right: [],
    centre: [],
    "cross-spectrum": [],
    unknown: [],
  };
  for (const party of visible) {
    const alignment = party.details.alignment?.position;
    grouped[alignment ? groupByPartyAlignment[alignment] : "unknown"].push(
      party,
    );
  }
  const visibleGroups = partyAlignmentGroups.filter(
    (group) => grouped[group].length > 0,
  );
  const date = formatDate(text.snapshotDateFormat, source.retrievedOn, {
    dateStyle: "medium",
  });

  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog) return;
    const previous = previousSelection.current;
    previousSelection.current = selected;
    if (selected) {
      if (!selected.active && archive.current) archive.current.open = true;
      if (!dialog.open) {
        dialog.showModal();
        closeButton.current?.focus();
      }
      return;
    }
    if (!previous) return;
    if (dialog.open) dialog.close();
    const button = trigger.current;
    trigger.current = null;
    const fallback = previous.active
      ? search.current
      : archive.current?.querySelector("summary");
    const frame = requestAnimationFrame(() => {
      if (button?.isConnected) button.focus();
      else fallback?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [selected]);

  function openParty(id: string, button: HTMLButtonElement) {
    trigger.current = button;
    window.history.pushState(
      { ...window.history.state, electionOpenParty: id },
      "",
      partyLink(id),
    );
    window.dispatchEvent(new Event("hashchange"));
  }

  function closeParty() {
    if (selected && window.location.hash === partyLink(selected.id)) {
      if (window.history.state?.electionOpenParty === selected.id) {
        window.history.back();
      } else {
        const url = new URL(window.location.href);
        url.hash = "";
        window.history.replaceState(window.history.state, "", url);
        window.dispatchEvent(new Event("hashchange"));
      }
    }
  }

  function renderCards(parties: PartyEntry[]) {
    return (
      <ul className="party-directory-list">
        {parties.map((party) => {
          const alignment = party.details.alignment;
          return (
            <li key={party.id}>
              <button
                type="button"
                className="list-tile directory-party"
                data-alignment={alignment?.position}
                aria-haspopup="dialog"
                onClick={(event) => openParty(party.id, event.currentTarget)}
              >
                <PartyMark party={party} text={text} />
                <span className="directory-party-name">
                  <strong>{party.displayName}</strong>
                  {alignment && (
                    <span>{partyAlignmentLabel(alignment, text)}</span>
                  )}
                </span>
                <ChevronRight
                  className="directory-party-arrow"
                  size={16}
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section
      id="parties"
      className="party-directory"
      aria-labelledby="party-directory-title"
    >
      <header className="party-directory-head">
        <div className="party-directory-intro">
          <p className="party-register-scope">
            <span className="italy-flag" aria-hidden="true" />
            {text.registerScope}
          </p>
          <div className="election-title">
            <h1 id="party-directory-title">{text.registeredParties}</h1>
          </div>
          <p className="text-sm text-muted">{text.partyDirectoryActive}</p>
          <p className="party-directory-date">
            <OutboundLink href={source.url}>{text.partySource}</OutboundLink>
            <a className="law-link" href={methodologyHref(locale, "sources")}>
              {text.methodology}
            </a>
            <span aria-hidden="true">·</span>
            <span>
              {text.partyRetrieved}{" "}
              <time dateTime={source.retrievedOn}>{date}</time>
            </span>
          </p>
          {archived.length > 0 && (
            <a
              className="quiet-button justify-self-start"
              href="#party-archive"
              onClick={() => {
                if (archive.current) archive.current.open = true;
              }}
            >
              <Archive size={16} aria-hidden="true" />
              {text.partyArchiveTitle}
            </a>
          )}
        </div>
        {visibleGroups.length > 0 && (
          <nav
            className="party-directory-overview"
            aria-labelledby="party-directory-overview-title"
          >
            <h2 id="party-directory-overview-title">
              {text.partyDirectoryOverview}
            </h2>
            <div className="party-overview-bar" aria-hidden="true">
              {visibleGroups.map((group) => (
                <span
                  key={group}
                  data-group={group}
                  style={{ flexGrow: grouped[group].length }}
                />
              ))}
            </div>
            <ul className="party-overview-links">
              {visibleGroups.map((group) => (
                <li key={group}>
                  <a href={`#party-group-${group}`} data-group={group}>
                    <span className="party-group-dot" aria-hidden="true" />
                    {group === "unknown"
                      ? text.partyDirectoryUnknownShort
                      : text.partyAlignment[group]}
                    <strong>{grouped[group].length}</strong>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>
      <div className="party-directory-toolbar">
        <label className="party-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">{text.searchParties}</span>
          <input
            ref={search}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={text.searchParties}
          />
        </label>
        <label className="party-poll-filter">
          <input
            type="checkbox"
            checked={pollingOnly}
            onChange={(event) => setPollingOnly(event.target.checked)}
          />
          {text.partyPollingFilter}
        </label>
        <div className="party-directory-actions">
          <span className="directory-count" aria-live="polite">
            {text.partyDirectoryShowing} <strong>{visible.length}</strong> /{" "}
            {active.length}
          </span>
          <a
            className="quiet-button party-register-download"
            href={downloadPath}
            download
            aria-label={text.downloadPartyRegister}
          >
            <ArrowDownToLine size={16} aria-hidden="true" />
            {text.downloadPartyRegisterShort}
          </a>
        </div>
      </div>
      {visible.length ? (
        <div className="party-directory-groups">
          {visibleGroups.map((group) => {
            const headingId = `party-group-${group}`;
            return (
              <section
                key={group}
                className="party-directory-group"
                data-group={group}
                aria-labelledby={headingId}
              >
                <div className="party-group-heading">
                  <span className="party-group-dot" aria-hidden="true" />
                  <h2 id={headingId}>{text.partyDirectoryGroups[group]}</h2>
                  <span className="party-group-count" aria-hidden="true">
                    {grouped[group].length}
                  </span>
                </div>
                {renderCards(grouped[group])}
              </section>
            );
          })}
        </div>
      ) : (
        <p className="party-empty" role="status">
          {text.noParties}
        </p>
      )}
      {archived.length > 0 && (
        <details
          ref={archive}
          id="party-archive"
          className="party-directory-group mt-5 scroll-mt-24"
          data-group="unknown"
        >
          <summary className="cursor-pointer rounded px-1 py-2 font-semibold text-ink">
            {text.partyArchiveTitle}{" "}
            <span className="ml-1 text-xs text-muted">({archived.length})</span>
          </summary>
          <p className="mb-3 px-1 text-sm text-muted">
            {text.partyArchiveDescription}
          </p>
          {renderCards(archived)}
        </details>
      )}
      <dialog
        ref={drawer}
        className="party-drawer"
        aria-labelledby={selected ? "party-drawer-title" : undefined}
        onClose={closeParty}
        onClick={(event) => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}
      >
        {selected && (
          <PartyDrawer
            key={selected.id}
            party={selected}
            source={source}
            pollArchive={pollArchive}
            closeButton={closeButton}
            drawer={drawer}
            locale={locale}
            text={text}
          />
        )}
      </dialog>
    </section>
  );
}
