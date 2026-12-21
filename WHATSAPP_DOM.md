# WhatsApp Web DOM reference (as inspected on 2026-12-21)

Everything below was read from a live `https://web.whatsapp.com/` session (dark theme, English UI, desktop layout).
Only structure was recorded, never message text. Items marked **(assumed)** were not seen live and need a check in DevTools.

> WhatsApp ships changes often. Treat this file as a map, not a contract. Section 12 shows how to re-inspect anything in two minutes.

---

## 1. Ground rules for selecting elements

| Do | Do not |
|---|---|
| `data-testid="..."` (most stable) | CSS classes like `x1n2onr6`, `xdl72j9`. They are generated atomic-CSS hashes and change on every release |
| `id` that is a fixed word: `#app`, `#side`, `#main`, `#pane-side` | ids like `_r_1d4_`. React generates them per render |
| `role`, `data-navbar-item`, `data-chatlist-index` | `aria-label` text for logic. It changes with the UI language (Chats, Calls ...) |
| `<title>` inside an SVG icon (`ic-search`) | Reading text of chats to identify them. WhatsApp exposes **no phone number / JID** in the DOM (`data-id` is a hash) |

Other facts that shape any extension:
- The UI is React. If you change text, attributes or `src` of an element React owns, it may overwrite it on the next render. Use a `MutationObserver` and re-apply, and keep the original value so you can restore it.
- Lists are **virtualized**. Only rows near the viewport exist in the DOM, and rows get **reused** for other chats while scrolling. Never cache an element and assume it still shows the same chat.
- Profile pictures are normal `<img>` tags with `blob:` or `https://pps.whatsapp.net/...` URLs. Group member avatars are `<img>` too. The big picture in the contact-info panel is an SVG `<image>` (see 8).
- There is **no iframe**. A content script in the main frame sees everything.
- The `<html>` element gets hashed classes. Theme (`dark` / `light`) is a class on `<body>`.

---

## 2. Top-level layout

```
html
 body.dark                       <- theme class (dark | light)
  div#app
   div#wa-popovers-bucket        <- portal root for menus / popovers / tooltips
   div#expressions-panel-container <- emoji / GIF / sticker tray portal
   div[data-testid=wa-web-main-screen]   <- main shell (flex row)
    header[data-testid=chatlist-header][data-tab=2]   <- LEFT NAV RAIL (icons column)
     div[data-testid=navbar-primary-section]          <- Chats, Calls, Status, Channels, Communities, Meta AI, Media
     div[data-testid=navbar-footer-section]           <- filter shortcut, your profile
    div[data-testid=drawer-fullscreen]    <- full-screen overlays (empty until used)
    div[data-testid=drawer-left]          <- slide-in panels from the left (settings, new chat, archived)
    div[data-testid=drawer-middle]        <- middle panels (e.g. search results, starred) 
    div#side                              <- CHAT LIST COLUMN
    div#main[data-testid=conversation-panel-wrapper]  <- OPEN CHAT COLUMN
    div[data-testid=drawer-right]         <- contact / group info, media gallery, search-in-chat
```
`#main` does not exist until a chat is open (empty-state splash shows instead).

---

## 3. Left navigation rail

`header[data-testid=chatlist-header][data-tab=2] > div[data-testid=navbar-primary-section]`

Each item is a `<button data-navbar-item="true" data-navbar-item-selected="true|false" data-navbar-item-index="N" aria-label="...">` wrapped in `span.html-span > div`.
A `span[role=status]` sits beside each button and holds its badge (unread count / green dot).

| index | aria-label (EN) | icon `<title>` |
|---|---|---|
| 0 | Chats | `wds-ic-chat-filled` |
| (none) | Calls | `ic-call` |
| 1 | Status | `wds-ic-status` |
| 2 | Channels | `wds-ic-channels` |
| 3 | Communities | `wds-ic-communities` |
| 4 | Meta AI | (no `<title>`, custom artwork) |
| 5 | Media (lives in `navbar-footer-section`, not the primary section) | `ic-filter` |
| 6 | You (profile) | avatar `<img>`, no svg icon |

`div[data-testid=navbar-calls-nux-anchor]` is an empty anchor for a calls tooltip.

---

## 4. Chat list column (`#side`)

