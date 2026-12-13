# SYNC ChatGPT Site Authority Contract

Site name: **SYNC**  
Tagline: **Think alike. Beat the clock.**

## Role of this repository

`jussray/sync-party-game` is the authoritative Live Site game repository and multiplayer room-state authority for the SYNC family.

The ChatGPT Site is a **presentation/publication surface**. It is not allowed to become game-state authority, deployment authority, or a substitute backend.

Truth surfaces remain separate:

- Repository truth: this repository, default branch `main`
- Presentation truth: the successfully published ChatGPT Site
- Runtime truth: the actually deployed multiplayer runtime and its observed receipts

## Site product contract

The Site must open as a game, not as a dashboard, control room, documentation portal, generic repo viewer, or hackathon landing page.

Primary loop:

`CREATE → JOIN → CHOOSE → REVEAL → SCORE → REPLAY`

Use the existing frontend as visual DNA, especially:

- `public/index.html`
- `public/styles.css`
- `public/app.js`

Preserve the identity:

- `✦ SYNC`
- `SYNC ✦ Think alike. Beat the clock.`

Mobile width around 390px is a first-class target. No horizontal scrolling. Theme and sound controls remain clear. Reduced-motion preferences must be respected.

## Runtime boundary

The Site must not implement fake multiplayer state to appear functional.

Authoritative multiplayer architecture remains:

- Worker: `src/worker.js`
- Durable Object binding: `ROOMS`
- Durable Object class: `GameRoom`
- static assets: `./public`
- API namespace: `/api/*`

If a Site build cannot safely reach the verified runtime, it may show a polished preview state, but it must label that state as preview-only.

## Evidence contract

Only these states may be used for technical claims:

- `VERIFIED`
- `INFERRED`
- `UNKNOWN`
- `BLOCKED`

`UNKNOWN` never becomes `VERIFIED` by inference.

A production URL or deployment is `VERIFIED` only when tied to observed deployment/runtime evidence. A historical verified runtime does not prove that the current `main` head is deployed.

The Site may expose a secondary **BUILD PROOF** area containing repository, source commit, last verified evidence, runtime status, and deployment status. This must not dominate the game.

## ChatGPT Site publication state

No new ChatGPT Site origin is recorded in this repository yet.

Until a Sites publication action returns a concrete origin and readback proves the deployed Site:

- Site origin: `UNKNOWN`
- Site publication status: `UNKNOWN`

Do not reuse a retired or historical `*.chatgpt.site` hostname as though it were the new Site.

## Family routing

- Live Site SYNC / game authority: `jussray/sync-party-game`
- Chat SYNC client: `jussray/Chat-Sync`
- LOVABLE SYNC connected source: `jussray/sync-playtest`
- LOVABLE SYNC mirror: `jussray/Loveable-Sync`

Each edition keeps its own visual fingerprint and mechanic. Shared standards do not authorize cross-edition state ownership.

## Control-room peer routing

- Authority/evidence host: `jussray/founder-control-room`
- Bounded reasoning/decision host: `jussray/chief-ai-machine`
- Continuity/evidence-lineage peer: `jussray/solcontinuity`
- Behavior/workflow routing host: `jussray/promptos`

SolContinuity preserves continuity and evidence lineage only. It does not create gameplay, merge, deploy, publish, provider-mutation, or release authority.

## Trust boundary

Never expose or publish secrets, tokens, deployment credentials, private environment variables, administrative controls, or private user data.

Do not add cross-site fingerprinting or tracking. Continuity should use privacy-safe first-party mechanisms and pseudonymous identifiers only where necessary.

The Site must not write back to GitHub merely because it can read repository truth.
