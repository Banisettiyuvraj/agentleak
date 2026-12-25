// Background service worker: open the side panel, remember the repo the
// user clicked "Check leaks" on (storage only, no page content).

declare const chrome: any;

chrome.sidePanel
  ?.setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => {});

chrome.runtime.onMessage.addListener((msg: any, sender: any) => {
  if (msg?.type !== "agentleak:open-panel" || !msg.repo) return;
  const store = chrome.storage.session ?? chrome.storage.local;
  store.set({ agentleakRepo: msg.repo, agentleakRepoAt: Date.now() });
  const tabId = sender?.tab?.id;
  if (tabId != null && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ tabId }).catch(() => {
      // Chrome may require the toolbar-icon click as the user gesture;
      // the repo is stored, so the panel will pick it up when opened.
    });
  }
});
