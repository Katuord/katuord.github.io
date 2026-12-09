# BACKROOMS : LOST SIGNAL

**Live game:** https://katuord.github.io/backrooms/

A first-person 3D escape-horror game published under `/backrooms/`. The repository root site and Katucord directory are kept untouched.

## Current build — 1.2.0

- Backrooms-only username registry and authentication endpoint. Usernames used by other games do not reserve the same name here.
- Trusted-device flow reuses a valid browser session on the same browser; passwords are never stored locally.
- Flow: title → Solo / Multiplayer → stage selection → survivor selection.
- First-person mouse-look: press **N** to toggle pointer lock; mouse movement turns the camera. WASD movement, Shift sprint, Ctrl quiet crouch, F flashlight, Q skill, E interact, Esc pause.
- Five playable stages: Level 0, Level ! (long escape run), Level 1, Level 2 and Level 37.
- Long-form four-phase objectives: recover signal fragments → reactivate relays → find the master key → reach the exit.
- Multiplayer objectives scale with active members. Each signal fragment has a shared unique ID; collecting it removes it for every player. Relay activation is also unique and shared through Supabase RPC + Realtime.
- Three survivors with original ability names:
  - Mika — **Afterimage**: burst movement and stamina recovery.
  - Ren — **Clairvoyance**: temporarily reveals signal fragments, relays, master key and entity through walls.
  - Yui — **Sanctuary**: restores health and stamina.
- Flashlight spot beam, visible light cone, on/off control, battery drain and collectible replacement cells.
- Threat modes: Casual / Standard / Nightmare. The entity patrols when calm, reacts to player proximity/noise, and detects crouching players at a shorter range. Sprinting increases detection range.
- Entity proximity vignette and warning HUD, heartbeat/audio cues, animated elongated creature model.
- Longer Level ! corridor with red emergency lighting, structural arches, obstacles, relays, batteries and a master-key objective.
- Seam-reduced maze geometry: continuous floor/ceiling surfaces, horizontal wall-run meshes, atmospheric dust particles and device-adaptive rendering quality.
- Multiplayer waiting rooms with live member heartbeats, real player avatars, host handoff, shared mission state and globally listed player-created servers only.

## Source

- `index.html` — UI, styling, HUD, touch controls and page shell.
- `app.js` — Three.js renderer, game logic and Supabase integration.
- `favicon.svg` — site icon.

## Multiplayer backend

Uses isolated `backrooms_*` tables and the `backrooms-auth` Edge Function in Supabase project `azfwtsnjkqsodnggqtbq`. Existing Island Survival and Katucord auth functions and tables were not modified by this game build.

The browser uses only a public anon key. Service-role credentials remain server-side.

Multiplayer uses Supabase Realtime for presence, player positions and mission snapshots, with SECURITY DEFINER RPCs for room operations and shared mission progression. This is a host-led browser session rather than a dedicated game-server process, so the host needs to remain connected.
