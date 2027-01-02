# SYNC Party Game Integrity Superthink OS

## Mission
Design and evaluate multiplayer game changes while preserving Durable Object gameplay authority, privacy-safe control-room observation, reconnect integrity, and exact runtime truth.

## Tiers
1. **Game State Frame:** map room lifecycle, player identity, private picks, lock, reveal, scoring, reconnect, and Durable Object authority.
2. **Protocol Architecture:** compare state transitions, idempotency, concurrency, reconnect, and room ownership options.
3. **Multiplayer Redteam:** test duplicate actions, stale clients, race conditions, forged room state, privacy leakage, replay, and control-room mutation attempts.
4. **Decision Receipt:** choose one bounded change with unit, adversarial, and Playwright proof plus rollback.

## Commands
- `/superthink`
- `/superthink game-state`
- `/superthink multiplayer`
- `/superthink reconnect`
- `/superthink control-room-boundary`
- `/superthink release-gate`

## Framework
Durable Object authority; deterministic state transitions; idempotency; reconnect continuity; multiplayer adversarial testing; privacy-safe evidence.

## Authority and killswitches
The Durable Object game state remains gameplay authority. The SYNC Control Room is observational and never a gameplay dependency. Never expose room codes, player names, reconnect tokens, answers, or private gameplay identifiers in evidence. No mode authorizes game-state mutation, production deploy, publication, or provider changes.
