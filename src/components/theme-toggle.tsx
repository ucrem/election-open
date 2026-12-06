"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
  getDefaultTheme,
  getTheme,
  setTheme,
  subscribeToTheme,
} from "@/lib/theme";

export function ThemeToggle({
  light,
  dark,
}: {
  light: { label: string; action: string };
  dark: { label: string; action: string };
}) {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getTheme,
    getDefaultTheme,
  );
  const next = theme === "dark" ? "light" : "dark";
  const copy = next === "light" ? light : dark;
  const Icon = next === "light" ? Sun : Moon;

  return (
    <button
      className="theme-toggle"
      type="button"
      aria-label={copy.action}
      title={copy.action}
      onClick={() => setTheme(next)}
    >
      <Icon size={16} aria-hidden="true" />
      <span>{copy.label}</span>
    </button>
  );
}
