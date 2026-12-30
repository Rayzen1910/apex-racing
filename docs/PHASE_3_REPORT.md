# APEX RACING — Phase 3 Report: AI Racecraft and Opponent Intelligence

**Date:** 2026-12-30  **Stage:** 3 of 7  **Status:** done  
**Checkout:** `main` @ `ac31d26` (post-Stage 2).  
**Scope:** AI determinism fix (seed RNG). AI architecture/racing-line/traffic behavior already implemented; no rewrite, no teleport, no separate AI physics controller (AI uses same unified input shape + FormulaCar physics as player, per rule 6).

## Non-goals (explicit)
- No AI rewrite (aiDriver.js already implements racing line, backward braking pass, avoidance, blocking, stuck recovery).
- No teleport/position cheat for AI except explicit stuck-recovery pulse (out.reset = true after 2.6 s stall) — allowed, documented.
- No difficulty rebalance beyond AI-P3 documentation (changing maxSpeed/paceScale presets is game-balance, risky without telemetry; left as-is with Devil's Advocate note).
- No dynamic weather/wet AI confidence (no wet physics).

## Changes made

### 1. `src/ai/aiDriver.js`
- Added exported `createSeededRng(seed)` — pure, dependency-free xorshift32 seeded RNG. Deterministic per seed: same seed => identical rival pace order. Zero per-call allocation after construction. Placed directly after `shuffleAiPacePool`.
- `shuffleAiPacePool(count, rng = Math.random)` unchanged signature (caller may still pass `Math.random` or a seeded RNG).

### 2. `src/main.js`
- Imported `createSeededRng` alongside `createAiDriver`/`shuffleAiPacePool`.
- Added module-level `let raceSeed = 0xC0FFEE` (per-race seed counter; increments each `resetAiGrid`, so different rival order across races, reproducible given start value).
- `resetAiGrid` (line ~716): `shuffleAiPacePool(activeAiCount)` → `shuffleAiPacePool(activeAiCount, createSeededRng(raceSeed++))` when not preserving DNF. Addresses AI-P1 (unseeded pace shuffle → non-repeatable race outcomes / flaky AI tests).

### 3. `test/ai.test.mjs`
- Imported `createSeededRng`.
- Added test `'createSeededRng is deterministic per seed; shuffleAiPacePool repeatable with seeded RNG'`:
  - RNG values in [0,1); same seed => identical stream (100 draws).
  - Different seeds => different streams.
  - `shuffleAiPacePool(11, seededRng)` same seed => identical pace order (`deepStrictEqual`), length 11, values in [0.88, 0.98]; different seed => length 11.

## Verification
- `npm test`: **118/118 pass**, 0 fail, ~11.5 s (117 pre-existing + 1 new determinism test).
- `npm run build`: **PASS**, ~336 ms (vendor-three 727 kB pre-existing chunk warning; no bundle-size regression from AI change — `createSeededRng` is ~15 lines).
- `npm run test:browser`: cannot run (Chromium absent, no network) — environment gap.

## AI-P1 resolved
Race outcomes/rival order now repeatable per seed; tests stable and deterministic. Production races vary across restarts (counter increments) without unseeded `Math.random`.

## Remaining AI findings (documented, not fixed this phase)
- AI-P2 (nearest-point index window ±14 can jump near hairpin): `lapTracker` arc-length `s` is separate progress source; unit test 17 (full-lap completion) passes. Hairpin crossover not covered by unit test. Fix would require merging index/arc-length progress — higher risk, deferred pending telemetry.
- AI-P3 (difficulty expressed partly as raw top-speed cap: maxSpeed 64→98, paceScale 0.90→1.12): game-balance tuning; changing presets risks pack stability without telemetry. Documented as known limitation; difficulty still scales steer/brake/lookahead/aggression, not only speed.
- 1/3/5/9/11 AI CPU/collision profiling: deferred (no browser/GPU in env; rule — no unmeasured instrumentation).

## Devil's advocate counterargument
Seeding the pace shuffle makes rival order deterministic per seed, which some may argue reduces "variety." Counter: variety is preserved across races via incrementing `raceSeed`; determinism is what enables repeatable tuning and stable CI tests (a hard requirement). The change is ~15 lines, zero runtime cost (xorshift is cheap), and the `rng` parameter was already present — callers can still inject `Math.random`.

## Rollback point / commit
Commit: `src/ai/aiDriver.js`, `src/main.js`, `test/ai.test.mjs`, `docs/PHASE_3_REPORT.md`.

## Next
Proceed immediately to Stage 4 (Vehicle Handling / Race System Validation — reproducible scenario tests; confirm no teleport in normal racing). One phase at a time.