```
div#side
 header[data-testid=chatlist-header]                  <- title bar: "WhatsApp" wordmark + menu + new chat
  header > div[data-testid=drawer-title-body] > h2
  span[data-testid=new-chat-prefetch-wrapper]         <- new chat button (icon wds-ic-new-chat-filled)
   (also a Menu button: icon ic-more-vert)
 div[data-testid=chat-list-search-container]
  input#_r_*[role=textbox][data-tab=3]                <- search box, icon ic-search
 div[data-testid=chat_list_filters_row][role=group]   <- filter chips
  div[data-testid=filter-button][role=none] > button#all-filter
  div[data-testid=filter-button] > button#label_item_1 ... #label_item_11   <- Unread, Favourites, Groups, user labels
  div > button#additional-filters                     <- "More lists" (ic-arrow-drop-down)
  div[data-testid=chat_list_filter_menu_portal]
 span[data-testid=chat-butterbar]                     <- banners (notifications permission etc.)
 div#pane-side                                        <- THE SCROLL CONTAINER
  button[data-testid=chatlist-panel-archived-button][data-tab=4]
   div[data-testid=cell-frame-container]              <- "Archived" row, icon ic-archive
  div[data-testid=chat-list]
   div[role=grid][aria-rowcount=N]                    <- N = total chats, not rendered rows
    div[role=row?]  (see 4.1)
  div[data-testid=chatlist-e2e-message]               <- "Your personal messages are end-to-end encrypted", icon ic-lock
```

### 4.1 One chat row (virtualized)
```
div[role=gridcell][tabindex=0][data-testid=list-item-<N>]      <- N = position among rendered rows
 div[tabindex=-1][aria-selected=true|false][data-chatlist-index=<index in full list>]
  div[data-testid=cell-frame-container]                         <- whole clickable row
   div  (avatar column)
    div > div > div
     img[width=48][height=48][aria-hidden=true][draggable=false][referrerpolicy=origin-when-cross-origin][src=blob:|https:]
   div  (text column)
    div[role=gridcell][aria-colindex=2]
     div[data-testid=cell-frame-title]                          <- NAME
      div > div > div > span[title="<name>"][dir=auto]          <- text node = name, `title` attr = name too
     div[data-testid=cell-frame-primary-detail]
      span[data-testid=chat-list-timestamp] > span              <- time / date
    div[data-testid=cell-frame-secondary]                       <- LAST MESSAGE LINE
     span[data-testid=last-msg-status]                          <- tick icons (wds-ic-read / wds-ic-delivered)
     span[data-testid=chat-msg-symbol]                          <- small type icon (photo, voice ...)
     span[data-testid=you-label]                                <- "You:" prefix
     span[data-testid=icon-unread-count]                        <- green unread badge
     span[data-testid=mute-notifications-refreshed]             <- muted bell (ic-notifications-off)
     (pinned chats show icon ic-push-pin)
  special row: div[data-testid=message-yourself-row]            <- "(You)" self chat
  status ring around avatar: [data-testid=chatlist-status-ring]
```
Group chats show icon `ic-group-filled` in the avatar placeholder when they have no photo.

---

## 5. Open chat column (`#main`)

```
div#main[data-testid=conversation-panel-wrapper]
 div[data-testid=stock-wallpaper-image]        <- wallpaper (CSS background-image, either stock doodle or your custom wallpaper)
 div[data-testid=stock-wallpaper-dim]          <- black overlay, rgba(0,0,0,.5) in dark theme
 div[data-testid=conversation-panel-file-drop-surface]
  header[data-testid=conversation-header]
   div[data-testid=conversation-info-header]
    div[data-testid=conversation-header-avatar] > div > img[width=40][height=40]
    button[data-testid=conversation-info-header-button][data-tab=6]    <- click opens info drawer
    div[data-testid=conversation-info-header-content]
     div > div[aria-labelledby]
      div[data-testid=conversation-info-header-chat-title-name]
       div > div > span[data-testid=conversation-info-header-chat-title][dir=auto]   <- NAME
       span[data-testid=you-label]                                       <- "(You)" on self chat
     span[data-testid=chat-subtitle]            <- "online" / "typing..." / group member names
   buttons: Search (ic-search), Menu (ic-more-vert), plus call buttons in some chats
  div[data-testid=conversation-panel-body]
   div[data-testid=conversation-panel-messages]   <- SCROLLER (see 6)
  footer
   div[data-testid=compose-box]
    ... (see 7)
```

---

## 6. Messages

