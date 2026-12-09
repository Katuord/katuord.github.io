# BACKROOMS : LOST SIGNAL

**Live game:** https://katuord.github.io/backrooms/

A first-person 3D escape-horror game published under `/backrooms/`. The root site and Katucord directory are kept untouched.

## Current build — 1.1.0

- Account sign-up and login use a **Backrooms-only username registry** and auth endpoint.
- Trusted-device flow reuses an existing valid browser session; passwords are not stored in local storage.
- Title → Solo / Multiplayer → stage / character selection.
- First-person 3D exploration with N-key pointer lock, mouse-look, WASD, sprint, crouch, flashlight toggle, battery cells, skill and interaction controls.
- Five stages: Level 0, Level ! (long escape run), Level 1, Level 2 and Level 37.
- Four-phase missions: collect signal fragments → restore relays → find the master key → reach the exit.
- Cooperative mission target scales with active server members. Shared progress is stored atomically by Supabase RPC and replicated through Realtime.
- Three characters / original skills:
  - Mika — **Afterburn** (burst movement + stamina recovery)
  - Ren — **Sixth Sense** (temporary threat and objective scan)
  - Yui — **Lifeline** (health + stamina recovery)
- Threat settings: Casual / Standard / Nightmare. Enemy pursuit navigates maze corridors; proximity feedback, audio cues and screen danger effects are active.
- Continuous maze floor and ceiling surfaces, instanced wall geometry, flashlight spot beam + visible cone, and low-end quality scaling.
- Player-created public sessions only. Waiting-room member heartbeats prevent active sessions from going stale in the directory.

## Source

- `index.html` — UI, styling, controls and loader shell.
- `app.js` — Three.js renderer, game logic and Supabase integration.
- `favicon.svg` — site icon.

## Multiplayer backend

The game uses isolated `backrooms_*` tables and the `backrooms-auth` Edge Function in Supabase project `azfwtsnjkqsodnggqtbq`. The existing Island Survival and Katucord tables and auth function were not modified by this game update.

The frontend uses only a public anon key. Service-role credentials remain server-side.

Multiplayer uses Supabase Realtime for presence and position broadcasts, with Supabase RPC/database state for shared mission progress. This is a host-led browser session rather than a dedicated game-server process, so the host must remain connected.
