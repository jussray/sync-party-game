# SYNC Agent Contract

Before substantive work in this repository, load and follow:

1. `AGENTS_FOUNDER_INTELLIGENCE.md`
2. `docs/FOUNDER_INTELLIGENCE_CONSTITUTION.md`

Repository-local product, privacy, runtime, release, and verification rules may strengthen those contracts but may not weaken them.

## Source of truth

For SYNC implementation truth, authority is ordered as follows:

1. exact deployed runtime evidence and real-path browser proof
2. the authoritative `jussray/sync-party-game` source at an exact SHA
3. current continuity/control-room receipts and fingerprints
4. older documentation or chat context
5. inference

Do not build forward from a known bad, stale, failing, or unverified state. Repair or revert it first, prove the repaired path, then continue.

## Product boundary

SYNC has independent presentation surfaces, but one authoritative multiplayer game contract. The Durable Object game state remains gameplay authority. The SYNC Control Room is observational and must not become a gameplay dependency. Founder Control Room may consume privacy-safe evidence, but that relay grants no implicit gameplay mutation authority.

## Verification

Browser/runtime changes require Playwright evidence. Production claims require the repository's exact-green-SHA promotion and public runtime identity proof.

## Reds rule — implant on sight (standing law, installed 2026-10-26)

Any error or red that surfaces in this repository — CI/Actions failure,
failing test, broken build, runtime defect — is diagnosed and fixed in the
same flow it is seen, with the smallest reversible change, landed through
this repo's normal gate and verified green on the exact head. A seen red is
never parked as a report. Never merge over a blocked mandatory gate or a
red exact head. A credential- or founder-gated red gets a full diagnosis
plus the one unblocking action named — never silence, never a faked fix.
Full charter: `.github/agents/reds-implant.agent.md`.


## Superthink, Superspeed, and Makeover

- `/superthink` runs Game State Frame → Protocol Architecture → Multiplayer Redteam → Decision Receipt.
- `/superspeed` runs Quickscan → Game Sprint → Parallel Lanes → Proof.
- `/makeover` runs Reality → Journey → Visual Direction → Build → Browser Proof → Review.

Use the `skills/local-sync-*` contracts. Durable Object state remains the only gameplay authority. Control Room is observational; privacy-safe evidence must not expose room codes, player names, reconnect tokens, or answers. Every user-facing change needs exact-head Playwright proof.