```
div[data-testid=conversation-panel-messages]
 div[role=row]                                  <- date chips ("TODAY") and system rows also live here
 div[tabindex=-1][data-id=<HEX hash>][data-testid=conv-msg-<HEX hash>]     <- ONE MESSAGE ROW
  div[data-virtualized=true|false]               <- true = placeholder (height only), false = rendered
   div > div
    span                                         <- (incoming group) sender avatar column  (assumed: img lives near here)
    div[data-testid=msg-container]               <- the BUBBLE
     div > div
      span[aria-label="<Name>:"]                 <- sender label. Outgoing = "You:". In groups it holds the sender name
      div > div
       div[data-pre-plain-text="[hh:mm, d/m/yyyy] Name: "]   <- copyable block, contains time and sender
        div (media / link preview)
         div[data-testid=link-preview-container]
          div[data-testid=high-quality-layout]
          [data-testid=link-preview-thumbnail-jpeg] / link-preview-title / url-element / link-description
        div[data-testid=image-thumb] / media-url-provider      <- photos and videos
        span[data-testid=selectable-text][dir=ltr|rtl|auto]    <- MESSAGE TEXT (emoji are <img data-plain-text="❤️" data-testid=selectable-text>)
       div > div[data-testid=msg-meta][role=button]            <- time + ticks
        span[dir=auto] > span                                  <- time text
        span[aria-label="Read"|"Delivered"] (icon wds-ic-read / wds-ic-delivered)
     span[data-icon=tail-out]  / tail-in (assumed)             <- bubble tail svg, outgoing has `tail-out`
     div[data-testid=addon-bubble-container]                   <- reactions etc.
    div[role=button][aria-label=...]                           <- forward button (icon ic-fast-forward) shown next to media
```
Facts:
- **No `message-in` / `message-out` classes any more.** Direction is: outgoing bubbles contain a `tail-out` icon and a `You:` label.
- `data-id` is a salted hash, safe to use as a key during one session only.
- Messages are rendered lazily. Scrolling up inserts more rows at the top.
- Reply quotes, forwarded labels, polls, voice notes, stickers, documents and location cards use more `data-testid` values (audio, sticker, document ...). **(assumed, not captured)**

---

## 7. Composer (`footer`)

```
footer
 div[data-testid=compose-box]
  span
   div > div
    div[tabindex=-1]
     div > div                                   <- left buttons
      div[data-testid=chat_thread_expressions_button_slot]   <- Emoji/GIF/Sticker button (icon wds-ic-sticker-smiley), aria-label "Emojis, GIFs, Stickers"
      (Attach button: icon ic-attach-file, aria-label "Attach")
     div
      div[contenteditable=true][role=textbox][spellcheck=true][data-tab=10][data-lexical-editor=true]
          [data-testid=conversation-compose-box-input][aria-placeholder="Type a message"]   <- Lexical rich-text editor
     right: Voice message button (ic-mic) which becomes Send (icon send) when text exists
 input                                           <- hidden file input
```
The editor is **Lexical**. Do not set `.textContent`; use `document.execCommand('insertText')` or dispatch input events if you must write into it.

---

## 8. Right drawer (contact / group info)

Opens when you click the header button. Empty `div[data-testid=drawer-right]` otherwise.

```
div[data-testid=drawer-right]
 div[data-testid=chat-info-drawer]
  header
   button (icon ic-close, aria-label "Close")
   div[data-testid=contact-info-header] > h2 > span > span       <- NAME (text)
  section
   div > svg[width=120] > g > image[href=https://media-...][width=100% height=100%]   <- BIG PROFILE PICTURE (SVG <image>, not <img>)
   mask#_r_*                                      <- round clip for the picture
   span[data-testid="contact-info-subtitle selectable-text"]   <- phone number / "~Name" / member count
   div[data-testid=section-phone-number]
   h2 + span[data-testid=selectable-text]         <- "About" text (emoji are <img data-testid=selectable-text>, 20x20)
   div[data-testid=block-media-links-docs][role=button]
   div[role=dialog] > div[data-testid=media-gallery]  (canvas thumbs: media-canvas, media-canvas-img)
   div[data-testid=block-starred-messages][role=button]
   div[data-testid=contact-info-dm-setting-row]   <- disappearing messages
   div[data-testid=contact-info-acp2-setting-row] <- advanced chat privacy
   div[data-testid=chat-theme-row]                <- chat theme
   li-favorite / li-lists / li-export-chat / li-clear-chat / li-delete-chat   <- action rows
```
The panel loads asynchronously: first a `loading-spinner`, then the content (about 1-2 s).

---

## 9. Icons (all inline SVG)

Every icon is `<svg viewBox="0 0 24 24" width=.. height=..><title>NAME</title><path fill="currentColor" d="..."/></svg>`.
`currentColor` means you recolor with plain CSS `color`. The `<title>` is a stable identifier, which is why the extension swaps icons by title.

Seen so far (`wds-` = new design system, `-filled` = solid variant):

