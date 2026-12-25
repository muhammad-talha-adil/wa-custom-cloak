/* WA Custom Cloak for WhatsApp Web  -  content script (original implementation)
 * Features: privacy blur, theme editor, icon packs, local nicknames + profile pictures.
 * Everything is stored locally (chrome.storage.local). Nothing is sent anywhere.
 */
(() => {
  'use strict';
  if (window.__WAPX__) return;                       // already running in this page: nothing to do
  // An older copy (from before an extension reload/update) may still be alive but cut off. Tell it to clean up.
  document.dispatchEvent(new CustomEvent('wapx-takeover'));

  const CH = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const KEY = 'wapx', KEY_EN = 'wapx_enabled';

  /* ---------------------------------------------------------------- helpers */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const merge = (d, s) => {
    const o = Array.isArray(d) ? [...d] : { ...d };
    if (s && typeof s === 'object') for (const k in s) {
      o[k] = (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && s[k] && typeof s[k] === 'object') ? merge(d[k], s[k]) : s[k];
    }
    return o;
  };
  const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgb2hex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A.map((v, i) => v + (B[i] - v) * t)); };
  const rgba = (h, a) => { const [r, g, b] = hex2rgb(h); return `rgba(${r},${g},${b},${a})`; };
  const lum = h => { const [r, g, b] = hex2rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };

  /* ---------------------------------------------------------------- settings */
  const PRESETS = {
    'wa-dark':  { name: 'Classic Dark', c: { accent: '#21C063', bg: '#161717', bar: '#1D1F1F', incoming: '#242626', outgoing: '#144D37', text: '#FAFAFA', sub: '#9AA0A0' } },
    midnight:   { name: 'Midnight Blue', c: { accent: '#5B8DEF', bg: '#0E1621', bar: '#17212B', incoming: '#1F2C3A', outgoing: '#2B5278', text: '#F1F5F9', sub: '#8FA3B8' } },
    purple:     { name: 'Purple Night',  c: { accent: '#B388FF', bg: '#14101F', bar: '#1D1730', incoming: '#271F3E', outgoing: '#4A2C8A', text: '#F5F0FF', sub: '#A99BC9' } },
    rose:       { name: 'Rose',          c: { accent: '#FF6B9A', bg: '#1B1216', bar: '#26181E', incoming: '#33202A', outgoing: '#8A2C57', text: '#FFF0F5', sub: '#C79AAE' } },
    sunset:     { name: 'Sunset',        c: { accent: '#FF9F43', bg: '#1A1410', bar: '#251B14', incoming: '#33261C', outgoing: '#8A4B14', text: '#FFF4E8', sub: '#C7A98B' } },
    amoled:     { name: 'AMOLED',        c: { accent: '#00E676', bg: '#000000', bar: '#0B0B0B', incoming: '#151515', outgoing: '#0B4D2E', text: '#FFFFFF', sub: '#9A9A9A' } },
    mint:       { name: 'Light Mint',    c: { accent: '#00A884', bg: '#F4F7F6', bar: '#FFFFFF', incoming: '#FFFFFF', outgoing: '#D9F7E8', text: '#1B2B27', sub: '#5C6F69' } },
    cream:      { name: 'Cream',         c: { accent: '#D2691E', bg: '#FBF6EE', bar: '#FFFFFF', incoming: '#FFFFFF', outgoing: '#F6DFC2', text: '#2B2118', sub: '#7A6A58' } }
  };
  const DEFAULTS = {
    enabled: true,
    privacy: { names: false, previews: false, avatars: false, messages: false, media: false, compose: false, blur: 8, hover: true, autoBlur: false, hideTyping: false, hideUnread: false, hideTicks: false },
    theme: { on: false, preset: 'wa-dark', colors: clone(PRESETS['wa-dark'].c), radius: 8, font: 'default', fontSize: 0, hideDoodle: false, wallpaper: { mode: 'default', c1: '#1f2937', c2: '#7c3aed', angle: 160, image: '', dim: 0 } },
    declutter: { calls: false, status: false, channels: false, communities: false, metaai: false, media: false },
    lock: { on: false, hash: '', salt: '', minutes: 5, onLoad: false },
    icons: { pack: 'original', customColor: false, color: '#ffffff' },
    ui: { fab: true },
    contacts: {}
  };
  let S = clone(DEFAULTS);

  const store = {
    load() {
      if (CH) return new Promise(r => chrome.storage.local.get([KEY, KEY_EN], v => r([v[KEY], v[KEY_EN]])));
      let a = null, b = null;
      try { a = JSON.parse(localStorage.getItem(KEY)); b = JSON.parse(localStorage.getItem(KEY_EN)); } catch (e) { /* ignore */ }
      return Promise.resolve([a, b]);
    },
    save(o) {
      const { enabled, ...rest } = o;
      if (CH) chrome.storage.local.set({ [KEY]: rest, [KEY_EN]: enabled });
      else try { localStorage.setItem(KEY, JSON.stringify(rest)); localStorage.setItem(KEY_EN, JSON.stringify(enabled)); } catch (e) { /* ignore */ }
    }
  };
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => store.save(S), 150); };

  /* ---------------------------------------------------------------- icon packs */
  const ICONS = {
    chat: '<path {F} d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 19.5l1.4-4.4A7.5 7.5 0 1 1 20 11.5z"/>',
    call: '<path {F} d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    status: '<circle cx="12" cy="12" r="9" stroke-dasharray="4 3"/><circle {F} cx="12" cy="12" r="3.5"/>',
    channels: '<path {F} d="M4 10v4h3l7 4V6L7 10H4z"/><path d="M17.5 9a4 4 0 0 1 0 6"/>',
    communities: '<circle {F} cx="9" cy="9" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9.5" r="2.3"/><path d="M16.5 14.3a4.5 4.5 0 0 1 4 4.4"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    more: '<g fill="currentColor" stroke="none"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></g>',
    newchat: '<path d="M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6"/><path {F} d="M17.5 3.5a1.9 1.9 0 0 1 3 3L12 15l-4 1 1-4 8.5-8.5z"/>',
    search: '<circle {F} cx="10.5" cy="10.5" r="6.5"/><path d="M16 16l5 5"/>',
    chevd: '<path d="M6 9l6 6 6-6"/>',
    archive: '<rect {F} x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
    lock: '<rect {F} x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    attach: '<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>',
    smiley: '<circle {F} cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.8"/>',
    mic: '<rect {F} x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    send: '<path {F} d="M21 3L10 14M21 3l-7 18-4-7-7-4 18-7z"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    video: '<rect {F} x="3" y="6" width="13" height="12" rx="2.5"/><path {F} d="M16 10.5l5-3v9l-5-3z"/>',
    settings: '<circle {F} cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
    star: '<path {F} d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    camera: '<path {F} d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    doc: '<path {F} d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    image: '<rect {F} x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/>',
    person: '<circle {F} cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    pin: '<path {F} d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/>',
    key: '<circle {F} cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M21 12v2"/>',
    bell: '<path {F} d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2z"/><path d="M10 21h4"/>',
    keyboard: '<rect {F} x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    help: '<circle {F} cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
    logout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M16 8l4 4-4 4M20 12H9"/>',
    bot: '<rect {F} x="4" y="7" width="16" height="12" rx="4"/><path d="M12 3v4M9 13h.01M15 13h.01"/>',
    info: '<circle {F} cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    shield: '<path {F} d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3z"/>',
    trash: '<path {F} d="M5 7h14l-1 13H6L5 7z"/><path d="M3 7h18M9 7V4h6v3"/>',
    mute: '<path {F} d="M6 16v-5a6 6 0 0 1 9-5.2M18 11v5l2 2H4l2-2"/><path d="M10 21h4M3 3l18 18"/>'
  };
  const EMOJI = { chat: '💬', call: '📞', status: '🟢', channels: '📢', communities: '👥', filter: '🔽', more: '⋯', newchat: '✏️', search: '🔍', chevd: '▾', archive: '🗃️', lock: '🔒', attach: '📎', smiley: '😊', mic: '🎤', send: '🚀', back: '◀', close: '✖️', video: '🎥', settings: '⚙️', star: '⭐', plus: '➕', camera: '📷', doc: '📄', image: '🖼️', person: '👤', menu: '☰', pin: '📌', mute: '🔕' };
  const EMOJI_FUNNY = { chat: '🤪', call: '☎️', status: '🌈', channels: '📣', communities: '🐵', filter: '🧲', more: '🍩', newchat: '🖍️', search: '🕵️', chevd: '🔻', archive: '📦', lock: '🙈', attach: '🍌', smiley: '🤡', mic: '🦜', send: '🚀', back: '🐙', close: '💥', video: '📺', settings: '🔧', star: '🌟', plus: '🍕', camera: '🐸', doc: '🧻', image: '🦄', person: '🐶', menu: '🍔', pin: '🧷', mute: '🤫' };
  const EMOJI_ANIME = { chat: '💮', call: '📿', status: '🌸', channels: '🎌', communities: '🦊', filter: '🍥', more: '✨', newchat: '🖌️', search: '🔮', chevd: '🔻', archive: '🏮', lock: '⛩️', attach: '🎏', smiley: '😸', mic: '🎙️', send: '🗡️', back: '🌙', close: '❌', video: '🎬', settings: '⚔️', star: '💫', plus: '🍙', camera: '📸', doc: '📜', image: '🎴', person: '🥷', menu: '🍜', pin: '🎯', mute: '🔕' };
  const EXTRA_EMOJI = { key: '🔑', bell: '🔔', keyboard: '⌨️', help: '❓', logout: '🚪', bot: '🤖', info: 'ℹ️', shield: '🛡️', trash: '🗑️' };
  const EXTRA_FUNNY = { key: '🗝️', bell: '🐝', keyboard: '🎹', help: '🤷', logout: '🏃', bot: '👽', info: '🧐', shield: '🥦', trash: '💩' };
  const EXTRA_ANIME = { key: '🗝️', bell: '🎐', keyboard: '🎮', help: '🙋', logout: '🌀', bot: '🐲', info: '📖', shield: '🪭', trash: '🔥' };
  Object.assign(EMOJI, EXTRA_EMOJI); Object.assign(EMOJI_FUNNY, EXTRA_FUNNY); Object.assign(EMOJI_ANIME, EXTRA_ANIME);
  const FUZZY = [[/key|passkey/, 'key'], [/notif|bell|ring|alert/, 'bell'], [/keyboard|shortcut/, 'keyboard'], [/help|question|support/, 'help'], [/logout|log-out|exit|sign-out/, 'logout'], [/bot|agent|robot|smart-toy|ai$/, 'bot'], [/info/, 'info'], [/privacy|shield|security|encrypt/, 'shield'], [/delete|trash|bin$/, 'trash'], [/profile|account|person|user|avatar/, 'person'], [/wallpaper|theme|palette|image|photo/, 'image'], [/block|lock/, 'lock'], [/chat|message|bubble/, 'chat'], [/call|phone/, 'call'], [/video/, 'video'], [/star|favou?rite/, 'star'], [/archive/, 'archive'], [/mute|silent/, 'mute'], [/search/, 'search'], [/camera/, 'camera'], [/setting|gear|tune/, 'settings'], [/group|communit|people/, 'communities']];
  const ALIAS = {
    chat: 'chat', chats: 'chat', call: 'call', calls: 'call', status: 'status', channels: 'channels', communities: 'communities',
    filter: 'filter', 'more-vert': 'more', more: 'more', 'new-chat': 'newchat', search: 'search', 'arrow-drop-down': 'chevd', 'expand-more': 'chevd',
    archive: 'archive', lock: 'lock', 'attach-file': 'attach', attach: 'attach', 'sticker-smiley': 'smiley', smiley: 'smiley', emoji: 'smiley',
    mic: 'mic', send: 'send', back: 'back', 'arrow-back': 'back', close: 'close', x: 'close', videocam: 'video', 'video-call': 'video', video: 'video',
    settings: 'settings', star: 'star', add: 'plus', plus: 'plus', camera: 'camera', document: 'doc', photo: 'image', image: 'image', person: 'person', menu: 'menu',
    'push-pin': 'pin', 'notifications-off': 'mute', group: 'communities'
  };
  const PACKS = {
    original: { name: 'Original', note: 'Original icons' },
    line:  { name: 'Line',     w: 1.8, f: 'fill="none"' },
    bold:  { name: 'Bold',     w: 2.7, f: 'fill="none"' },
    duo:   { name: 'Duotone',  w: 1.7, f: 'fill="currentColor" fill-opacity=".22"' },
    fill:  { name: 'Soft fill', w: 2,  f: 'fill="currentColor" fill-opacity=".55"' },
    emoji: { name: 'Emoji',    emoji: true },
    cartoon: { name: 'Cartoon', w: 3.4, f: 'fill="currentColor" fill-opacity=".3"', fx: 'filter:drop-shadow(1.6px 1.8px 0 rgba(0,0,0,.55))' },
    neon:  { name: 'Dark neon', w: 1.9, f: 'fill="#22d3ee" fill-opacity=".12"', col: '#22d3ee', fx: 'filter:drop-shadow(0 0 2.5px #22d3ee) drop-shadow(0 0 6px #7c3aed)' },
    funny: { name: 'Funny', emoji: true, map: 'EMOJI_FUNNY' },
    anime: { name: 'Anime', emoji: true, map: 'EMOJI_ANIME' }
  };
  const iconKey = title => {
    let n = String(title).toLowerCase().replace(/^wds-/, '').replace(/^ic-/, '');
    for (let i = 0; i < 2; i++) n = n.replace(/-(filled|outline|refreshed|v2|rtl|ltr|btn|medium|small)$/, '');
    if (ALIAS[n]) return ALIAS[n];
    const f = FUZZY.find(([re]) => re.test(n));
    return f ? f[1] : undefined;
  };
  const iconMarkup = (pack, key, title) => {
    const p = PACKS[pack];
    if (p.emoji) return `<title>${title}</title><text x="12" y="18" font-size="17" text-anchor="middle">${((p.map === 'EMOJI_FUNNY' ? EMOJI_FUNNY : p.map === 'EMOJI_ANIME' ? EMOJI_ANIME : EMOJI)[key])}</text>`;
    return `<title>${title}</title><g fill="none" stroke="${p.col || 'currentColor'}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"${p.fx ? ` style="${p.fx}"` : ''}>${ICONS[key].split('{F}').join(p.f)}</g>`;
  };
  const origIcon = new WeakMap();
  function applyIcon(svg) {
    const pack = S.icons.pack;
    if (!svg.isConnected || svg.closest('#wapx-host')) return;
    if (pack === 'original') { restoreIcon(svg); return; }
    if (svg.getAttribute('data-wapx') === pack) return;
    if (svg.getAttribute('viewBox') !== '0 0 24 24') return;
    let name = svg.getAttribute('data-wapx-name');
    if (!name) { const t = svg.querySelector(':scope > title'); name = t && t.textContent; }
    if (!name) return;
    const key = iconKey(name);
    if (!key) return;
    if (!origIcon.has(svg)) origIcon.set(svg, svg.innerHTML);
    svg.setAttribute('data-wapx-name', name);
    svg.setAttribute('data-wapx', pack);
    svg.innerHTML = iconMarkup(pack, key, name);
  }
  function restoreIcon(svg) {
    if (!svg.hasAttribute('data-wapx')) return;
    const o = origIcon.get(svg);
    if (o !== undefined) svg.innerHTML = o;
    svg.removeAttribute('data-wapx'); svg.removeAttribute('data-wapx-name');
  }
  const applyIconsAll = () => $$('#app svg').forEach(applyIcon);

  /* ---------------------------------------------------------------- CSS builder */
  const FONTS = {
    default: '', system: 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', serif: 'Georgia,"Times New Roman",serif',
    mono: 'ui-monospace,Menlo,Consolas,monospace', rounded: 'ui-rounded,"Nunito","Varela Round","Segoe UI",sans-serif', hand: '"Comic Sans MS","Segoe Print",cursive'
  };
  function themeVars(t) {
    const c = t.colors, dark = lum(c.bg) < 0.5, tone = dark ? '#ffffff' : '#000000';
    const v = {};
    const put = (names, val) => names.forEach(n => v[n] = val);
    put(['--WDS-accent', '--accent', '--icon-primary', '--icon-high-emphasis', '--WDS-content-action-emphasized', '--WDS-content-external-link', '--input-border-active', '--buttonSendBackgroundColor', '--WDS-green-400', '--WDS-green-450', '--WDS-green-500', '--WDS-persistent-activity-indicator', '--WDS-persistent-always-branded', '--WDS-components-profile-photo-content-green', '--button-alternative', '--ptt-draft-thumb', '--text-action', '--sender-superpower-title', '--splashscreen-progress-primary'], c.accent);
    put(['--WDS-accent-deemphasized', '--accent-deemphasized'], mix(c.accent, c.bg, 0.78));
    v['--WDS-accent-emphasized'] = mix(c.accent, tone, 0.8);
    v['--WDS-content-on-accent'] = lum(c.accent) > 0.55 ? '#0A0A0A' : '#FFFFFF';
    put(['--WDS-surface-default', '--app-background', '--WDS-background-wash-inset', '--WDS-background-wash-plain', '--WDS-systems-chat-background-wallpaper', '--WDS-systems-chat-surface-tray', '--panel-background', '--panel-background-deep', '--WDS-neutral-gray-900'], c.bg);
    v['--app-background-deeper'] = mix(c.bg, '#000000', 0.25);
    put(['--navbar-background', '--WDS-surface-elevated-default', '--WDS-surface-emphasized', '--WDS-background-elevated-wash-inset', '--WDS-background-elevated-wash-plain', '--WDS-components-surface-nav-bar', '--WDS-systems-bubble-surface-business', '--WDS-systems-bubble-surface-e2e', '--WDS-systems-bubble-surface-system', '--WDS-neutral-gray-850'], c.bar);
    const bar2 = mix(c.bar, tone, 0.06);
    put(['--WDS-surface-elevated-emphasized', '--WDS-systems-chat-surface-composer', '--panel-input-background', '--WDS-neutral-gray-800', '--WDS-components-member-label-surface-gray', '--WDS-components-profile-photo-surface-gray'], bar2);
    put(['--WDS-systems-bubble-surface-incoming', '--incoming-background'], c.incoming);
    put(['--WDS-systems-bubble-surface-outgoing', '--outgoing-background', '--WDS-green-750', '--WDS-components-member-label-outline-green'], c.outgoing);
    put(['--WDS-content-default', '--WDS-content-action-default', '--primary', '--primary-strong', '--primary-stronger', '--message-primary', '--WDS-neutral-gray-50'], c.text);
    put(['--WDS-content-deemphasized', '--secondary', '--secondary-lighter', '--secondary-stronger', '--icon', '--bubble-meta', '--bubble-meta-icon', '--input-placeholder', '--WDS-systems-bubble-content-deemphasized', '--document-meta', '--forwarded-indicator-text', '--WDS-white-alpha-60', '--ptt-waveform-preview-played'], c.sub);
    v['--WDS-content-inverse'] = c.bg;
    v['--WDS-surface-inverse'] = c.text;
    v['--WDS-surface-highlight'] = rgba(c.text, 0.1);
    v['--WDS-surface-pressed'] = rgba(c.text, 0.18);
    put(['--border-bubble', '--border-deeper'], rgba(c.text, 0.12));
    v['--WDS-systems-chat-foreground-wallpaper'] = rgba(c.text, 0.07);
    if (t.radius >= 0) v['--chat-bubble-border-radius'] = t.radius + 'px';
    return v;
  }
  function buildCSS() {
    const p = S.privacy, t = S.theme, r = [];
    r.push(`:root{--wapx-blur:${p.blur}px}`);
    const add = (on, sels, hov = []) => {
      if (!on) return;
      r.push(`${sels.join(',')}{filter:blur(var(--wapx-blur))!important;transition:filter .12s}`);
      if (p.hover) r.push(`${[...sels.map(s => s + ':hover'), ...hov].join(',')}{filter:none!important}`);
    };
    const ROW = '[data-testid="cell-frame-container"]';
    add(p.names, ['[data-testid="cell-frame-title"]', '[data-testid="conversation-info-header-content"]', '[data-testid="contact-info-header"]', '[data-testid="msg-container"] span[aria-label$=":"]'], [`${ROW}:hover [data-testid="cell-frame-title"]`]);
    add(p.previews, ['[data-testid="cell-frame-secondary"]'], [`${ROW}:hover [data-testid="cell-frame-secondary"]`]);
    add(p.avatars, ['#pane-side img', '[data-testid="conversation-header-avatar"] img', '[data-testid="chat-info-drawer"] section svg image', '[data-testid="conversation-panel-messages"] img:not([data-testid]):not([data-plain-text])'], [`${ROW}:hover img`]);
    add(p.messages, ['[data-testid="msg-container"]']);
    add(p.media && !p.messages, ['[data-testid="msg-container"] img', '[data-testid="msg-container"] video', '[data-testid="msg-container"] canvas']);
    add(p.compose, ['[data-testid="conversation-compose-box-input"]']);
    // per-chat privacy marks (set on chat rows and on #main by syncDP)
    const BL = 'filter:blur(var(--wapx-blur))!important;transition:filter .12s', NB = 'filter:none!important';
    const rowSel = (m, h = '') => ['title', 'secondary'].map(k => `#app [data-wapx-priv="${m}"]${h} [data-testid="cell-frame-${k}"]`).concat(`#app [data-wapx-priv="${m}"]${h} img`);
    const mainSel = (m, h = '') => ['[data-testid="conversation-info-header-content"]', '[data-testid="conversation-header-avatar"] img', '[data-testid="msg-container"]', '[data-testid="conversation-compose-box-input"]'].map(x => `#app #main[data-wapx-priv="${m}"] ${x}${h}`);
    r.push(`${[...rowSel('always'), ...mainSel('always')].join(',')}{${BL}}`);
    if (p.hover) r.push(`${[...rowSel('always', ':hover'), ...mainSel('always', ':hover')].join(',')}{${NB}}`);
    r.push(`${[...rowSel('never'), ...mainSel('never')].join(',')}{${NB}}`);
    if (p.hideTyping) r.push('[data-testid="chat-subtitle"]{visibility:hidden!important}');
    if (p.hideUnread) r.push('[data-testid="icon-unread-count"],[data-testid="navbar-primary-section"] span[role="status"]{display:none!important}');
    if (p.hideTicks) r.push('[data-testid="last-msg-status"],[data-testid="msg-meta"] span[aria-hidden="false"][aria-label]{display:none!important}');
    Object.entries(S.declutter).forEach(([k, on]) => { if (on) r.push(`#app div:has(> span > div > button[data-wapx-nav="${k}"]){display:none!important}`); });
    r.push('span[data-wapx-tag]::after{content:" " attr(data-wapx-tag)}');
    r.push('#app [data-wapx-tagc]{box-shadow:inset 3px 0 0 var(--wapx-tag)!important}');
    r.push('html.wapx-locked #app{filter:blur(28px)!important;pointer-events:none!important;user-select:none!important}');
    r.push('html.wapx-panic #app{filter:blur(22px)!important}');
    if (p.autoBlur) r.push('html.wapx-away #app{filter:blur(22px)!important}');
    if (S.icons.customColor && S.icons.pack !== 'original') r.push(`svg[data-wapx]{color:${S.icons.color}!important}`);
    if (t.on) {
      const vars = themeVars(t);
      const decl = Object.entries(vars).map(([k, val]) => `${k}:${val}!important`).join(';');
      r.push(`html.wapx-theme,html.wapx-theme body{${decl}}`);
      r.push(`html.wapx-theme body,html.wapx-theme #app{color:${t.colors.text}}`);
      if (FONTS[t.font]) r.push(`html.wapx-theme #app,html.wapx-theme #app *:not(svg):not(svg *){font-family:${FONTS[t.font]}!important}`);
      if (t.fontSize) r.push(`html.wapx-theme [data-testid="msg-container"] [data-testid="selectable-text"],html.wapx-theme [data-testid="msg-container"] [data-testid="selectable-text"] *{font-size:${t.fontSize}px!important;line-height:${Math.round(t.fontSize * 1.4)}px!important}`);
      r.push(`html.wapx-theme [data-testid="conversation-panel-wrapper"]{background-color:${t.colors.bg}!important}`);
      r.push('html.wapx-theme [data-testid="stock-wallpaper-dim"]{background:transparent!important}');
      if (t.hideDoodle) r.push('html.wapx-theme [data-testid="stock-wallpaper-image"],html.wapx-theme [data-testid="stock-wallpaper-dim"]{display:none!important}');
    }
    const w = t.wallpaper;
    if (w && w.mode !== 'default') {
      const bg = wBg(w);
      r.push(`html.wapx-wp [data-testid="conversation-panel-wrapper"]{background:${bg}!important}`);
      r.push('html.wapx-wp [data-testid="stock-wallpaper-image"]{display:none!important}');
      r.push(`html.wapx-wp [data-testid="stock-wallpaper-dim"]{background:rgba(0,0,0,${(w.dim || 0) / 100})!important}`);
    }
    r.push('html #main[data-wapx-cwp]{background:var(--wapx-chat-wp)!important}');
    r.push('html #main[data-wapx-cwp] [data-testid="stock-wallpaper-image"]{display:none!important}');
    r.push('html #main[data-wapx-cwp] [data-testid="stock-wallpaper-dim"]{background:var(--wapx-chat-dim,transparent)!important}');
    return r.join('\n');
  }
  function refreshStyle() {
    let st = document.getElementById('wapx-style');
    if (!st) { st = document.createElement('style'); st.id = 'wapx-style'; (document.head || document.documentElement).appendChild(st); }
    const css = buildCSS();
    if (st.textContent !== css) st.textContent = css;
    document.documentElement.classList.toggle('wapx-theme', !!S.theme.on);
    document.documentElement.classList.toggle('wapx-wp', !!(S.theme.wallpaper && S.theme.wallpaper.mode !== 'default'));
  }

  /* ---------------------------------------------------------------- wallpaper helpers */
  const WDEF = () => ({ mode: 'default', c1: '#1f2937', c2: '#7c3aed', angle: 160, image: '', dim: 0 });
  const WITEMS = {
    color: [['Black', '#000000'], ['Charcoal', '#111827'], ['Slate', '#1e293b'], ['Navy', '#0b1d3a'], ['Indigo', '#312e81'], ['Plum', '#3b0a45'], ['Maroon', '#5b0f1b'], ['Forest', '#0f3d2e'], ['Olive', '#3f4a1f'], ['Teal', '#0f766e'], ['Ocean', '#0369a1'], ['Rose', '#be123c'], ['Orange', '#ea580c'], ['Gold', '#ca8a04'], ['Mint', '#bbf7d0'], ['Sky', '#bae6fd'], ['Lavender', '#ddd6fe'], ['Pink', '#fbcfe8'], ['Peach', '#fed7aa'], ['Sand', '#e7dcc8'], ['Cream', '#f5efe6'], ['Light gray', '#e5e7eb'], ['White', '#ffffff']],
    gradient: [['Midnight', '#0f172a', '#312e81', 160], ['Aurora', '#134e5e', '#71b280', 150], ['Sunset', '#f12711', '#f5af19', 135], ['Ocean', '#0575e6', '#021b79', 160], ['Berry', '#8e2de2', '#4a00e0', 150], ['Forest', '#0b3d2e', '#1f7a4d', 160], ['Mint', '#d4fc79', '#96e6a1', 150], ['Peach', '#ffecd2', '#fcb69f', 150], ['Lavender', '#e0c3fc', '#8ec5fc', 150], ['Dusk', '#2c3e50', '#fd746c', 160], ['Neon', '#12c2e9', '#c471ed', 135], ['Lagoon', '#43cea2', '#185a9d', 150], ['Fire', '#f83600', '#f9d423', 150], ['Royal', '#141e30', '#243b55', 160], ['Steel', '#232526', '#414345', 160], ['Grape', '#41295a', '#2f0743', 150], ['Candy', '#d53369', '#cbad6d', 135], ['Emerald', '#348f50', '#56b4d3', 150], ['Cherry', '#eb3349', '#f45c43', 135], ['Sky', '#2980b9', '#6dd5fa', 160], ['Twilight', '#0f2027', '#2c5364', 160], ['Blush', '#ee9ca7', '#ffdde1', 150], ['Sunrise', '#ff512f', '#dd2476', 135], ['Ice', '#e0eafc', '#cfdef3', 160]],
    pattern: [['Dots dark', 'dots', '#16142b', '#3b3667'], ['Dots light', 'dots', '#f1ede4', '#d3cbb8'], ['Big dots', 'bigdots', '#10231c', '#25503f'], ['Grid dark', 'grid', '#0f172a', '#1e2d4d'], ['Grid light', 'grid', '#f4f6fb', '#d6dcec'], ['Stripes', 'stripes', '#1b1a33', '#25234a'], ['Stripes warm', 'stripes', '#2b1a14', '#3d2519'], ['Vertical lines', 'vlines', '#0d1f24', '#15343c'], ['Checker', 'checker', '#17152b', '#201d3d'], ['Checker light', 'checker', '#efe9dc', '#e2d9c6'], ['Zigzag', 'zigzag', '#1a1330', '#2a1f4d'], ['Waves', 'waves', '#0b2540', '#1c4a75'], ['Rings', 'rings', '#1c1126', '#3a2150'], ['Diamonds', 'diamonds', '#10202a', '#1a3846'], ['Spotlight', 'spot', '#0a0914', '#4338ca'], ['Glow green', 'spot', '#04130c', '#16a34a']]
  };
  const PATS = {
    dots: (a, b) => `radial-gradient(${b} 1.5px,transparent 1.6px) 0 0/18px 18px,${a}`,
    bigdots: (a, b) => `radial-gradient(${b} 4px,transparent 4.5px) 0 0/34px 34px,${a}`,
    grid: (a, b) => `linear-gradient(${b} 1px,transparent 1px) 0 0/26px 26px,linear-gradient(90deg,${b} 1px,transparent 1px) 0 0/26px 26px,${a}`,
    stripes: (a, b) => `repeating-linear-gradient(45deg,${a},${a} 12px,${b} 12px,${b} 24px)`,
    vlines: (a, b) => `repeating-linear-gradient(90deg,${a},${a} 14px,${b} 14px,${b} 16px)`,
    checker: (a, b) => `conic-gradient(${b} 25%,${a} 0 50%,${b} 0 75%,${a} 0) 0 0/44px 44px`,
    zigzag: (a, b) => `linear-gradient(135deg,${b} 25%,transparent 25%) -20px 0/40px 40px,linear-gradient(225deg,${b} 25%,transparent 25%) -20px 0/40px 40px,linear-gradient(315deg,${b} 25%,transparent 25%) 0 0/40px 40px,linear-gradient(45deg,${b} 25%,transparent 25%) 0 0/40px 40px,${a}`,
    waves: (a, b) => `radial-gradient(circle at 50% 0,transparent 55%,${b} 56% 62%,transparent 63%) 0 0/40px 20px,${a}`,
    rings: (a, b) => `radial-gradient(circle,transparent 8px,${b} 9px 10px,transparent 11px) 0 0/32px 32px,${a}`,
    diamonds: (a, b) => `linear-gradient(45deg,${b} 25%,transparent 25% 75%,${b} 75%) 0 0/34px 34px,linear-gradient(45deg,${b} 25%,transparent 25% 75%,${b} 75%) 17px 17px/34px 34px,${a}`,
    spot: (a, b) => `radial-gradient(circle at 30% 20%,${b},${a} 70%)`
  };
  const WCATS = [['default', 'Original (no change)'], ['color', 'Plain colors'], ['gradient', 'Gradients'], ['pattern', 'Patterns'], ['image', 'My picture']];
  const wBg = w => w.mode === 'color' ? w.c1 : w.mode === 'gradient' ? `linear-gradient(${w.angle}deg,${w.c1},${w.c2})` : w.mode === 'pattern' && PATS[w.pat] ? PATS[w.pat](w.c1, w.c2) : (w.image ? `url('${w.image}') center/cover no-repeat` : w.c1);
  const wallOf = c => (c && c.wpx && c.wpx.mode && c.wpx.mode !== 'default') ? c.wpx : (c && c.wp ? { mode: 'image', image: c.wp, dim: 25 } : null);

  /* ---------------------------------------------------------------- contacts: nickname + DP */
  const EXCL = '[data-testid="selectable-text"],.selectable-text,[contenteditable],textarea,input,[data-testid="msg-meta"],#wapx-host';
  const origText = new WeakMap(), touched = new Set();
  const hasAlias = () => Object.values(S.contacts).some(c => c && c.alias);
  const hasEntry = c => !!(c && (c.alias || c.dp || c.priv || c.tagE || c.tagC || c.wp || wallOf(c)));

  function processText(t) {
    const par = t.parentElement;
    if (!par || par.closest(EXCL)) return;
    const v = t.nodeValue, k = v.trim();
    if (!k) return;
    const c = S.contacts[k];
    if (c && c.alias && c.alias !== k) {
      const shown = v.replace(k, c.alias);
      origText.set(t, { orig: v, shown });
      touched.add(t);
      t.nodeValue = shown;
    }
  }
  const origOfTextNode = t => { const r = origText.get(t); return r && t.nodeValue === r.shown ? r.orig.trim() : t.nodeValue.trim(); };
  function origNameOf(el) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const t = w.nextNode();
    return t ? origOfTextNode(t) : '';
  }
  function processTitle(el) {
    const v = el.getAttribute('title');
    if (v == null || el.closest('#wapx-host')) return;
    const o = el.getAttribute('data-wapx-title');
    const key = o !== null && v === el.getAttribute('data-wapx-shown') ? o : v;
    const c = S.contacts[key];
    if (c && c.alias) {
      if (v !== c.alias) { el.setAttribute('data-wapx-title', key); el.setAttribute('data-wapx-shown', c.alias); el.setAttribute('title', c.alias); }
    } else if (o !== null && v === el.getAttribute('data-wapx-shown')) {
      el.setAttribute('title', o); el.removeAttribute('data-wapx-title'); el.removeAttribute('data-wapx-shown');
    }
  }
  function walkText(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() ? 1 : 2 });
    let t; while ((t = w.nextNode())) processText(t);
  }
  const dpGet = el => el.tagName === 'image' ? (el.getAttribute('href') || '') : el.src;
  const dpPut = (el, v) => { if (el.tagName === 'image') { el.setAttribute('href', v); el.removeAttribute('xlink:href'); } else { el.removeAttribute('srcset'); el.src = v; } };
  function setDP(img, dp) {
    const mine = img.getAttribute('data-wapx-dp');
    if (mine && dpGet(img) !== mine) { img.removeAttribute('data-wapx-dp'); img.removeAttribute('data-wapx-src'); }
    if (dp) {
      if (dpGet(img) !== dp) { img.setAttribute('data-wapx-src', dpGet(img)); img.setAttribute('data-wapx-dp', dp); dpPut(img, dp); }
    } else if (img.getAttribute('data-wapx-dp')) {
      dpPut(img, img.getAttribute('data-wapx-src'));
      img.removeAttribute('data-wapx-dp'); img.removeAttribute('data-wapx-src');
    }
  }
  const setAttr = (el, k, v) => { if (v) { if (el.getAttribute(k) !== v) el.setAttribute(k, v); } else if (el.hasAttribute(k)) el.removeAttribute(k); };
  const NAVKEY = { call: 'calls', status: 'status', channels: 'channels', communities: 'communities', filter: 'media', 'perm-media': 'media' };
  function syncDP() {
    if (!S.enabled) return;
    // left rail: tag buttons so they can be hidden (declutter)
    $$('[data-navbar-item]').forEach(b => {
      const t = ((b.querySelector('svg title') || {}).textContent || '').replace(/^wds-/, '').replace(/^ic-/, '').replace(/-(filled|refreshed)$/, '');
      setAttr(b, 'data-wapx-nav', NAVKEY[t] || (b.getAttribute('data-navbar-item-index') === '4' ? 'metaai' : ''));
    });
    // chat list rows: DP, per-chat privacy, tag
    $$('[data-testid="cell-frame-container"]').forEach(row => {
      const ts = $('[data-testid="cell-frame-title"] span[title]', row), img = $('img', row);
      if (!ts) return;
      const c = S.contacts[origNameOf(ts)] || {};
      if (img) setDP(img, c.dp);
      setAttr(row, 'data-wapx-priv', c.priv || '');
      setAttr(ts, 'data-wapx-tag', c.tagE || '');
      if (c.tagC) { if (row.style.getPropertyValue('--wapx-tag') !== c.tagC) row.style.setProperty('--wapx-tag', c.tagC); setAttr(row, 'data-wapx-tagc', '1'); }
      else { if (row.style.getPropertyValue('--wapx-tag')) row.style.removeProperty('--wapx-tag'); setAttr(row, 'data-wapx-tagc', ''); }
    });
    // open chat: header DP, privacy, tag, wallpaper
    const h = $('[data-testid="conversation-info-header"]'), main = $('#main');
    const ts = h && $('[data-testid="conversation-info-header-chat-title"]', h);
    const c = (ts && S.contacts[origNameOf(ts)]) || {};
    if (h) { const img = $('[data-testid="conversation-header-avatar"] img', h); if (img) setDP(img, c.dp); }
    if (ts) setAttr(ts, 'data-wapx-tag', c.tagE || '');
    if (main) {
      setAttr(main, 'data-wapx-priv', c.priv || '');
      const cw = wallOf(c);
      if (cw) {
        const v = wBg(cw), d = `rgba(0,0,0,${(cw.dim || 0) / 100})`;
        setAttr(main, 'data-wapx-cwp', '1');
        if (main.style.getPropertyValue('--wapx-chat-wp') !== v) main.style.setProperty('--wapx-chat-wp', v);
        if (main.style.getPropertyValue('--wapx-chat-dim') !== d) main.style.setProperty('--wapx-chat-dim', d);
      } else { setAttr(main, 'data-wapx-cwp', ''); main.style.removeProperty('--wapx-chat-wp'); main.style.removeProperty('--wapx-chat-dim'); }
      if (panelOpen && tab === 'wall' && wTarget === 'chat' && currentChatName() !== wSeen) render();
    }
    // contact / group info panel (big picture is an SVG <image>)
    const dr = $('[data-testid="chat-info-drawer"]');
    if (dr) {
      const nm = $('[data-testid="contact-info-header"]', dr), im = $('section svg image', dr);
      if (nm && im) { const cc = S.contacts[origNameOf(nm)]; setDP(im, cc && cc.dp); }
    }
    // sender avatars next to incoming messages in groups
    $$('[data-testid^="conv-msg-"]').forEach(m => {
      const lab = $('[data-testid="msg-container"] span[aria-label$=":"]', m);
      if (!lab) return;
      const cc = S.contacts[origNameOf(lab).replace(/:$/, '')];
      $$('img', m).forEach(img => { if (!img.closest('[data-testid="msg-container"]')) setDP(img, cc && cc.dp); });
    });
  }
  function revertContacts() {
    for (const t of touched) { const r = origText.get(t); if (r && t.nodeValue === r.shown) t.nodeValue = r.orig; }
    touched.clear();
    $$('[data-wapx-title]').forEach(el => { el.setAttribute('title', el.getAttribute('data-wapx-title')); el.removeAttribute('data-wapx-title'); el.removeAttribute('data-wapx-shown'); });
    $$('[data-wapx-dp]').forEach(el => { dpPut(el, el.getAttribute('data-wapx-src')); el.removeAttribute('data-wapx-dp'); el.removeAttribute('data-wapx-src'); });
    $$('[data-wapx-priv],[data-wapx-tag],[data-wapx-tagc],[data-wapx-cwp],[data-wapx-nav]').forEach(el => {
      ['data-wapx-priv', 'data-wapx-tag', 'data-wapx-tagc', 'data-wapx-cwp', 'data-wapx-nav'].forEach(a => el.removeAttribute(a));
      el.style.removeProperty('--wapx-tag'); el.style.removeProperty('--wapx-chat-wp'); el.style.removeProperty('--wapx-chat-dim');
    });
  }
  function applyContacts() {
    revertContacts();
    if (!S.enabled) return;
    if (hasAlias()) { $$('[title]', document.body).forEach(processTitle); walkText(document.body); }
    syncDP();
  }

  /* ---------------------------------------------------------------- observer */
  let mo = null, pending = new Set(), flushT = 0;
  function processNode(n) {
    if (!n.isConnected) return;
    if (n.nodeType === 3) { if (hasAlias()) processText(n); return; }
    if (n.nodeType !== 1 || n.closest('#wapx-host')) return;
    if (S.icons.pack !== 'original') {
      const own = n.closest('svg');
      if (own) applyIcon(own); else n.querySelectorAll('svg').forEach(applyIcon);
    }
    if (hasAlias()) {
      if (n.hasAttribute('title')) processTitle(n);
      n.querySelectorAll('[title]').forEach(processTitle);
      walkText(n);
    }
  }
  function flush() {
    flushT = 0;
    const nodes = [...pending]; pending.clear();
    nodes.forEach(processNode);
    syncDP();
  }
  const enqueue = n => { pending.add(n); if (!flushT) flushT = setTimeout(flush, 40); };
  function startObserver() {
    if (mo || !document.body) return;
    mo = new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'childList') m.addedNodes.forEach(enqueue); else enqueue(m.target);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['src', 'title', 'href'] });
  }
  function stopObserver() { if (mo) { mo.disconnect(); mo = null; } pending.clear(); }

  /* ---------------------------------------------------------------- apply / teardown */
  function applyAll() {
    if (!S.enabled) { teardown(); return; }
    ensureUI();
    host.style.display = '';
    fabEl.style.display = S.ui.fab ? '' : 'none';
    refreshStyle();
    applyIconsAll();
    applyContacts();
    startObserver();
  }
  function teardown() {
    stopObserver();
    const st = document.getElementById('wapx-style'); if (st) st.remove();
    document.documentElement.classList.remove('wapx-theme', 'wapx-panic', 'wapx-away');
    $$('svg[data-wapx]').forEach(restoreIcon);
    revertContacts();
    if (host) { host.style.display = 'none'; panelOpen = false; render(); }
    panic = false; locked = false; document.documentElement.classList.remove('wapx-locked'); renderLock();
  }
  let panic = false;
  const togglePanic = () => { panic = !panic; document.documentElement.classList.toggle('wapx-panic', panic); };

  /* ---------------------------------------------------------------- UI (shadow DOM panel) */
  let host = null, root = null, fabEl = null, panelEl = null, lockEl = null, panelOpen = false, tab = 'privacy', msg = '';
  let locked = false, lastAct = Date.now();
  function wPick(o, cat, i) { const x = WITEMS[cat] && WITEMS[cat][i]; if (!x) return; o.mode = cat; if (cat === 'color') o.c1 = x[1]; else if (cat === 'gradient') { o.c1 = x[1]; o.c2 = x[2]; o.angle = x[3]; } else { o.pat = x[1]; o.c1 = x[2]; o.c2 = x[3]; } }
  let wTarget = 'all', wSeen = '';
  function wObj(create) {
    if (wTarget === 'all') return S.theme.wallpaper;
    const n = currentChatName(); if (!n) return null;
    let c = S.contacts[n];
    if (!c || !c.wpx) { if (!create) return c && c.wp ? { ...WDEF(), mode: 'image', image: c.wp, dim: 25 } : null; c = S.contacts[n] = c || {}; c.wpx = c.wp ? { ...WDEF(), mode: 'image', image: c.wp, dim: 25 } : WDEF(); }
    return c.wpx;
  }
  function wDone() {
    if (wTarget === 'chat') { const n = currentChatName(), c = S.contacts[n]; if (c && !hasE(c)) delete S.contacts[n]; }
    save(); refreshStyle(); applyContacts();
  }
  const EMPTY = () => ({ name: '', alias: '', dp: '', priv: '', tagE: '', tagC: '', wp: '' });
  let edit = EMPTY();
  const get = k => k.split('.').reduce((o, x) => o && o[x], S);
  const set = (k, v) => { const a = k.split('.'), last = a.pop(); a.reduce((o, x) => o[x], S)[last] = v; };

  const PANEL_CSS = `
:host{all:initial}*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.fab{position:fixed;right:0;top:42%;width:30px;height:44px;border-radius:22px 0 0 22px;border:0;background:linear-gradient(135deg,#a78bfa,#22d3ee);color:#1b0b40;cursor:pointer;display:grid;place-items:center;opacity:.55;box-shadow:0 4px 14px #0008;transition:.15s}
.fab:hover{opacity:1;transform:translateX(-4px)}.fab svg{width:22px;height:22px}
.panel{position:fixed;right:42px;bottom:14px;width:min(410px,calc(100vw - 56px));height:min(600px,calc(100vh - 28px));display:flex;flex-direction:column;background:#100e1f;color:#ecebf7;border:1px solid #ffffff1f;border-radius:18px;box-shadow:0 18px 50px #000c;font-size:13px;overflow:hidden}
.panel[hidden]{display:none}
.hd{flex:none;display:flex;align-items:center;gap:8px;padding:14px 16px;background:linear-gradient(135deg,#7c3aed33,#06b6d422);border-bottom:1px solid #ffffff14;font-size:14.5px}.sp{flex:1}
.x{width:28px;height:28px;border-radius:8px;background:#ffffff10;border:0;color:#bbb;font-size:13px;cursor:pointer}.x:hover{background:#ffffff22;color:#fff}
.tabs{flex:none;display:flex;gap:4px;padding:8px 10px;border-bottom:1px solid #ffffff14;overflow-x:auto;scrollbar-width:none}
.tabs button{flex:1;min-width:max-content;background:none;border:0;color:#a3a0bf;padding:8px 7px;border-radius:10px;cursor:pointer;font-size:12.5px;white-space:nowrap;transition:.15s}
.tabs button:hover{color:#fff}
.tabs button.on{background:linear-gradient(135deg,#a78bfa40,#22d3ee30);color:#fff;font-weight:600}
.bd{padding:6px 16px 16px;overflow:auto;scrollbar-width:thin}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #ffffff0d;min-height:46px}
.row small{display:block;color:#8d8aa8;font-size:11px;margin-top:2px}.row.col{flex-direction:column;align-items:stretch;gap:8px}
.row em{font-style:normal;color:#22d3ee;float:right}
h4{margin:18px 0 6px;font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:#8d8aa8}
input.tg{appearance:none;-webkit-appearance:none;width:38px;height:22px;border-radius:22px;background:#4a4866;position:relative;cursor:pointer;flex:none;transition:.15s;margin:0}
input.tg::after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:.15s}
input.tg:checked{background:linear-gradient(135deg,#a78bfa,#22d3ee)}input.tg:checked::after{left:19px}
input[type=range]{width:100%;accent-color:#a78bfa}
input[type=color]{width:46px;height:38px;border:1px solid #ffffff22;border-radius:10px;padding:3px;background:#0b0a16;cursor:pointer;flex:none}
.row:has(>input[type=color]){flex-direction:row-reverse;justify-content:flex-end}
input[type=text],select{width:100%;height:38px;background:#0b0a16;border:1px solid #ffffff22;color:#fff;border-radius:10px;padding:0 12px;font-size:13px;outline:none;transition:.15s}
input[type=text]:focus,select:focus{border-color:#a78bfa;box-shadow:0 0 0 3px #a78bfa25}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:38px;background:#ffffff12;border:1px solid #ffffff10;color:#fff;border-radius:10px;padding:0 14px;cursor:pointer;font-size:12.5px;white-space:nowrap;transition:.15s}.btn:hover{background:#ffffff22}
.btn.pri{background:linear-gradient(135deg,#7c3aed,#06b6d4);border-color:transparent;color:#fff;font-weight:700;box-shadow:0 6px 16px #7c3aed55}.btn.pri:hover{filter:brightness(1.12)}
.btn.danger{color:#fda4af}.btn.danger:hover{background:#fb718526}
.btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
.chips{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}
.chip{display:flex;align-items:center;gap:8px;background:#ffffff0a;border:1px solid #ffffff1a;color:#eee;border-radius:11px;padding:9px 10px;cursor:pointer;font-size:12px;text-align:left;transition:.15s}
.chip.on{border-color:#a78bfa;background:#a78bfa24}
.sw{display:flex;border-radius:5px;overflow:hidden;flex:none}.sw i{width:11px;height:20px;display:block}
.packs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
.pack{border:1px solid #ffffff22;border-radius:12px;padding:11px;cursor:pointer;background:#ffffff08;color:#eee;text-align:left;transition:.15s}
.pack.on{border-color:#a78bfa;background:#a78bfa24}.pack b{font-size:12.5px}
.pv{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;min-height:20px;font-size:11px;color:#9aa}.pv svg{width:20px;height:20px;color:#eee}
.lbl{display:block;margin:0 0 6px;color:#a3a0bf;font-size:11.5px}
.li{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #ffffff0d}
.li img,.li .ph{width:34px;height:34px;border-radius:50%;object-fit:cover;background:#2a2840;flex:none}
.li .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.li .t small{color:#8d8aa8;display:block}
.note{color:#8d8aa8;font-size:11.5px;line-height:1.55;margin:10px 0}
.msg{color:#22d3ee;font-size:12px;min-height:16px;margin:10px 0 0}
kbd{background:#ffffff18;border-radius:5px;padding:1px 6px;font-size:11px}
/* form layout (Contacts tab) */
.grp{background:#ffffff08;border:1px solid #ffffff10;border-radius:14px;padding:12px;margin-top:10px}
.gt{font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:#a78bfa;font-weight:700;margin:0 0 10px}
.grp .lbl:not(:first-of-type){margin-top:12px}
.inl{display:flex;gap:8px;align-items:center}.inl>input[type=text]{flex:1;min-width:0}.inl .fl{flex:1}
.cropm{position:fixed;inset:0;display:grid;place-items:center;background:rgba(8,6,20,.78);z-index:4}
.cropb{width:min(290px,calc(100vw - 32px));background:#100e1f;border:1px solid #ffffff22;border-radius:18px;padding:18px;display:flex;flex-direction:column;gap:10px;align-items:center;color:#eee;box-shadow:0 18px 50px #000c}
.cropb canvas{width:240px;height:240px;max-width:100%;border-radius:12px;background:#000;touch-action:none;cursor:grab}
.cropb input[type=range]{width:100%}.cropb .btns{width:100%;display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0}
.dp{display:flex;align-items:center;gap:14px;margin:0}
.dp img,.dp .ph{width:60px;height:60px;border-radius:50%;object-fit:cover;background:#2a2840;display:grid;place-items:center;color:#7f7c9c;font-size:11px;flex:none}
.dp.wp img,.dp.wp .ph{border-radius:12px;width:60px;height:60px}
.dp .btns{margin:0;flex:1;display:grid;grid-template-columns:1fr 1fr;gap:8px}
.dp .btns .btn{padding:0 8px;width:100%}
.stat{color:#8d8aa8;font-size:11px;margin-top:8px}
.bar{position:sticky;bottom:-16px;display:flex;gap:10px;margin:14px -16px 0;padding:12px 16px;background:linear-gradient(0deg,#100e1f 70%,#100e1f00);z-index:2}
.bar .btn{flex:1}.bar .btn.pri{flex:2}
/* wallpaper tab */
.seg{display:flex;background:#ffffff0d;border-radius:12px;padding:3px;gap:3px;margin-top:10px}
.seg button{flex:1;height:34px;border:0;border-radius:9px;background:none;color:#a3a0bf;font-size:12.5px;cursor:pointer;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 8px}
.seg button.on{background:linear-gradient(135deg,#7c3aed,#06b6d4);color:#fff;font-weight:600}
.wprev{position:relative;height:96px;border-radius:14px;margin-top:12px;border:1px solid #ffffff1f;overflow:hidden;display:flex;align-items:flex-end;padding:10px;color:#fff;font-size:11.5px;text-shadow:0 1px 4px #000b}
.wprev i{position:absolute;inset:0}.wprev span{position:relative;z-index:1}
.wgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.wsw{height:62px;border-radius:12px;border:2px solid transparent;cursor:pointer;color:#fff;font-size:11px;text-shadow:0 1px 3px #000c;display:flex;align-items:flex-end;padding:7px;text-align:left;background:#2a2840;transition:.15s}
.wsw:hover{transform:translateY(-1px)}.wsw.on{border-color:#fff;box-shadow:0 0 0 2px #a78bfa}
.wsw.def{background:repeating-linear-gradient(45deg,#2a2840,#2a2840 8px,#322f4d 8px,#322f4d 16px)}
.wsw.pic{background:#ffffff10;border:2px dashed #ffffff33}
/* lock screen */
.lock{position:fixed;inset:0;display:grid;place-items:center;background:rgba(8,6,20,.6);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);z-index:5}
.lock[hidden]{display:none}
.lk{width:min(300px,calc(100vw - 32px));background:#100e1f;border:1px solid #ffffff22;border-radius:18px;padding:24px;display:flex;flex-direction:column;gap:12px;align-items:stretch;color:#eee;text-align:center;box-shadow:0 18px 50px #000c}
.lki{width:46px;height:46px;border-radius:14px;background:linear-gradient(135deg,#a78bfa,#22d3ee);color:#1b0b40;display:grid;place-items:center;margin:0 auto}.lki svg{width:26px;height:26px}
.lkm{color:#fda4af;font-size:12px;min-height:16px}
.sm{width:auto!important;display:inline-block}
.lk input,.bd input[type=password]{width:100%;height:40px;background:#0b0a16;border:1px solid #ffffff22;color:#fff;border-radius:10px;padding:0 12px;font-size:14px;outline:none;text-align:center}
@media (max-width:480px){.panel{right:8px;left:8px;width:auto;bottom:8px;height:min(600px,calc(100vh - 16px))}.packs,.chips{grid-template-columns:1fr}}
@media (max-height:560px){.panel{bottom:8px;height:calc(100vh - 16px)}}
`;
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M8 12s1.6-2.5 4-2.5S16 12 16 12s-1.6 2.5-4 2.5S8 12 8 12z"/></svg>';

  function ensureUI() {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.id = 'wapx-host';
    host.style.cssText = 'all:initial;position:fixed;right:0;bottom:0;z-index:2147483000';
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${PANEL_CSS}</style><button class="fab" title="WA Custom Cloak  (Alt+Shift+S)">${EYE}</button><div class="panel" hidden></div><div class="lock" hidden></div>`;
    fabEl = $('.fab', root); panelEl = $('.panel', root); lockEl = $('.lock', root);
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'lk-pin') tryUnlock(); });
    fabEl.addEventListener('click', () => openPanel());
    root.addEventListener('input', onInput);
    root.addEventListener('change', onChange);
    root.addEventListener('click', onClick);
    document.documentElement.appendChild(host);
  }
  function openPanel(force) { ensureUI(); panelOpen = force === undefined ? !panelOpen : force; if (panelOpen && tab === 'contacts' && !edit.name) useCurrentChat(true); render(); }

  const sw = (k, label, hint = '') => `<label class="row"><span>${label}${hint ? `<small>${hint}</small>` : ''}</span><input class="tg" type="checkbox" data-k="${k}" ${get(k) ? 'checked' : ''}></label>`;
  const rng = (k, label, min, max, unit = 'px', zeroLabel = '') => `<label class="row col"><span>${label}<em data-v="${k}">${get(k) === 0 && zeroLabel ? zeroLabel : get(k) + unit}</em></span><input type="range" data-k="${k}" data-unit="${unit}" data-zero="${zeroLabel}" min="${min}" max="${max}" value="${get(k)}"></label>`;
  const clr = (k, label) => `<label class="row"><span>${label}</span><input type="color" data-k="${k}" value="${get(k)}"></label>`;

  /* --- lock screen (a privacy cover, not strong security) */
  async function pinHash(pin, salt) {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  function lockNow() {
    if (!S.enabled) return;
    if (!S.lock.hash) { msg = 'Set a PIN first (Privacy tab).'; if (panelOpen) render(); return; }
    ensureUI();
    locked = true; panelOpen = false; render();
    document.documentElement.classList.add('wapx-locked');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    renderLock();
  }
  function renderLock() {
    if (!lockEl) return;
    lockEl.hidden = !locked;
    if (!locked) { lockEl.innerHTML = ''; return; }
    lockEl.innerHTML = `<div class="lk"><div class="lki">${EYE}</div><b>WhatsApp is locked</b><input type="password" id="lk-pin" placeholder="PIN" autocomplete="off"><button class="btn pri" data-act="unlock">Unlock</button><div class="lkm"></div></div>`;
    setTimeout(() => { const i = $('#lk-pin', root); if (i) i.focus(); }, 30);
  }
  async function tryUnlock() {
    const i = $('#lk-pin', root); if (!i) return;
    if (await pinHash(i.value, S.lock.salt) === S.lock.hash) { locked = false; document.documentElement.classList.remove('wapx-locked'); lastAct = Date.now(); renderLock(); }
    else { $('.lkm', root).textContent = 'Wrong PIN'; i.value = ''; }
  }

  /* --- panel */
  const hasE = hasEntry;
  function currentChatName() {
    const el = $('[data-testid="conversation-info-header-chat-title"]');
    return el ? origNameOf(el) : '';
  }
  function chatNames() {
    const set_ = new Set();
    $$('[data-testid="cell-frame-title"] span[title]').forEach(el => { const n = origNameOf(el); if (n) set_.add(n); });
    Object.keys(S.contacts).forEach(n => set_.add(n));
    return [...set_];
  }
  function useCurrentChat(quiet) {
    const n = currentChatName();
    if (!n) { if (!quiet) msg = 'Open a chat first, then press this button.'; return; }
    loadEdit(n);
  }
  function loadEdit(n) { edit = { ...EMPTY(), ...(S.contacts[n] || {}), name: n }; }

  const sel = (k, opts) => `<label class="row col"><span>${opts.label}</span><select data-k="${k}">${opts.items.map(([v, n]) => `<option value="${v}" ${get(k) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;

  function bodyHTML() {
    if (tab === 'privacy') {
      return `<h4>Blur</h4>
${sw('privacy.names', 'Contact names', 'chat list and chat header')}
${sw('privacy.previews', 'Message previews', 'last message under each chat')}
${sw('privacy.avatars', 'Profile pictures')}
${sw('privacy.messages', 'Messages in the open chat')}
${sw('privacy.media', 'Photos and videos only', 'ignored when messages blur is on')}
${sw('privacy.compose', 'Typing box')}
${rng('privacy.blur', 'Blur strength', 2, 20)}
${sw('privacy.hover', 'Unblur on hover')}
${sw('privacy.autoBlur', 'Blur when this window loses focus', 'switch tab or app and everything hides')}
<div class="note">Blur or unblur single chats in the Contacts tab (Privacy for this chat).</div>
<h4>Hide</h4>
${sw('privacy.hideTyping', 'Typing / online line in the chat header')}
${sw('privacy.hideUnread', 'Unread badges')}
${sw('privacy.hideTicks', 'Delivered / read ticks')}
<h4>PIN lock</h4>
<div class="note">Covers WhatsApp with a PIN screen. It keeps people who glance at your screen out. It is not strong security: anyone with access to your browser profile can switch the extension off.</div>
${sw('lock.on', 'Lock automatically when idle')}
${rng('lock.minutes', 'Idle time', 0, 60, ' min', 'off')}
${sw('lock.onLoad', 'Lock when WhatsApp opens')}
<span class="lbl">${S.lock.hash ? 'PIN is set. Enter a new one to change it (4+ characters)' : 'Choose a PIN (4+ characters)'}</span>
<input type="password" id="pin-new" placeholder="New PIN" autocomplete="new-password">
<div class="btns"><button class="btn pri" data-act="setpin">Set PIN</button><button class="btn" data-act="lockNow">Lock now (Alt+L)</button><button class="btn danger" data-act="rmpin">Remove PIN</button></div>
<div class="msg">${esc(msg)}</div>
<div class="btns"><button class="btn pri" data-act="panic">Panic blur (Alt+Shift+H)</button></div>`;
    }
    if (tab === 'theme') {
      const chips = Object.entries(PRESETS).map(([id, p]) => `<button class="chip ${S.theme.preset === id ? 'on' : ''}" data-act="preset" data-id="${id}"><span class="sw"><i style="background:${p.c.bg}"></i><i style="background:${p.c.incoming}"></i><i style="background:${p.c.outgoing}"></i><i style="background:${p.c.accent}"></i></span>${p.name}</button>`).join('');
      return `${sw('theme.on', 'Enable custom theme', 'turn off to get the stock look back')}
<h4>Presets</h4><div class="chips">${chips}</div>
<h4>Colors</h4>
${clr('theme.colors.accent', 'Accent')}${clr('theme.colors.bg', 'Background')}${clr('theme.colors.bar', 'Header, side bar and composer')}
${clr('theme.colors.incoming', 'Incoming bubble')}${clr('theme.colors.outgoing', 'Outgoing bubble')}
${clr('theme.colors.text', 'Main text')}${clr('theme.colors.sub', 'Secondary text and icons')}
<h4>Shape and text</h4>
${rng('theme.radius', 'Bubble roundness', 0, 24)}
<label class="row col"><span>Font</span><select data-k="theme.font">${Object.keys(FONTS).map(f => `<option value="${f}" ${S.theme.font === f ? 'selected' : ''}>${f[0].toUpperCase() + f.slice(1)}</option>`).join('')}</select></label>
${rng('theme.fontSize', 'Message text size', 0, 22, 'px', 'default')}
${sw('theme.hideDoodle', 'Hide chat wallpaper image')}
<div class="note">Chat background colors, gradients and pictures are in the <b>Wallpaper</b> tab.</div>`;
    }
    if (tab === 'wall') {
      const cn = currentChatName(); wSeen = cn;
      const w = { ...WDEF(), ...(wObj(false) || {}) }, m = w.mode;
      const nochat = wTarget === 'chat' && !cn;
      const items = WITEMS[m] || [];
      let cur = -1;
      if (m === 'color') cur = items.findIndex(x => x[1] === w.c1);
      else if (m === 'gradient') cur = items.findIndex(x => x[1] === w.c1 && x[2] === w.c2);
      else if (m === 'pattern') cur = items.findIndex(x => x[1] === w.pat && x[2] === w.c1 && x[3] === w.c2);
      const catSel = `<select id="w-cat">${WCATS.map(([k, n]) => `<option value="${k}" ${k === m ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
      const itemSel = items.length ? `<div class="wgrid" style="margin-top:10px">${items.map((x, i) => {
        const bg = m === 'color' ? x[1] : m === 'gradient' ? `linear-gradient(${x[3]}deg,${x[1]},${x[2]})` : PATS[x[1]](x[2], x[3]);
        return `<button class="wsw ${i === cur ? 'on' : ''}" data-act="wpreset" data-id="${i}" style='background:${bg}'><span>${x[0]}</span></button>`;
      }).join('')}</div>` : '';
      return `<div class="seg"><button class="${wTarget === 'all' ? 'on' : ''}" data-act="wtarget" data-id="all">All chats</button><button class="${wTarget === 'chat' ? 'on' : ''}" data-act="wtarget" data-id="chat">This chat${cn ? ': ' + esc(cn.length > 16 ? cn.slice(0, 15) + '…' : cn) : ''}</button></div>
${nochat ? '<div class="note">Open a chat in WhatsApp first, then its own wallpaper can be set here.</div>' : `
<div class="wprev" style='background:${m === 'default' ? '#222' : wBg(w)}'><span>${m === 'default' ? 'Original look' : 'Preview'}</span><i style="background:rgba(0,0,0,${(w.dim || 0) / 100})"></i></div>
<h4>Pick a look</h4>${catSel}${itemSel}
${m !== 'default' ? `<h4>Fine tune</h4>
${m === 'color' || m === 'gradient' || m === 'pattern' ? `<label class="row"><span>${m === 'color' ? 'Color' : m === 'gradient' ? 'Color 1' : 'Base color'}</span><input type="color" data-w="c1" value="${w.c1}"></label>` : ''}
${m === 'pattern' ? `<label class="row"><span>Pattern color</span><input type="color" data-w="c2" value="${w.c2}"></label>` : ''}
${m === 'gradient' ? `<label class="row"><span>Color 2</span><input type="color" data-w="c2" value="${w.c2}"></label><label class="row col"><span>Angle<em data-v="w.angle">${w.angle}deg</em></span><input type="range" data-w="angle" data-unit="deg" min="0" max="360" value="${w.angle}"></label>` : ''}
${m === 'image' ? `<div class="btns" style="margin-top:0"><button class="btn" data-act="wpick">${w.image ? 'Change picture' : 'Choose picture'}</button></div>` : ''}
<label class="row col"><span>Darken<em data-v="w.dim">${w.dim || 0}%</em></span><input type="range" data-w="dim" data-unit="%" min="0" max="80" value="${w.dim || 0}"></label>` : ''}
<div class="btns"><button class="btn danger" data-act="wreset">Back to default</button></div>`}
<div class="note">${wTarget === 'chat' ? 'This wallpaper shows only in this chat and overrides the all-chats one.' : 'Applies to every chat that has no wallpaper of its own.'} Only you see it.</div>
<input type="file" id="w-file" accept="image/*" hidden>`;
    }
    if (tab === 'icons') {
      const keys = ['chat', 'search', 'send', 'mic', 'smiley', 'attach'];
      const cards = Object.entries(PACKS).map(([id, p]) => `<button class="pack ${S.icons.pack === id ? 'on' : ''}" data-act="pack" data-id="${id}"><b>${p.name}</b><div class="pv">${p.note ? p.note : keys.map(k => `<svg viewBox="0 0 24 24">${iconMarkup(id, k, k)}</svg>`).join('')}</div></button>`).join('');
      return `<div class="note">Pick a bundle. It replaces every WhatsApp icon (menu, search, send, mic, attach, nav bar and more).</div><div class="packs">${cards}</div>
<h4>Color</h4>${sw('icons.customColor', 'Use one color for all new icons')}${clr('icons.color', 'Icon color')}`;
    }
    if (tab === 'contacts') {
      const names = chatNames();
      const saved = Object.entries(S.contacts).filter(([, c]) => hasE(c));
      const list = saved.map(([n, c]) => `<div class="li">${c.dp ? `<img src="${c.dp}">` : '<span class="ph"></span>'}<div class="t">${esc(c.alias || n)} ${esc(c.tagE || '')}<small>${esc(n)}${c.priv ? ' · ' + (c.priv === 'always' ? 'always blurred' : 'never blurred') : ''}${c.wp ? ' · wallpaper' : ''}</small></div><button class="btn" data-act="edit" data-name="${esc(n)}">Edit</button><button class="btn danger" data-act="del" data-name="${esc(n)}">✕</button></div>`).join('');
      return `<div class="note">Per-chat settings. Nicknames, pictures, tags and wallpapers only show on this screen while the extension is enabled. Other people never see them and WhatsApp's real data is not changed.</div>
<div class="form">
<div class="grp"><div class="gt">Chat</div>
<span class="lbl">Original name, exactly as WhatsApp shows it</span>
<div class="inl"><input type="text" id="c-name" list="c-names" data-edit="name" value="${esc(edit.name)}" placeholder="Type or pick a chat"><button class="btn" data-act="current">Use open chat</button></div><datalist id="c-names">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
<span class="lbl">Nickname to show</span>
<input type="text" data-edit="alias" value="${esc(edit.alias)}" placeholder="e.g. Ali (work)"></div>
<div class="grp"><div class="gt">Profile picture</div>
<div class="dp">${edit.dp ? `<img src="${edit.dp}">` : '<div class="ph">no DP</div>'}<div class="btns"><button class="btn" data-act="pickdp">Choose</button><button class="btn danger" data-act="rmdp">Remove</button></div></div></div>
<div class="grp"><div class="gt">Privacy</div>
<select data-edit="priv"><option value="" ${edit.priv === '' ? 'selected' : ''}>Follow the global blur settings</option><option value="always" ${edit.priv === 'always' ? 'selected' : ''}>Always blur this chat</option><option value="never" ${edit.priv === 'never' ? 'selected' : ''}>Never blur this chat</option></select></div>
<div class="grp"><div class="gt">Tag in chat list</div>
<div class="inl"><input type="text" data-edit="tagE" maxlength="4" value="${esc(edit.tagE)}" placeholder="⭐" style="width:64px;flex:none;text-align:center"><input type="color" data-edit="tagC" value="${edit.tagC || '#ffcc00'}"><button class="btn fl" data-act="clearTagC">${edit.tagC ? 'Remove color bar' : 'Color bar off'}</button></div></div>
<div class="grp"><div class="gt">Chat wallpaper</div><div class="inl"><button class="btn fl" data-act="gotowall">Set wallpaper for this chat</button></div></div>
<input type="file" id="c-file" accept="image/*" hidden>
<div class="bar"><button class="btn pri" data-act="savec">Save</button><button class="btn" data-act="clearc">Clear form</button></div>
</div>
<div class="msg">${esc(msg)}</div>
<h4>Saved (${saved.length})</h4>${list || '<div class="note">Nothing saved yet.</div>'}`;
    }
    const DC = [['calls', 'Calls'], ['status', 'Status'], ['channels', 'Channels'], ['communities', 'Communities'], ['metaai', 'Meta AI'], ['media', 'Media']];
    return `${sw('ui.fab', 'Show the floating shield button', 'you can still open this panel with Alt+Shift+S')}
<h4>Declutter the left rail</h4>
${DC.map(([k, n]) => sw('declutter.' + k, 'Hide ' + n)).join('')}
<h4>Shortcuts</h4><div class="note"><kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> panel &nbsp; <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd> panic blur &nbsp; <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> lock</div>
<h4>Data</h4><div class="note">Everything is saved only in this browser. Use the toolbar icon to switch the whole extension on or off. Chrome sync carries settings, nicknames and tags, but not pictures or the PIN.</div>
<div class="btns"><button class="btn" data-act="export">Export settings</button><button class="btn" data-act="pickimp">Import settings</button><button class="btn" data-act="syncpush">Save to Chrome sync</button><button class="btn" data-act="syncpull">Load from Chrome sync</button><button class="btn danger" data-act="reset">Reset everything</button></div>
<input type="file" id="imp" accept="application/json,.json" hidden>
<div class="msg">${esc(msg)}</div>`;
  }
  const TIPS = {
    export: 'Save all your settings to a file on this computer (backup).',
    pickimp: 'Load settings from a backup file you exported before.',
    syncpush: 'Copy your settings to Chrome sync, so they follow your Google account to other computers. Big pictures may not fit.',
    syncpull: 'Get the settings saved in Chrome sync and apply them here. Replaces current settings.',
    reset: 'Delete everything (settings, nicknames, pictures, PIN) and start fresh. Cannot be undone.',
    setpin: 'Choose a PIN. It is needed to unlock WhatsApp Web after locking.',
    lockNow: 'Cover WhatsApp Web right now with the PIN screen. Shortcut: Alt+L.',
    rmpin: 'Delete the PIN and turn the lock off.',
    panic: 'Instantly blur everything on screen. Press again to turn off. Shortcut: Alt+Shift+H.',
    close: 'Close this panel.',
    wpick: 'Choose a picture from your computer to use as the chat background.',
    wreset: 'Remove this wallpaper and go back to the original WhatsApp background.',
    wtarget: 'Choose where the wallpaper applies: every chat, or only the open chat.',
    gotowall: 'Open the Wallpaper tab to set a background for this chat only.',
    pickdp: 'Choose a profile picture to show for this contact (only you see it).',
    rmdp: 'Remove the custom profile picture for this contact.',
    current: 'Fill the name box with the chat that is open in WhatsApp now.',
    savec: 'Save the nickname, picture, privacy and tag for this contact.',
    clearc: 'Empty the form without saving.',
    clearTagC: 'Turn off the colored bar for this contact.',
    edit: 'Load this contact into the form to change it.',
    del: 'Delete this contact\'s custom settings.',
    pack: 'Replace WhatsApp icons with this icon style.',
    preset: 'Apply this color preset.',
    unlock: 'Unlock WhatsApp Web with your PIN.'
  };
  const TAB_TIPS = { privacy: 'Blur chats, panic blur, PIN lock', theme: 'Colors, fonts and corner shape', wall: 'Chat background: colors, gradients, patterns, pictures', icons: 'Change the look of WhatsApp icons', contacts: 'Local nicknames, pictures, tags and wallpapers per chat', about: 'Backup, sync, reset and info' };
  function addTips() {
    panelEl.querySelectorAll('[data-act]').forEach(b => {
      if (b.title) return;
      const a = b.dataset.act, t = a === 'tab' ? TAB_TIPS[b.dataset.id] : TIPS[a];
      if (t) b.title = t;
    });
    panelEl.querySelectorAll('label.row').forEach(l => { if (!l.title) { const t = l.textContent.replace(/\s+/g, ' ').trim(); if (t) l.title = t; } });
  }
  function render() {
    if (!panelEl) return;
    panelEl.hidden = !panelOpen;
    if (!panelOpen) return;
    const T = [['privacy', 'Privacy'], ['theme', 'Theme'], ['wall', 'Wallpaper'], ['icons', 'Icons'], ['contacts', 'Contacts'], ['about', 'More']];
    const keepScroll = $('.bd', panelEl) ? $('.bd', panelEl).scrollTop : 0;
    panelEl.innerHTML = `<div class="hd"><b>🛡 WA Custom Cloak</b><span class="sp"></span><button class="x" data-act="close">✕</button></div>
<div class="tabs">${T.map(([id, n]) => `<button class="${tab === id ? 'on' : ''}" data-act="tab" data-id="${id}">${n}</button>`).join('')}</div><div class="bd">${bodyHTML()}</div>`;
    $('.bd', panelEl).scrollTop = keepScroll;
    addTips();
  }

  /* --- event handlers */
  function changed(k) {
    save();
    if (k.startsWith('icons')) { refreshStyle(); applyIconsAll(); }
    else if (k.startsWith('ui.')) { fabEl.style.display = S.ui.fab ? '' : 'none'; }
    else if (k.startsWith('lock.')) { lastAct = Date.now(); }
    else { if (k.startsWith('theme.colors')) S.theme.preset = 'custom'; refreshStyle(); }
  }
  function onInput(e) {
    const el = e.target;
    if (el.dataset.edit) { edit[el.dataset.edit] = el.value; return; }
    if (el.dataset.w) {
      const o = wObj(true); if (!o) return;
      const v = el.type === 'range' ? Number(el.value) : el.value;
      o[el.dataset.w] = v;
      if (o.mode === 'default') o.mode = 'color';
      const lab = $(`[data-v="w.${el.dataset.w}"]`, root); if (lab) lab.textContent = v + (el.dataset.unit || '');
      wDone(); return;
    }
    if (el.id === 'w-cat' || el.id === 'w-sel') {
      const o = wObj(true); if (!o) return;
      const pick = (cat, i) => wPick(o, cat, i);
      if (el.id === 'w-sel') { if (+el.value < 0) return; pick(o.mode, +el.value); }
      else if (el.value === 'default') { o.mode = 'default'; o.dim = 0; }
      else if (el.value === 'image') { if (o.image) o.mode = 'image'; else { render(); $('#w-file', root).click(); return; } }
      else pick(el.value, 0);
      wDone(); render(); return;
    }
    const k = el.dataset.k; if (!k) return;
    if (el.type === 'checkbox') return; // handled on change
    const v = el.type === 'range' ? Number(el.value) : el.value;
    set(k, v);
    if (el.type === 'range') { const lab = $(`[data-v="${k}"]`, root); if (lab) lab.textContent = (v === 0 && el.dataset.zero) ? el.dataset.zero : v + el.dataset.unit; }
    changed(k);
  }
  function onChange(e) {
    const el = e.target;
    if (el.id === 'c-name') { loadEdit(el.value.trim()); msg = ''; render(); return; }
    if (el.id === 'c-file') { if (el.files[0]) readImage(el.files[0], 'dp'); return; }
    if (el.id === 'c-wp') { if (el.files[0]) readImage(el.files[0], 'cwp'); return; }
    if (el.id === 'g-wp') { if (el.files[0]) readImage(el.files[0], 'gwp'); return; }
    if (el.id === 'w-file') { if (el.files[0]) readImage(el.files[0], 'wall'); return; }
    if (el.id === 'imp') { if (el.files[0]) importFile(el.files[0]); return; }
    if (el.dataset.edit === 'priv') { edit.priv = el.value; return; }
    const k = el.dataset.k; if (!k) return;
    if (el.type === 'checkbox') { set(k, el.checked); changed(k); }
    else if (el.tagName === 'SELECT') { set(k, el.value); changed(k); if (k === 'theme.wallpaper.mode') render(); }
  }
  function openCrop(img) {
    const V = 240, mn = Math.min(img.width, img.height);
    let z = 1, x = 0, y = 0;
    const m = document.createElement('div'); m.className = 'cropm';
    m.innerHTML = `<div class="cropb"><div class="gt">Adjust picture</div><canvas width="${V}" height="${V}"></canvas><input type="range" min="1" max="4" step="0.01" value="1" title="Zoom"><div class="note">Drag the picture to move it. Use the slider to zoom.</div><div class="btns"><button class="btn pri" data-c="ok">Use picture</button><button class="btn" data-c="no">Cancel</button></div></div>`;
    root.appendChild(m);
    const cv = $('canvas', m), cx = cv.getContext('2d');
    const clamp = () => { const mx = (img.width * (V / mn) * z - V) / 2, my = (img.height * (V / mn) * z - V) / 2; x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); };
    const paint = (ctx, S) => { const k = S / V, w = img.width * (V / mn) * z * k, h = img.height * (V / mn) * z * k; ctx.drawImage(img, S / 2 - w / 2 + x * k, S / 2 - h / 2 + y * k, w, h); };
    const draw = () => {
      clamp(); cx.clearRect(0, 0, V, V); paint(cx, V);
      cx.save(); cx.fillStyle = 'rgba(0,0,0,.6)'; cx.beginPath(); cx.rect(0, 0, V, V); cx.arc(V / 2, V / 2, V / 2 - 2, 0, Math.PI * 2); cx.fill('evenodd'); cx.restore();
      cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.arc(V / 2, V / 2, V / 2 - 2, 0, Math.PI * 2); cx.stroke();
    };
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drag) return; x += e.clientX - drag[0]; y += e.clientY - drag[1]; drag = [e.clientX, e.clientY]; draw(); });
    cv.addEventListener('pointerup', () => { drag = null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); z = Math.max(1, Math.min(4, z - e.deltaY / 500)); $('input', m).value = z; draw(); }, { passive: false });
    $('input', m).addEventListener('input', e => { z = Number(e.target.value); draw(); });
    m.addEventListener('click', e => {
      const c = e.target.dataset && e.target.dataset.c; if (!c) return;
      if (c === 'ok') { const o = document.createElement('canvas'); o.width = o.height = 192; paint(o.getContext('2d'), 192); edit.dp = o.toDataURL('image/jpeg', 0.85); msg = ''; }
      m.remove(); render();
    });
    draw();
  }
  function readImage(file, kind) {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (kind === 'dp') { openCrop(img); return; }
        const c = document.createElement('canvas'), x = c.getContext('2d');
        { const k = Math.min(1, 1280 / Math.max(img.width, img.height)); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); x.drawImage(img, 0, 0, c.width, c.height); }
        const url = c.toDataURL('image/jpeg', kind === 'dp' ? 0.85 : 0.8);
        if (kind === 'dp') edit.dp = url;
        else if (kind === 'cwp') edit.wp = url;
        else if (kind === 'wall') { const o = wObj(true); if (o) { o.image = url; o.mode = 'image'; wDone(); } }
        else { S.theme.wallpaper.image = url; S.theme.wallpaper.mode = 'image'; save(); refreshStyle(); }
        msg = ''; render();
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function saveContact() {
    const n = edit.name.trim();
    if (!n) { msg = 'Enter the chat name first.'; render(); return; }
    const c = { alias: edit.alias.trim(), dp: edit.dp, priv: edit.priv, tagE: edit.tagE.trim(), tagC: edit.tagC, wp: edit.wp, wpx: (S.contacts[n] || {}).wpx };
    if (!hasE(c)) delete S.contacts[n]; else S.contacts[n] = c;
    save(); applyContacts(); msg = 'Saved.'; render();
  }
  function importFile(file) {
    const fr = new FileReader();
    fr.onload = () => {
      try { const o = JSON.parse(fr.result); const en = S.enabled; S = merge(DEFAULTS, o); S.enabled = en; store.save(S); applyAll(); msg = 'Imported.'; }
      catch (err) { msg = 'That file is not a valid settings export.'; }
      render();
    };
    fr.readAsText(file);
  }
  const lite = () => {
    const o = clone(S); delete o.enabled; delete o.lock;
    Object.values(o.contacts).forEach(c => { delete c.dp; delete c.wp; if (c.wpx) c.wpx.image = ''; });
    o.theme.wallpaper.image = '';
    return o;
  };
  async function onClick(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, id = b.dataset.id, name = b.dataset.name;
    if (a === 'unlock') { tryUnlock(); return; }
    if (a === 'close') openPanel(false);
    else if (a === 'tab') { tab = id; msg = ''; if (id === 'contacts' && !edit.name) useCurrentChat(true); render(); }
    else if (a === 'panic') togglePanic();
    else if (a === 'lockNow') lockNow();
    else if (a === 'setpin') {
      const v = ($('#pin-new', root) || {}).value || '';
      if (v.length < 4) { msg = 'Use at least 4 characters.'; render(); return; }
      S.lock.salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
      S.lock.hash = await pinHash(v, S.lock.salt); S.lock.on = true; save(); msg = 'PIN saved.'; render();
    }
    else if (a === 'rmpin') { S.lock.hash = ''; S.lock.salt = ''; S.lock.on = false; save(); msg = 'PIN removed.'; render(); }
    else if (a === 'preset') { S.theme.preset = id; S.theme.colors = clone(PRESETS[id].c); S.theme.on = true; changed('theme.on'); render(); }
    else if (a === 'pack') { S.icons.pack = id; changed('icons.pack'); render(); }
    else if (a === 'pickgwp') $('#g-wp', root).click();
    else if (a === 'wtarget') { wTarget = id; render(); }
    else if (a === 'wpick') { if (wTarget === 'chat' && !currentChatName()) return; $('#w-file', root).click(); }
    else if (a === 'wpreset') { const o = wObj(true); if (!o) return; wPick(o, o.mode, +id); wDone(); render(); }
    else if (a === 'wreset') {
      if (wTarget === 'all') S.theme.wallpaper = WDEF();
      else { const n = currentChatName(), c = S.contacts[n]; if (c) { delete c.wpx; delete c.wp; } }
      wDone(); render();
    }
    else if (a === 'gotowall') { if (edit.name) { /* keep form */ } wTarget = 'chat'; tab = 'wall'; render(); }
    else if (a === 'current') { useCurrentChat(); render(); }
    else if (a === 'pickdp') $('#c-file', root).click();
    else if (a === 'rmdp') { edit.dp = ''; render(); }
    else if (a === 'pickcwp') $('#c-wp', root).click();
    else if (a === 'rmcwp') { edit.wp = ''; render(); }
    else if (a === 'clearTagC') { edit.tagC = ''; render(); }
    else if (a === 'savec') saveContact();
    else if (a === 'clearc') { edit = EMPTY(); msg = ''; render(); }
    else if (a === 'edit') { loadEdit(name); msg = ''; render(); $('.bd', panelEl).scrollTop = 0; }
    else if (a === 'del') { delete S.contacts[name]; save(); applyContacts(); render(); }
    else if (a === 'export') {
      const o = clone(S); delete o.enabled; delete o.lock;
      const url = URL.createObjectURL(new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' }));
      const l = document.createElement('a'); l.href = url; l.download = 'wa-custom-cloak-settings.json'; l.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
    else if (a === 'pickimp') $('#imp', root).click();
    else if (a === 'syncpush' || a === 'syncpull') {
      if (!(CH && chrome.storage.sync)) { msg = 'Chrome sync works only in the installed extension.'; render(); return; }
      if (a === 'syncpush') {
        const o = lite();
        if (JSON.stringify(o).length > 7500) { msg = 'Too much data for Chrome sync (8 KB limit). Remove some nicknames or use Export.'; render(); return; }
        chrome.storage.sync.set({ wapx_sync: o }, () => { msg = chrome.runtime.lastError ? 'Sync failed: ' + chrome.runtime.lastError.message : 'Saved to Chrome sync.'; render(); });
      } else chrome.storage.sync.get('wapx_sync', v => {
        if (!v || !v.wapx_sync) msg = 'Nothing saved in Chrome sync yet.';
        else { const keepLock = S.lock, en = S.enabled; S = merge(S, v.wapx_sync); S.lock = keepLock; S.enabled = en; save(); applyAll(); msg = 'Loaded from Chrome sync.'; }
        render();
      });
    }
    else if (a === 'reset') {
      if (!confirm('Reset all WA Custom Cloak settings, nicknames and pictures?')) return;
      const en = S.enabled; S = clone(DEFAULTS); S.enabled = en; store.save(S); applyAll(); render();
    }
  }

  /* ---------------------------------------------------------------- global events */
  window.addEventListener('keydown', e => {
    if (!S.enabled) return;
    if (locked) { if (!e.composedPath().includes(host)) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyL') { e.preventDefault(); lockNow(); return; }
    if (!e.altKey || !e.shiftKey) return;
    if (e.code === 'KeyS') { e.preventDefault(); openPanel(); }
    else if (e.code === 'KeyH') { e.preventDefault(); togglePanic(); }
    else if (e.code === 'KeyL') { e.preventDefault(); lockNow(); }
  }, true);
  ['mousemove', 'mousedown', 'keydown', 'wheel', 'touchstart'].forEach(ev => window.addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
  setInterval(() => { if (S.enabled && S.lock.on && S.lock.hash && S.lock.minutes > 0 && !locked && Date.now() - lastAct > S.lock.minutes * 60000) lockNow(); }, 10000);
  window.addEventListener('blur', () => { if (S.enabled) document.documentElement.classList.add('wapx-away'); });
  window.addEventListener('focus', () => document.documentElement.classList.remove('wapx-away'));

  if (CH) {
    chrome.storage.onChanged.addListener(ch => {
      let dirty = false;
      if (ch[KEY_EN] && (ch[KEY_EN].newValue !== false) !== S.enabled) { S.enabled = ch[KEY_EN].newValue !== false; dirty = true; }
      if (ch[KEY] && ch[KEY].newValue) {
        const en = S.enabled, { enabled, ...cur } = S;
        if (JSON.stringify(ch[KEY].newValue) !== JSON.stringify(cur)) { S = merge(DEFAULTS, ch[KEY].newValue); S.enabled = en; dirty = true; }
      }
      if (dirty) { applyAll(); render(); }
    });
    chrome.runtime.onMessage.addListener((m, _s, reply) => {
      if (!m) return;
      if (m.type === 'openPanel') { if (S.enabled) openPanel(true); reply({ ok: true }); }
      else if (m.type === 'panic') { if (S.enabled) togglePanic(); reply({ ok: true, panic }); }
      else if (m.type === 'lock') {
        if (S.enabled) {
          if (!S.lock.hash) {
            tab = 'privacy'; msg = 'Set a PIN here first. After that, Lock now works.'; openPanel(true);
            setTimeout(() => { const i = root && root.querySelector('#pin-new'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } }, 60);
          } else lockNow();
        }
        reply({ ok: true, needPin: !S.lock.hash });
      }
      else if (m.type === 'state') reply({ enabled: S.enabled, panic });
    });
  }

  document.addEventListener('wapx-takeover', () => {
    S.enabled = false; teardown();
    if (host) { host.remove(); host = null; }
  });

  /* ---------------------------------------------------------------- boot */
  window.__WAPX__ = { get S() { return S; }, applyAll, openPanel, togglePanic, lockNow, render, processNode, teardown, setEnabled(v) { S.enabled = v; store.save(S); applyAll(); render(); }, setTab(t) { tab = t; render(); } };
  store.load().then(([s, en]) => {
    S = merge(DEFAULTS, s || {});
    S.enabled = en !== false;
    const start = () => { applyAll(); if (S.enabled && S.lock.on && S.lock.onLoad && S.lock.hash) lockNow(); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  });
})();
