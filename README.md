# WA Custom Cloak - blur chats, themes, wallpapers & nicknames for WhatsApp Web

![Manifest V3](https://img.shields.io/badge/Manifest-V3-7c5cff) ![Chrome](https://img.shields.io/badge/Chrome-Edge%20%7C%20Brave-22d3ee) ![No tracking](https://img.shields.io/badge/tracking-none-2ea44f) ![License](https://img.shields.io/badge/license-MIT-blue)

**WA Custom Cloak** is a free, open source **WhatsApp Web privacy extension** for Chrome, Edge and Brave.
Blur chats with one click (**panic blur**), lock WhatsApp Web with a PIN, set a **custom chat wallpaper**, change themes and icons,
and give contacts **private nicknames** that only you see. No account, no servers, no tracking. Everything stays in your browser.

> Unofficial add-on. Not affiliated with, endorsed by or sponsored by WhatsApp or Meta. "WhatsApp" is a trademark of its owner.

<p align="center">
  <img src="docs/screenshots/popup.png" alt="WA Custom Cloak popup with panic blur button" width="300">
  <img src="docs/screenshots/panel-privacy.png" alt="Privacy tab: blur names, previews, photos and messages" width="340">
</p>

## Why use it
- **Hide chats from people nearby**: blur names, previews, photos, messages and the typing box. Hover to peek.
- **Panic blur** (Alt+Shift+H): blur everything instantly when someone walks up.
- **PIN lock** (Alt+Shift+L): cover WhatsApp Web when you step away.
- **Custom chat wallpaper**: 12 presets, your own picture, color or gradient, for all chats or one chat.
- **Private nicknames, pictures and tags** for contacts. Nobody else sees them.
- **Themes and icon packs**: dark/light looks, custom colors, Line, Bold, Duotone, Emoji icons.
- **Private by design**: local storage only, no network calls, no analytics. See [PRIVACY.md](PRIVACY.md).

## Screenshots
| Wallpaper | Icons | Contacts |
|---|---|---|
| <img src="docs/screenshots/panel-wall.png" width="260" alt="Custom WhatsApp Web chat wallpaper picker"> | <img src="docs/screenshots/panel-icons.png" width="260" alt="WhatsApp Web icon packs"> | <img src="docs/screenshots/panel-contacts.png" width="260" alt="Private contact nicknames and tags"> |

## Install (unpacked)
1. Download or clone this repo: `git clone https://github.com/muhammad-talha-adil/wa-privacy-custom-tweaks.git`
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the project folder.
4. Open https://web.whatsapp.com. A shield button appears at the bottom right. No reload needed.

Works in Chrome, Microsoft Edge, Brave and other Chromium browsers.

## FAQ
**Is it safe?** It has no network code, no remote scripts, and only runs on web.whatsapp.com. Read the source, it is one file.
**Does it read my messages?** No. It only changes how the page looks, locally.
**Can others see my nicknames or wallpaper?** No, changes exist only in your browser.
**Does it work for WhatsApp Desktop?** No, only WhatsApp Web in the browser.

## Features
**Privacy** - blur contact names, message previews, profile pictures, messages, photos/videos, typing box.
Blur strength, unblur on hover, blur when the window loses focus, panic blur (Alt+Shift+H).
Per-chat override: always blur or never blur chosen chats. Hide the typing/online line, unread badges and read ticks.
**PIN lock** - lock screen after N idle minutes, on opening WhatsApp, or on demand (Alt+Shift+L). It is a privacy cover, not strong security.

**Theme** - 8 presets plus your own colors (accent, background, header/side bar/composer, bubbles, text). Bubble roundness, font,
message text size. Chat wallpaper has its own **Wallpaper** tab: 12 ready-made looks, your own color, gradient or picture, a darken slider, for all chats or just the open chat.

**Icons** - replace WhatsApp's icons with another bundle: Line, Bold, Duotone, Soft fill, Emoji (or one custom color).

**Contacts** - per chat: private nickname, profile picture, emoji tag and color bar in the chat list, privacy mode, wallpaper.
Shown in the chat list, chat header, contact-info panel and group sender names/avatars, only while the extension is enabled.
Switch the extension off from the toolbar icon and WhatsApp is fully stock again. Nobody else sees these changes.

**More** - hide Calls / Status / Channels / Communities / Meta AI / Media from the left rail. Export and import settings.
Save to / load from Chrome sync (settings, nicknames and tags; not pictures or the PIN).

## Use
- Toolbar icon: master on/off, open panel, panic blur.
- Shortcuts: Alt+Shift+S panel, Alt+Shift+H panic blur.
- Contacts tab: open a chat, press "Use the open chat", set nickname, picture, privacy, tag or wallpaper, then Save.
  You can also type or pick any name from your chat list.
- Import replaces your current settings with the file's content.

## Files
- `WHATSAPP_DOM.md` - detailed map of WhatsApp Web's DOM, selectors, icons and CSS variables (for editing in VS Code)
- `manifest.json` - extension manifest
- `content.js` - everything that runs inside WhatsApp Web (blur, theme, icons, contacts, settings panel)
- `popup/` - toolbar popup
- `icons/` - extension icons

## Notes
- WhatsApp changes its page structure from time to time. Selectors are in `content.js` (`buildCSS`, `syncDP`).
- Nicknames match the chat's name exactly as WhatsApp shows it. If you rename the contact in your phone, set it again.
- Nicknames and pictures also apply to the contact-info panel and to sender names and avatars in groups. These two paths were
  checked against a copy of WhatsApp's markup, not a live group chat, so report it if one does not work.

## Ideas backlog (not built yet)
- Compact chat list. WhatsApp's list is virtualized with fixed row heights, so shrinking rows needs a careful approach
- Per-chat bubble colors
- Auto-unblur only the chat you are typing in
- Quick-reply snippets with a slash command
- Time-of-day theme switching (light by day, dark by night)
- Block link-preview thumbnails
- Export the open chat to text (only reads what is rendered, so scroll first)
- Search inside the open chat with highlight
- Not possible from an extension: hiding read receipts (they are decided on WhatsApp's servers).
  Avoid anything that sends messages automatically, it can get a number banned.
