# Sync Party

Sync Party is a reusable real-time multiplayer party-game system. The product identity is competition-independent: players join quickly, make private choices under time pressure, reveal together, score from one authoritative room state, and replay without rebuilding the room.

## North Star

Ship the most reliable, memorable multiplayer room loop we can prove end to end: create → join → choose → reveal → score → replay.

## Immediate mission: Handshake

The first release gate is the Handshake **Create a Multiplayer Game with OpenAI** mission.

Required public path:
- its own public URL
- room-code joining
- no login
- no app install
- phone and laptop support
- reusable/replayable multiplayer rooms
- synchronized player screens

Handshake-specific proof is tracked in `docs/audits/2026-09-24-handshake-multiplayer-audit.md` and `docs/PROOF-LEDGER.md`.

## Secondary competition adapter: Amazon Appdev 2026

Fire TV, Alexa+, AWS, 10-foot UI, and Amazon-specific judging/evidence are a separate adapter track. They must not redefine or block the core web multiplayer engine or Handshake release path.

Amazon-specific guardrails remain in `docs/HACKATHON-CONTRACT.md` and `docs/FRICTION-LOG.md`.

## Editions

SYNC ships as three editions with one rule each and their own look (`docs/SYNC_VISUAL_FINGERPRINTS.md`). This repository is the Live Site edition **and the game authority**: the `GameRoom` Durable Object owns room state for every edition that plays live rooms.

| Edition | Mechanic | Repository | Runtime |
|---|---|---|---|
| Live Site SYNC | survive the pressure — arena spectacle | this repo | `sync-party-game` Worker |
| CHATGPT SYNC (Chat Edition) | predict the room — AI-hosted cobalt chat | [`jussray/Chat-Sync`](https://github.com/jussray/Chat-Sync) | live same-origin client at `https://sync.jussco.company/chat/`; historical `sync-party.p9s5nbwqyt.chatgpt.site` mirror is retired/404 |
| LOVABLE SYNC | match the vibe — warm human chemistry | [`jussray/Loveable-Sync`](https://github.com/jussray/Loveable-Sync) (mirror of Lovable-connected [`jussray/sync-playtest`](https://github.com/jussray/sync-playtest)) | `sync-playtest.lovable.app`, own Supabase backend |

`public/chat/` is the currently verified live Chat Edition at `/chat/` on the authoritative SYNC Worker. `jussray/Chat-Sync` remains the static client/design source. The historical ChatGPT Site mirror is retained only as retired evidence; `CHAT_SITE_ORIGIN` stays unset until a new Sites publication returns a concrete origin and live readback succeeds. Any future mirror activation must update the origin and CORS proof in the same change.

## Core product contract

- 2–8 players
- room-code join
- separate player identity from connection identity
- authoritative shared state
- reconnect after refresh/drop
- hidden choices before reveal
- synchronized reveal and scoring
- replay/rematch without recreating the room
- light/dark mode
- party music/SFX with escalating countdown pressure and mute/accessibility controls

## Proof policy

A feature is not done because code exists. It is done only when the real user path is verified and the evidence is recorded in `docs/PROOF-LEDGER.md`.

Use four states only: `VERIFIED`, `INFERRED`, `UNKNOWN`, `BLOCKED`.

For UI/runtime work, preserve browser evidence. For Amazon-device claims, preserve Amazon runtime or simulator evidence separately. Never fabricate green status, hide failing signals, or substitute mocks for the real submission path.

## Repository authority

- Authoritative repository: `jussray/sync-party-game`
- Default branch: `main`
- Owner / final product authority: `@jussray`
- Evidence record: `docs/PROOF-LEDGER.md`
- Competition routing: `docs/COMPETITION-MATRIX.md`

## Rights

Public repository visibility is not a license grant. See `COPYRIGHT.md`. Separately identified components may receive an explicit open-source license later when that serves the product strategy.
