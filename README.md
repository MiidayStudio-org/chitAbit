# chitAbit - Developer Messaging & IDE Workbench

A real-time developer messaging platform combining a clean **Visual Studio Code IDE workbench** (Activity Bar, collapsible Explorer tree, editor tabs, breadcrumbs, and Catppuccin Mocha dark theme) with **Telegram-grade messaging features**, built with React, TypeScript, Tailwind CSS, Express, Socket.IO, Drizzle ORM, and WebRTC.

---

## Key Features

### 1. VS Code IDE Workbench UI
- **Activity Bar & Explorer Tree**: 48px Activity Bar (Explorer, Deep Search, Saved Messages, Developer Discovery, Profile, Settings) paired with a 240px Explorer sidebar (`#181825`) featuring custom Chat Folders (`All`, `Channels`, `DMs`, `Groups`, and user-created folders), right-click Mute/Archive actions, and a collapsible `ARCHIVED` section.
- **Editor Tabs & Breadcrumbs**: Multi-tab conversation bar (`#general.chat`, `@username.dm`, `Saved Messages.md`, `settings.json`) with a 28px breadcrumb strip displaying live registered member and online counts (`presence:sync`).
- **Dual-Identity Avatars**: Language-symbol badges (`TS`, `PY`, `SW`, etc.) that smoothly flip on hover to reveal uploaded profile photos.
- **Syntax Highlighting**: Powered by Shiki (`shikiHighlighter.ts`) with interactive code blocks, copy buttons, and `react-markdown` + `remark-gfm` rendering.

### 2. Core Messaging, Quoting & Rich Media
- **Multimodal Capture**: Send Markdown/code messages, `MediaRecorder` voice notes with live waveform & `1x / 1.5x / 2x` playback speed, and circular video notes.
- **Edit, Delete & Forward**:
  - Inline message editing (`edited` indicator).
  - Delete modal with **Delete for me** (local hide) and **Delete for everyone** (no time restriction).
  - Forward modal to any channel or DM with **Show sender name** or **Hide sender name (Anonymous forward)** toggle.
- **Reply & Partial Quoting**: Clickable reply headers that scroll to and highlight the target message, plus floating **Quote** buttons on highlighted text snippets.
- **Mentions, Hashtags & Spoilers**: `@username` autocomplete, clickable `#hashtag` filtering, and interactive `||spoiler||` reveal-on-click text.

### 3. Timing, Pinning, Polls & Stickers
- **Silent & Scheduled Dispatch**: Right-click or long-press `Send` (or use the composer toolbar) to **Send Silently** (`BellOff`) or **Schedule Message** via a background server dispatcher.
- **Saved Messages Reminders**: Scheduling a message inside **Saved Messages** triggers a reminder alert (`reminder:triggered`) at the scheduled time.
- **Pinned Messages Banner**: Cycle through multiple pinned messages directly below the breadcrumb bar.
- **Polls & Quizzes**: Use `/poll` or the composer Poll button to create single/multiple-choice anonymous/public polls or Quiz mode questions with explanations, updated live over Socket.IO.
- **Stickers, Animated Reactions & GIFs**: Tabbed drawer supporting developer sticker packs, animated reactions, searchable dev GIFs, and custom sticker uploads.

### 4. WebRTC Calls, Live Streams & Large Files
- **1-to-1 Calls & Channel Live Streams**: Voice calls, video calls, screen sharing, and channel live streams rendered inside a VS Code split-editor media pane (`WebRTCCallPane`).
- **Resumable Chunked Uploads**: 5 MB multipart upload pipeline supporting files up to 2 GB (or 4 GB with Pro Storage Tier enabled), with pause/cancel controls, Compressed vs Original toggle, and optional media self-destruct timers (`5s`, `15s`, `1m`).
- **Custom Media Lightbox & PiP**: Fullscreen image/video viewer with `0.5x` to `2x` playback speed and native Picture-in-Picture (`PiP`) mode.

### 5. Privacy, Security & Developer Discovery
- **Secret Chats (E2EE)**: Web Crypto API ECDH P-256 + AES-GCM-256 encrypted 1-to-1 chats with configurable self-destruct timers (`5s`, `1m`, `1h`, `1d`), disabled forwarding, and blur-on-unfocus protection.
- **Security & Privacy Controls**: App Lock passcode gate, Two-Step Verification (2FA PIN), Active Sessions revoker, and granular `Everyone / Contacts / Nobody` controls for Last Seen, Profile Photo, Who Can DM, and Who Can Call.
- **Developer Discovery**: Location-based developer directory (`Vasai-Virar`, `Mumbai`, `Bengaluru`, `Pune`, `Remote`) synced with live Socket.IO online status dots.

---

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons, Shiki, `react-markdown`
- **Backend**: Node.js, Express, Socket.IO, Drizzle ORM, `tsx`
- **Database**: PostgreSQL (`pg`) with automatic local PGlite (`./data/pglite`) fallback when `DATABASE_URL` is unset
- **Real-Time Media & Crypto**: WebRTC, Web Audio / `MediaRecorder`, Web Crypto API (ECDH P-256 / AES-GCM-256)
- **AI Assistant**: Google Gemini API (`@google/genai`)

---

## Quick Start

### 1. Prerequisites
- Node.js 20 or 22 LTS and npm.
- Optional: A PostgreSQL connection string (`DATABASE_URL`). If omitted, the server automatically uses local embedded PGlite storage under `./data/pglite`.

### 2. Environment Setup
Copy `.env.example` to `.env` and configure as needed:
```env
PORT=3001
JWT_SECRET=replace_with_a_long_random_secret
# Optional: defaults to local PGlite if omitted
# DATABASE_URL=postgresql://user:password@host:5432/postgres
# Optional: enables live Gemini AI replies for DevBot
# GEMINI_API_KEY=your_gemini_api_key
```

### 3. Install & Run Development Servers
```bash
npm install
npm --prefix server install
npm --prefix client install
npm run dev
```
- Frontend (Vite): `http://localhost:5173`
- Backend (Express + Socket.IO): `http://localhost:3001`

### 4. Build & Lint
```bash
npm --prefix server run build
npm --prefix client run lint
npm run build
```

---

## License
This project is licensed under the [MIT License](./LICENSE).
