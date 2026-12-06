export type Theme = "dark" | "light";

const storageKey = "electionopen-theme";

export const themeBootstrap = `(() => {
  let saved;
  try { saved = localStorage.getItem(${JSON.stringify(storageKey)}); } catch {}
  document.documentElement.dataset.theme = saved === "light" || saved === "dark"
    ? saved
    : matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
})()`;

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(storageKey, theme);
  } catch {
    // The theme still works on this page when storage is unavailable.
  }
}

export function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}

export function getDefaultTheme(): Theme {
  return "dark";
}
