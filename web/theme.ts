// AgentLeak theme: light/dark toggle shared by every static page.
// Default follows the OS (prefers-color-scheme); an explicit toggle
// overrides it and persists in localStorage. A tiny inline script in
// each page's <head> sets data-theme before first paint (no flash);
// this module wires the toggle buttons and keeps aria state in sync.

export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "agentleak-theme";

/** Stored choice wins; otherwise follow the OS preference. */
export function resolveTheme(stored: string | null | undefined, prefersDark: boolean): Theme {
  if (stored === "dark" || stored === "light") return stored;
  return prefersDark ? "dark" : "light";
}

export function nextTheme(current: Theme): Theme {
  return current === "dark" ? "light" : "dark";
}

function storedTheme(): string | null {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null; // private mode / blocked storage: fall back to OS
  }
}

function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme === "dark" ? "#121016" : "#FAF6EE";
  document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]").forEach((btn) => {
    const dark = theme === "dark";
    btn.setAttribute("aria-pressed", String(dark));
    btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    const label = btn.querySelector("[data-theme-label]");
    if (label) label.textContent = dark ? "Light" : "Dark";
  });
}

function initTheme(): void {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  applyTheme(resolveTheme(storedTheme(), media.matches));

  document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const current: Theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
      const next = nextTheme(current);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Storage blocked: theme still applies for this page view.
      }
      applyTheme(next);
    });
  });

  // Follow live OS changes only while the user has made no explicit choice.
  media.addEventListener?.("change", (event) => {
    if (!storedTheme()) applyTheme(resolveTheme(null, event.matches));
  });
}

if (typeof document !== "undefined" && typeof window !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initTheme);
  } else {
    initTheme();
  }
}
