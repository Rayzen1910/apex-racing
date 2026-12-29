import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CRASH_STAGES,
  DAMAGE_CONFIG,
  CRASH_FX_BUDGETS,
  getCrashFxBudget,
  resolveDamageStage,
  computeImpactDamage,
  createDamageState,
  resetDamageState,
  applyCollisionDamage,
  stepDamageState,
} from '../src/effects/crashFx.js'

test('spawn-settle immunity and tiny bumps never trigger damage or smoke', () => {
  const s = createDamageState()
  assert.equal(s.health, 100)
  assert.equal(s.stage, CRASH_STAGES.HEALTHY)
  assert.ok(s.spawnImmunity > 0)

  // Huge hit during spawn settle is ignored safely.
  const spawnHit = applyCollisionDamage(s, 35)
  assert.equal(spawnHit.applied, false)
  assert.equal(s.health, 100)
  assert.equal(s.stage, CRASH_STAGES.HEALTHY)

  // Advance past spawn immunity.
  stepDamageState(s, DAMAGE_CONFIG.spawnImmunitySec + 0.1)
  assert.equal(s.spawnImmunity, 0)

  // Tiny bumps / curbs below threshold deal zero damage.
  const tiny = applyCollisionDamage(s, DAMAGE_CONFIG.minImpactSpeed - 0.1)
  assert.equal(tiny.applied, false)
  assert.equal(tiny.damage, 0)
  assert.equal(s.health, 100)
  assert.equal(s.stage, CRASH_STAGES.HEALTHY)
})

test('damage state progresses healthy -> smoke -> fire -> explosion -> recovery with cooldown debounce', () => {
  const s = createDamageState()
  stepDamageState(s, DAMAGE_CONFIG.spawnImmunitySec + 0.05)

  // First heavy impact drops health below 65 -> smoke.
  const h1 = applyCollisionDamage(s, 17)
  assert.equal(h1.applied, true)
  assert.equal(h1.impactKind, 'heavy')
  assert.ok(s.health < DAMAGE_CONFIG.smokeThreshold && s.health >= DAMAGE_CONFIG.fireThreshold, `unexpected health ${s.health}`)
  assert.equal(s.stage, CRASH_STAGES.SMOKE)

  // Multi-contact solver tick within cooldown must be debounced.
  const dup = applyCollisionDamage(s, 17)
  assert.equal(dup.applied, false)
  assert.equal(s.health, h1.health)

  // Wait out cooldown, second heavy impact drops below 35 -> fire.
  stepDamageState(s, DAMAGE_CONFIG.hitCooldownSec + 0.05)
  const h2 = applyCollisionDamage(s, 17)
  assert.equal(h2.applied, true)
  assert.ok(s.health < DAMAGE_CONFIG.fireThreshold && s.health > 0, `unexpected health ${s.health}`)
  assert.equal(s.stage, CRASH_STAGES.FIRE)

  // Third heavy hit drains health to 0 -> explosion.
  stepDamageState(s, DAMAGE_CONFIG.hitCooldownSec + 0.05)
  const h3 = applyCollisionDamage(s, 18)
  assert.equal(h3.applied, true)
  assert.equal(h3.exploded, true)
  assert.equal(h3.impactKind, 'explosion')
  assert.equal(s.health, 0)
  assert.equal(s.stage, CRASH_STAGES.EXPLODED)
  assert.ok(s.recoverTimer > 0)

  // Additional hits while exploded are ignored until recovery finishes.
  stepDamageState(s, DAMAGE_CONFIG.recoveryDurationSec * 0.5)
  assert.equal(applyCollisionDamage(s, 40).applied, false)
  assert.equal(s.stage, CRASH_STAGES.EXPLODED)

  // Finishing recovery beat restores full health + fresh spawn immunity.
  const recovered = stepDamageState(s, DAMAGE_CONFIG.recoveryDurationSec)
  assert.equal(recovered, true)
  assert.equal(s.health, 100)
  assert.equal(s.stage, CRASH_STAGES.HEALTHY)
  assert.equal(s.recoverTimer, 0)
  assert.ok(s.spawnImmunity > 0)
})

test('extreme high-energy crash triggers instant explosion and reset clears immediately', () => {
  const s = createDamageState()
  stepDamageState(s, DAMAGE_CONFIG.spawnImmunitySec + 0.05)

  const boom = applyCollisionDamage(s, DAMAGE_CONFIG.explosionImpactSpeed + 2)
  assert.equal(boom.applied, true)
  assert.equal(boom.exploded, true)
  assert.equal(boom.impactKind, 'explosion')
  assert.equal(s.health, 0)
  assert.equal(s.stage, CRASH_STAGES.EXPLODED)

  resetDamageState(s)
  assert.equal(s.health, 100)
  assert.equal(s.stage, CRASH_STAGES.HEALTHY)
  assert.equal(s.recoverTimer, 0)
  assert.equal(s.engineCutTimer, 0)
  assert.equal(s.cooldown, 0)
})

test('threshold mapping and quality-tier particle budgets scale safely for mobile tiers', () => {
  assert.equal(resolveDamageStage(100), CRASH_STAGES.HEALTHY)
  assert.equal(resolveDamageStage(65), CRASH_STAGES.HEALTHY)
  assert.equal(resolveDamageStage(64.9), CRASH_STAGES.SMOKE)
  assert.equal(resolveDamageStage(35), CRASH_STAGES.SMOKE)
  assert.equal(resolveDamageStage(34.9), CRASH_STAGES.FIRE)
  assert.equal(resolveDamageStage(0), CRASH_STAGES.EXPLODED)
  assert.equal(computeImpactDamage(0), 0)
  assert.equal(computeImpactDamage(2.5), 0)
  assert.ok(computeImpactDamage(12) > computeImpactDamage(5))
  assert.equal(computeImpactDamage(DAMAGE_CONFIG.explosionImpactSpeed), DAMAGE_CONFIG.maxHealth)

  const low = getCrashFxBudget('low')
  const med = getCrashFxBudget('medium')
  const high = getCrashFxBudget('high')
  const ultra = getCrashFxBudget('ultra')
  assert.equal(low.additiveGlow, false)
  assert.equal(med.additiveGlow, false)
  assert.equal(high.additiveGlow, true)
  assert.equal(ultra.additiveGlow, true)
  assert.ok(low.maxSparks < med.maxSparks && med.maxSparks < high.maxSparks && high.maxSparks < ultra.maxSparks)
  assert.ok(low.maxSmoke < med.maxSmoke && med.maxSmoke < high.maxSmoke && high.maxSmoke < ultra.maxSmoke)
  assert.ok(low.maxFlames < med.maxFlames && med.maxFlames < high.maxFlames && high.maxFlames < ultra.maxFlames)
  assert.ok(low.maxDebris < med.maxDebris && med.maxDebris < high.maxDebris && high.maxDebris < ultra.maxDebris)
  assert.deepEqual(getCrashFxBudget('unknown'), CRASH_FX_BUDGETS.medium)
})
