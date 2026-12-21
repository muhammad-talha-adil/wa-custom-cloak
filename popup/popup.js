const $ = id => document.getElementById(id);
const KEY = 'wapx', KEY_EN = 'wapx_enabled';
const KEYS = ['names', 'previews', 'avatars', 'messages', 'media', 'compose'];
let state = { privacy: {} };

function paint(enabled) {
  $('en').checked = enabled;
  $('pill').classList.toggle('on', enabled);
  $('pt').textContent = enabled ? 'ON' : 'OFF';
  document.body.classList.toggle('off', !enabled);
}
function paintPrivacy() {
  const p = state.privacy || {};
  let n = 0;
  document.querySelectorAll('.tile').forEach(t => {
    const on = !!p[t.dataset.k];
    t.classList.toggle('on', on);
    if (on) n++;
  });
  $('cnt').textContent = n + '/' + KEYS.length;
  const b = p.blur == null ? 8 : p.blur;
  $('blur').value = b;
  $('bv').textContent = b + 'px';
}
function saveState() {
  chrome.storage.local.set({ [KEY]: state });
}

chrome.storage.local.get([KEY, KEY_EN], v => {
  state = v[KEY] || { privacy: {} };
  state.privacy = state.privacy || {};
  paint(v[KEY_EN] !== false);
  paintPrivacy();
});

$('en').addEventListener('change', () => {
  chrome.storage.local.set({ [KEY_EN]: $('en').checked });
  paint($('en').checked);
});
document.querySelectorAll('.tile').forEach(t => t.addEventListener('click', () => {
  state.privacy[t.dataset.k] = !state.privacy[t.dataset.k];
  paintPrivacy();
  saveState();
}));
$('blur').addEventListener('input', () => {
  state.privacy.blur = +$('blur').value;
  $('bv').textContent = $('blur').value + 'px';
});
$('blur').addEventListener('change', saveState);

function toTab(type, done) {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    const t = tabs[0];
    if (!t || !/^https:\/\/web\.whatsapp\.com\//.test(t.url || '')) {
      $('st').textContent = 'Open web.whatsapp.com in this tab first.';
      return;
    }
    chrome.tabs.sendMessage(t.id, { type }, r => {
      if (chrome.runtime.lastError) $('st').textContent = 'Reload the WhatsApp Web tab once, then try again.';
      else if (done) done(r);
      else window.close();
    });
  });
}
$('open').addEventListener('click', () => toTab('openPanel'));
$('lock').addEventListener('click', () => toTab('lock'));
$('panic').addEventListener('click', () => toTab('panic', () => {
  $('panic').classList.toggle('live');
}));

// show whether panic blur is currently active
chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
  const t = tabs[0];
  if (t && /^https:\/\/web\.whatsapp\.com\//.test(t.url || '')) {
    chrome.tabs.sendMessage(t.id, { type: 'state' }, r => {
      if (!chrome.runtime.lastError && r && r.panic) $('panic').classList.add('live');
    });
  }
});
