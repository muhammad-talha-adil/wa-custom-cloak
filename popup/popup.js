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

const NEED_RELOAD = 'Extension is outdated. Open chrome://extensions and press the reload icon on this extension, then reload WhatsApp once.';
function inject(tabId, cb) {
  if (!chrome.scripting) { $('st').textContent = NEED_RELOAD; return; }
  chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] }, cb);
}
function send(tabId, type, done) {
  chrome.tabs.sendMessage(tabId, { type }, r => {
    if (chrome.runtime.lastError) return done(false);
    done(true, r);
  });
}
function toTab(type, after) {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    const t = tabs[0];
    if (!t || !/^https:\/\/web\.whatsapp\.com\//.test(t.url || '')) {
      $('st').textContent = 'Open web.whatsapp.com in this tab first.';
      return;
    }
    const finish = (ok, r) => {
      if (!ok) { $('st').textContent = 'Could not reach WhatsApp. Reload the tab once.'; return; }
      if (after) after(r); else window.close();
    };
    send(t.id, type, ok => {
      if (ok) return finish(true);
      // page was open before the extension loaded: inject now, no reload needed
      inject(t.id, () => {
        if (chrome.runtime.lastError) return finish(false);
        setTimeout(() => send(t.id, type, finish), 450);
      });
    });
  });
}
// open / lock: fire the message and close the popup straight away
function fireAndClose(type) {
  chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
    const t = tabs[0];
    if (!t || !/^https:\/\/web\.whatsapp\.com\//.test(t.url || '')) { $('st').textContent = 'Open web.whatsapp.com in this tab first.'; return; }
    const handle = r => {
      if (chrome.runtime.lastError || !r || !r.ok) {
        // no answer = the page still runs an old copy of the script
        $('st').textContent = 'WhatsApp tab has an old script. Reload that tab once (F5).';
        return;
      }
      window.close();
    };
    chrome.tabs.sendMessage(t.id, { type }, r => {
      if (!chrome.runtime.lastError) return handle(r);
      inject(t.id, () => {
        if (chrome.runtime.lastError) { $('st').textContent = 'Could not reach WhatsApp. Reload the tab once.'; return; }
        setTimeout(() => chrome.tabs.sendMessage(t.id, { type }, handle), 450);
      });
    });
  });
}
$('open').addEventListener('click', () => fireAndClose('openPanel'));
$('lock').addEventListener('click', () => fireAndClose('lock'));
$('panic').addEventListener('click', () => toTab('panic', () => $('panic').classList.toggle('live')));

// show whether panic blur is currently active
chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
  const t = tabs[0];
  if (t && /^https:\/\/web\.whatsapp\.com\//.test(t.url || '')) {
    chrome.tabs.sendMessage(t.id, { type: 'state' }, r => {
      if (!chrome.runtime.lastError && r && r.panic) $('panic').classList.add('live');
    });
  }
});
