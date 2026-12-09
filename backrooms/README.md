# BACKROOMS : LOST SIGNAL

**Live game:** https://katuord.github.io/backrooms/

A browser-based 3D Backrooms escape-horror game, published under `/backrooms/` so the repository root site and Katucord remain untouched.

## Current build

- Account creation and sign-in with username + password.
- Trusted-device flow: a valid Supabase session is reused on the same browser; passwords are never stored locally.
- Title → Solo / Multiplayer → stage / character selection.
- 3D first-person exploration, flashlight, sprint, crouch, collectible objectives, exit interaction, enemy pursuit, HP and stamina.
- Levels 0, ! (Run for your life), 1, 2 and 37.
- Three survivors with distinct abilities: Mika / Overdrive, Ren / Echo Pulse, Yui / First Aid.
- Player-created global public sessions, waiting rooms, host start, join/leave, host transfer and realtime player-position broadcasts.
- Graphics presets with device-aware defaults and automatic downshift on sustained low FPS.

## Source files

- `index.html` — entry point, layout and UI.
- `app.js` — Three.js game and Supabase client.
- `favicon.svg` — site icon.

## Multiplayer backend

The game uses a separate set of `backrooms_*` tables and the `backrooms-auth` Edge Function in the existing Supabase project `azfwtsnjkqsodnggqtbq`. Existing Island Survival tables and functions were left in place. The frontend contains only the public anon key; service-role credentials remain server-side.

Public rooms are created by players. No demo or default rooms are seeded. Multiplayer currently uses Supabase Realtime for presence and position broadcasts; the host's browser remains the authoritative session starter.