`wds-ic-chat-filled` `ic-call` `wds-ic-status` `wds-ic-channels` `wds-ic-communities` `ic-filter` `ic-more-vert` `wds-ic-new-chat-filled`
`ic-search` `ic-arrow-drop-down` `ic-archive` `ic-lock` `ic-attach-file` `wds-ic-sticker-smiley` `ic-mic` `ic-close` `ic-perm-media` `ic-grade`
`wds-ic-disappearing-messages` `ic-security` `ic-push-pin` `ic-notifications-off` `ic-group-filled` `ic-description` `ic-fast-forward`
`wds-ic-read` `wds-ic-delivered` (ticks) `tail-out` (bubble tail) `wa-wordmark` (logo, viewBox 0 0 104 28, `data-icon=wa-wordmark`).

Not every svg has a viewBox of 24. The wordmark and the loading spinner do not. The spinner has `role=status`, no title.

---

## 10. Theming: CSS custom properties

Colors are driven by CSS variables declared on `:root` (with doubled hashed class selectors) and the theme class on `<body>`.
You can override them with a stylesheet that uses `!important` on `html, body`. About 3,350 variables exist. These are the ones that matter, with the stock **dark** values:

| Role | Variables (all set to the same color) | Stock dark |
|---|---|---|
| Accent (green) | `--WDS-accent` `--accent` `--icon-primary` `--icon-high-emphasis` `--WDS-content-action-emphasized` `--WDS-content-external-link` `--input-border-active` `--WDS-green-400` `--WDS-green-450` `--WDS-green-500` `--WDS-persistent-always-branded` `--WDS-persistent-activity-indicator` `--button-alternative` `--text-action` | `#21C063` |
| Accent soft | `--WDS-accent-deemphasized` `--accent-deemphasized` | `#103529` |
| Accent light | `--WDS-accent-emphasized` | `#D9FDD3` |
| Text on accent | `--WDS-content-on-accent` | `#0A0A0A` |
| Main background | `--WDS-surface-default` `--app-background` `--WDS-background-wash-inset` `--WDS-background-wash-plain` `--WDS-systems-chat-background-wallpaper` `--WDS-systems-chat-surface-tray` `--panel-background` `--WDS-neutral-gray-900` | `#161717` |
| Bars / elevated surface | `--navbar-background` `--WDS-surface-elevated-default` `--WDS-surface-emphasized` `--WDS-background-elevated-wash-*` `--WDS-components-surface-nav-bar` `--WDS-systems-bubble-surface-system` `--WDS-neutral-gray-850` | `#1D1F1F` |
| Incoming bubble | `--WDS-systems-bubble-surface-incoming` `--incoming-background` | `#242626` |
| Composer / input / higher elevation | `--WDS-systems-chat-surface-composer` `--WDS-surface-elevated-emphasized` `--panel-input-background` `--WDS-neutral-gray-800` | `#242626` |
| Outgoing bubble | `--WDS-systems-bubble-surface-outgoing` `--outgoing-background` `--WDS-green-750` | `#144D37` |
| Primary text | `--WDS-content-default` `--WDS-content-action-default` `--primary` `--primary-strong` `--primary-stronger` `--message-primary` | `#FAFAFA` |
| Secondary text / icons | `--WDS-content-deemphasized` `--secondary` `--icon` `--bubble-meta` `--bubble-meta-icon` `--input-placeholder` `--WDS-systems-bubble-content-deemphasized` | `rgba(255,255,255,.6)` |
| Read tick blue | `--WDS-content-read` `--icon-ack` | `#53BDEB` |
| Hover / pressed | `--WDS-surface-highlight` / `--WDS-surface-pressed` | `rgba(255,255,255,.1)` / `.2` |
| Borders | `--border-bubble` `--border-deeper` | `rgba(255,255,255,.1)` / `rgba(134,150,160,.15)` |
| Wallpaper pattern | `--WDS-systems-chat-foreground-wallpaper` | `rgba(255,255,255,.1)` |
| Bubble radius | `--chat-bubble-border-radius` | about `7.5px` |
| Sizes | `--header-height` `--global-panel-width` `--global-panel-width-expanded` `--chat-bubble-padding-vertical/horizontal` | |

Variables named `--x<hash>` are internal; ignore them.

Not driven by variables (needs a normal CSS rule):
- `#main` wrapper background is `#0A0A0A` (from a hashed var). The extension sets `[data-testid=conversation-panel-wrapper]{background-color:...}` and removes the dim overlay.
- Fonts (`font-family` is set on classes, so use `#app, #app *:not(svg)`).
- Message font size (target `[data-testid=selectable-text]` inside `[data-testid=msg-container]`).

