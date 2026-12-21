// Puts the content script into WhatsApp Web tabs that were already open when the
// extension was installed, updated or reloaded, so nobody has to refresh the page.
const WA = 'https://web.whatsapp.com/*';

async function injectAll() {
  if (!chrome.scripting) return;
  const tabs = await chrome.tabs.query({ url: WA });
  for (const t of tabs) {
    try { await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ['content.js'] }); } catch (e) { /* tab not ready or discarded */ }
  }
}

chrome.runtime.onInstalled.addListener(injectAll);
chrome.runtime.onStartup.addListener(injectAll);
