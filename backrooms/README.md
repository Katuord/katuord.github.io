# BACKROOMS : LOST SIGNAL

Public URL: https://katuord.github.io/backrooms/

This directory hosts the game under /backrooms/ so the repository's existing root page remains untouched.

## Files
- index.html — GitHub Pages bootstrap / loader
- backrooms-source.zip.b64 — base64-encoded ZIP containing the full game build

The loader fetches the archive, decodes it in the browser with JSZip, and starts the game without changing the repository root app.

## Backend
- Supabase Project Ref: azfwtsnjkqsodnggqtbq
- API URL: https://azfwtsnjkqsodnggqtbq.supabase.co
- The browser uses only a publishable key. Never put a service-role / secret key in this repository.
- The Supabase dashboard project display name still needs to be changed to main-katuo. The Project Ref and API URL remain unchanged.

## Multiplayer
Players create rooms; there are no seeded/default Backrooms rooms. The global list is backed by Supabase tables and Realtime. This is currently a host-led Realtime session, not a dedicated server process; the host needs to remain connected.
