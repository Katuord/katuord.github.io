# MovieMaker Web — Chromebook video editor

Live app: https://katuord.github.io/moviemaker/

A browser-based, YMM4-inspired video editing workspace. It runs on ChromeOS in Chrome and is published from the `moviemaker/` folder of `Katuord/katuord.github.io`.

## Current online features

- Reuses the shared Katucord username/password account system.
- Username registration and login (no email address is requested in the app).
- Optional trusted-browser sign-in persistence. The browser stores the Supabase session persistently only when the trust checkbox is enabled. Clearing Chrome site data or signing out requires signing in again.
- Cloud save for private projects.
- Public project sharing with descriptions, thumbnails, comments and likes.
- Username search, friend requests and accepted-friend direct messages.
- Private media bucket with per-user project folders and row-level access policies.

## Editing features in this browser build

- Multi-layer timeline, clips, trimming, splitting, moving, copying and deleting.
- Preview canvas, playback controls, frame stepping and zoom.
- Images, video, audio, text, browser speech, shapes and scene transitions.
- Intermediate points and per-parameter easing, including editable cubic Bezier curves.
- Basic visual and audio effects, local project save/load, and browser-based WebM export where supported.

## Important compatibility notes

This is an independent browser editor inspired by YMM4 workflows, not the YMM4 application itself. It does not currently read or write native `.ymmp` projects, run Windows YMM4 plugins, or provide complete parity with every YMM4 effect, voice engine, interaction, and export option. Browser media codecs, memory limits and Chromebook performance vary. Large source files may need to be reduced before uploading.

## Architecture and security

- GitHub Pages serves this static app.
- Supabase Auth / the existing `katucord-account` Edge Function handles shared Katucord username registration and login.
- Supabase Postgres stores projects, likes and comments; Row Level Security restricts reads and writes.
- The `moviemaker-assets` Storage bucket is private. Project media is uploaded under the authenticated user's UUID and signed URLs are generated for authorized readers.
- Only the Supabase Publishable Key is present in browser code. Never put a Supabase secret or service-role key into this repository.

## Development

`index.html` is a tiny loader that fetches eight numbered Base64 gzip chunks, joins them, decompresses them with the browser's `DecompressionStream`, then loads the full HTML app. To replace the editor, gzip the complete HTML document, Base64-encode it, and split the result into the same eight chunks.
