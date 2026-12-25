// Content script: inject a "Check leaks" button on GitHub repo pages and
// report the detected repo (or null) to the background worker on page load
// and SPA navigation, so the side panel auto-fills even when opened via
// the toolbar icon. Reads nothing from the page except the URL.

import { repoFromUrl } from "./repo-detect.ts";

declare const chrome: any;

const BUTTON_ID = "agentleak-check-leaks";
let lastUrl = "";
let lastReported = "__unset__";

function reportRepo(): void {
  const repo = repoFromUrl(location.href);
  const key = repo ? `${repo.owner}/${repo.repo}` : "";
  if (key === lastReported) return;
  lastReported = key;
  try {
    chrome.runtime.sendMessage(
      { type: "agentleak:repo-detected", repo },
      () => void chrome.runtime.lastError,
    );
  } catch { /* extension reloaded; ignore */ }
}

function buttonStyle(): string {
  const dark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  return [
    "position:fixed", "right:16px", "bottom:16px", "z-index:2147483646",
    dark ? "background:#FF6B4A" : "background:#FF5A3C",
    "color:#14181D",
    dark ? "border:2px solid #EDE4D3" : "border:2px solid #14181D",
    "border-radius:999px", "padding:9px 16px",
    "font:800 13px system-ui,sans-serif", "cursor:pointer",
    dark ? "box-shadow:0 3px 0 rgba(0,0,0,.85),0 10px 24px rgba(0,0,0,.45)"
         : "box-shadow:0 3px 0 rgba(20,24,29,.9),0 10px 24px rgba(20,24,29,.18)",
  ].join(";");
}

function ensureButton(): void {
  reportRepo();
  const repo = repoFromUrl(location.href);
  const existing = document.getElementById(BUTTON_ID);
  if (!repo) {
    existing?.remove();
    lastUrl = location.href;
    return;
  }
  if (existing && location.href === lastUrl) return;
  existing?.remove();
  lastUrl = location.href;

  const btn = document.createElement("button");
  btn.id = BUTTON_ID;
  btn.type = "button";
  btn.textContent = "◉ Check leaks";
  btn.title = "AgentLeak: check this repo for secrets your AI agent leaked";
  btn.setAttribute("aria-label", `AgentLeak: check ${repo.owner}/${repo.repo} for leaked secrets`);
  btn.style.cssText = buttonStyle();
  btn.addEventListener("click", () => {
    const current = repoFromUrl(location.href);
    if (!current) return;
    chrome.runtime.sendMessage({ type: "agentleak:open-panel", repo: current }, () => {
      void chrome.runtime.lastError;
    });
  });
  document.body.appendChild(btn);
}

ensureButton();
// GitHub is an SPA: watch for URL changes without polling hard.
const observer = new MutationObserver(() => {
  if (location.href !== lastUrl) ensureButton();
});
observer.observe(document.documentElement, { childList: true, subtree: true });
window.addEventListener("popstate", ensureButton);
window.matchMedia?.("(prefers-color-scheme: dark)")
  .addEventListener?.("change", () => {
    const btn = document.getElementById(BUTTON_ID);
    if (btn) btn.style.cssText = buttonStyle();
  });
