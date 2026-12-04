# Katucord — Community, Chat & Play

Katucord is a Japanese-first community chat prototype with a Discord-inspired desktop/mobile layout.

## Live site

- GitHub Pages: https://katuord.github.io/katucord/
- Source folder: https://github.com/Katuord/katuord.github.io/tree/main/katucord

## Supabase project

- Project: `Katucord`
- Region: `ap-northeast-1` (Tokyo)
- Project URL: `https://ohxemdydaurbbtkihbat.supabase.co`
- Browser key: the Supabase Publishable Key in `config.js`. It is designed for public browser use when paired with RLS.
- JS client: Supabase JS v2 from the jsDelivr CDN.

Never put a Supabase `service_role` or secret key in this repository.

## Online features in this build

- Supabase email/password sign-up and sign-in, plus email magic-link login.
- Automatic profile loading and profile updates.
- Create servers, categories, channels, and gradient roles in Postgres.
- Load server/channel messages from Postgres and update the currently open channel through Supabase Realtime.
- Search users by Katucord username, send friend requests, and accept incoming requests.
- Create friend-only DMs and send/load DM messages with Realtime updates.
- Share YouTube links as persisted chat messages; the embedded player is local to the viewing page.

## Prototype / not yet multiplayer

- Voice channels and 1:1 calls are not yet connected peer-to-peer. They still need WebRTC signaling and a TURN service.
- Game screens (original boss battle, drawing, typing) are playable as local prototypes. Shared game state, invitation/join flow, and Gartic-style relay rounds still need Realtime game logic.
- YouTube playback-position synchronization is not implemented.
- Trusted-device enforcement/session revocation, image/file upload UI, and server-invite acceptance still need implementation.
- Server discovery, moderation/reporting, rate limiting, and accessibility/localization review are still needed before a broad public launch.

## Supabase Auth settings required for GitHub Pages

In Supabase Dashboard → Authentication → URL Configuration, set:

- Site URL: `https://katuord.github.io/katucord/`
- Additional Redirect URLs: `https://katuord.github.io/katucord/**`

Email confirmation and password requirements can be configured in Authentication → Providers → Email. For passwordless login, use the email-link option in Katucord.

## Deploy

This site lives under `/katucord/` in the `main` branch of `Katuord/katuord.github.io`. The app bundle is `app.html.gz.b64`; `index.html` expands it in modern browsers that support the Gzip DecompressionStream API.

## Security

RLS is enabled on every public table and anonymous Data API access is revoked. The browser key is a Supabase Publishable Key, not a secret. Keep all service-role/secret keys out of browser code and public GitHub repositories.