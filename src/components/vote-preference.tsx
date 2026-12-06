"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import type { Messages } from "@/lib/messages";
import type { PartyRegister } from "@/lib/party-register";

export function VotePreference({
  parties,
  text,
}: {
  parties: Pick<PartyRegister["parties"][number], "id" | "name">[];
  text: Messages;
}) {
  const [choice, setChoice] = useState("");
  const [preference, setPreference] = useState("");
  const options = [
    ...parties,
    { id: "undecided", name: text.preferenceUndecided },
    { id: "other", name: text.preferenceOther },
  ];
  const selected = options.find(({ id }) => id === preference);

  return (
    <Card
      id="preference"
      className="vote-preference"
      aria-labelledby="preference-title"
    >
      <div>
        <h2 id="preference-title">{text.preferenceTitle}</h2>
        <p>{text.preferenceDescription}</p>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (choice) setPreference(choice);
        }}
      >
        <label htmlFor="party-preference">{text.preferenceLabel}</label>
        <div className="preference-actions">
          <select
            id="party-preference"
            value={choice}
            onChange={(event) => setChoice(event.target.value)}
            required
          >
            <option value="">{text.preferencePlaceholder}</option>
            {options.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <button type="submit" className="quiet-button" disabled={!choice}>
            {text.preferenceConfirm}
          </button>
          {selected && (
            <button
              type="button"
              className="quiet-button"
              onClick={() => {
                setChoice("");
                setPreference("");
              }}
            >
              {text.preferenceClear}
            </button>
          )}
        </div>
        <p role="status">
          {selected && `${text.preferenceRecorded} · ${selected.name}`}
        </p>
      </form>
    </Card>
  );
}
