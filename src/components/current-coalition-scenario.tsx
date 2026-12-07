"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const romeDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" });

function subscribe(check: () => void) {
  const timer = window.setInterval(check, 60_000);
  window.addEventListener("focus", check);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", check);
  };
}

export function CurrentCoalitionScenario({
  lastDay,
  children,
  expired,
}: {
  lastDay: string;
  children: ReactNode;
  expired?: ReactNode;
}) {
  const current = useSyncExternalStore(
    subscribe,
    () => romeDate.format(new Date()) <= lastDay,
    () => true,
  );
  return current ? children : expired;
}
