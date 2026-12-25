// Content script: inject a "Check leaks" button on GitHub repo pages.
// Handles GitHub SPA navigation by re-checking the URL. Reads nothing from
// the page except the URL; scanning happens in the side panel.

import { repoFromUrl } from "./repo-detect.ts";

declare const chrome: any;

const BUTTON_ID = "agentleak-check-leaks";
let lastUrl = "";

function ensureButton(): void {
  const repo = repoFromUrl(location.href);
  const existing = document.getElementById(BUTTON_ID);
  if (!repo) {
    existing?.remove();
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
  btn.style.cssText = [
    "position:fixed", "right:16px", "bottom:16px", "z-index:2147483646",
    "background:#0b0f14", "color:#ffb454", "border:1px solid #ffb454",
    "border-radius:999px", "padding:8px 14px", "font:600 13px system-ui,sans-serif",
    "cursor:pointer", "box-shadow:0 4px 16px rgba(0,0,0,.35)",
  ].join(";");
  btn.addEventListener("click", () => {
    const current = repoFromUrl(location.href);
    if (!current) return;
    chrome.runtime.sendMessage({ type: "agentleak:open-panel", repo: current }, () => {
      // If the panel could not open from here, the background script has
      // still stored the repo; clicking the extension icon opens the panel.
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