Find which variable colors something, from the console:
```js
const el = $0;                                   // element selected in DevTools
const bg = getComputedStyle(el).backgroundColor;
const cs = getComputedStyle(document.body);
const names = new Set();
for (const ss of document.styleSheets) { try { for (const r of ss.cssRules) if (r.style) for (const p of r.style) if (p.startsWith('--')) names.add(p); } catch {} }
const probe = v => { const d = document.createElement('div'); d.style.color = v; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
[...names].filter(n => !n.startsWith('--x') && probe(cs.getPropertyValue(n).trim()) === bg);
```

---

## 11. Selector cheat sheet (what Privacy Custom Tweaks uses)

| Goal | Selector |
|---|---|
| Chat list scroller | `#pane-side` |
| Every rendered chat row | `[data-testid="cell-frame-container"]` |
| Name in a row | `[data-testid="cell-frame-title"] span[title]` |
| Last message line | `[data-testid="cell-frame-secondary"]` |
| Row avatar | `[data-testid="cell-frame-container"] img` |
| Open chat header name | `[data-testid="conversation-info-header-chat-title"]` |
| Header avatar | `[data-testid="conversation-header-avatar"] img` |
| Whole header text block | `[data-testid="conversation-info-header-content"]` |
| All messages | `[data-testid^="conv-msg-"]` or `[data-testid="msg-container"]` |
| Message text | `[data-testid="msg-container"] [data-testid="selectable-text"]` |
| Sender label (groups) | `[data-testid="msg-container"] span[aria-label$=":"]` |
| Photos / videos in chat | `[data-testid="msg-container"] img, video, canvas` |
| Typing box | `[data-testid="conversation-compose-box-input"]` |
| Info panel name | `[data-testid="contact-info-header"]` |
| Info panel picture | `[data-testid="chat-info-drawer"] section svg image` |
| Wallpaper layers | `[data-testid="stock-wallpaper-image"]`, `[data-testid="stock-wallpaper-dim"]` |
| Left rail buttons | `[data-navbar-item]` (primary section and footer section) |
| Hide one rail item (no class needed) | `#app div:has(> span > div > button[data-wapx-nav="calls"])` after tagging the button |
| Any icon | `#app svg` then read `svg > title` |

---

## 12. Re-inspecting WhatsApp yourself (VS Code + Chrome)

1. In Chrome open web.whatsapp.com, press `F12`, click the "select element" arrow, and click what you want.
2. Look for `data-testid`, `role`, fixed ids. Ignore the `x...` classes.
3. Dump all testids on the page:
   ```js
   [...new Set([...document.querySelectorAll('[data-testid]')].map(e => e.dataset.testid))].sort()
   ```
4. Dump all icon names:
   ```js
   [...new Set([...document.querySelectorAll('#app svg > title')].map(t => t.textContent))].sort()
   ```
5. Print a compact tree of any element (no hashed classes):
   ```js
   const tree = (e, d = 0) => [...e.children].map(c => '  '.repeat(d) + c.tagName.toLowerCase() + (c.dataset.testid ? `[${c.dataset.testid}]` : '') + (c.getAttribute('role') ? `{${c.getAttribute('role')}}` : '') + '\n' + tree(c, d + 1)).join('');
   console.log(tree($0));
   ```
6. Test a selector live: paste `document.querySelectorAll('YOUR SELECTOR').length` in the console.
7. Try CSS before coding it: in DevTools "Elements" add a rule, or paste a `<style>` via the console.

### Developing the extension in VS Code
1. Open the `wa-privacy-custom-tweaks` folder in VS Code. Edit `content.js` (all logic) and `popup/`.
2. `chrome://extensions` > Developer mode > Load unpacked (once). After each edit press the reload icon on the extension card, then reload the WhatsApp tab.
3. Debug: DevTools on the WhatsApp tab > Sources > "Content scripts" > your extension. `console.log` lines show in the page console.
4. Quick experiments without reloading: paste snippets into the page console. `window.__WAPX__` exists only when the code was injected by hand, not in the real extension.
5. Useful VS Code extensions: ESLint, Prettier, "Live Server" is not needed.

### Pitfalls to remember
- Re-apply after React re-renders (observe mutations, debounce).
- Keep a backup of the original value (text, `src`, svg innerHTML) so turning the extension off restores everything.
- Rows are reused when scrolling: check that the stored original still belongs to the node before restoring.
- Do not click chats from scripts to "test". Opening a chat sends read receipts.
- `aria-label` is localized. A user with Urdu / Arabic UI will not match `aria-label="Voice message"`.
- Avoid heavy work on every mutation. WhatsApp mutates the DOM constantly (typing indicator, timestamps).
