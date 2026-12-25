// Background service worker: open the side panel and remember the repo
// detected on the current GitHub tab (storage only, no page content).
// The content script reports on load + SPA navigation, so opening the
// panel from the toolbar icon auto-fills the repo too.

declare const chrome: any;

chrome.sidePanel
  ?.setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => {});

function store() {
  return chrome.storage.session ?? chrome.storage.local;
}

chrome.runtime.onMessage.addListener((msg: any, sender: any) => {
  if (msg?.type === "agentleak:repo-detected") {
    if (msg.repo?.owner && msg.repo?.repo) {
      store().set({
        agentleakRepo: msg.repo,
        agentleakRepoAt: Date.now(),
        agentleakRepoTabId: sender?.tab?.id ?? null,
      });
    } else {
      // Left repo pages: clear so the panel never shows a stale repo.
      store().remove(["agentleakRepo", "agentleakRepoAt", "agentleakRepoTabId"]);
    }
    return;
  }
  if (msg?.type !== "agentleak:open-panel" || !msg.repo) return;
  store().set({ agentleakRepo: msg.repo, agentleakRepoAt: Date.now() });
  const tabId = sender?.tab?.id;
  if (tabId != null && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ tabId }).catch(() => {
      // Chrome may require the toolbar-icon click as the user gesture;
      // the repo is stored, so the panel will pick it up when opened.
    });
  }
});
