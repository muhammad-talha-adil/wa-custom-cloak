const en = document.getElementById('en');
const st = document.getElementById('st');

chrome.storage.local.get('wapx_enabled', v => { en.checked = v.wapx_enabled !== false; });
en.addEventListener('change', () => chrome.storage.local.set({ wapx_enabled: en.checked }));

function toTab(type) {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    const t = tabs[0];
    if (!t || !/^https:\/\/web\.whatsapp\.com\//.test(t.url || '')) {
      st.textContent = 'Open web.whatsapp.com in this tab first.';
      return;
    }
    chrome.tabs.sendMessage(t.id, { type }, () => {
      if (chrome.runtime.lastError) st.textContent = 'Reload the WhatsApp Web tab once, then try again.';
      else window.close();
    });
  });
}
document.getElementById('open').addEventListener('click', () => toTab('openPanel'));
document.getElementById('panic').addEventListener('click', () => toTab('panic'));
