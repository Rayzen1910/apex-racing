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
import {
  createBodyDamageRig,
  triggerBodyImpact,
  triggerBodyExplode,
  triggerGhostRecovery,
  resetBodyDamageRig,
  stepBodyDamageRig,
} from '../src/vehicles/FormulaCarView.js'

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

test('car body visual damage rig progresses recoil -> bent/wobble -> scorch/detach -> exploded -> ghost -> clean reset', () => {
  const rig = createBodyDamageRig()

  // Light/medium recoil settles smoothly within ~0.35s.
  triggerBodyImpact(rig, 0.75, 1, 1)
  let peakRecoil = 0
  for (let i = 0; i < 60; i++) {
    stepBodyDamageRig(rig, CRASH_STAGES.HEALTHY, 1 / 60)
    peakRecoil = Math.max(peakRecoil, Math.abs(rig.recoilPitch), Math.abs(rig.recoilRoll))
  }
  assert.ok(peakRecoil > 0.03, `expected recoil peak > 0.03, got ${peakRecoil}`)
  assert.ok(Math.abs(rig.recoilPitch) < 0.01 && Math.abs(rig.recoilRoll) < 0.01, 'recoil must settle cleanly')

  // Heavy damage (smoke): bent wing/splitter + subtle front wheel camber/wobble.
  for (let i = 0; i < 30; i++) stepBodyDamageRig(rig, CRASH_STAGES.SMOKE, 1 / 60)
  assert.ok(rig.bentAngle > 0.08, `expected bentAngle > 0.08, got ${rig.bentAngle}`)
  assert.ok(rig.wheelCamber > 0.05, `expected wheelCamber > 0.05, got ${rig.wheelCamber}`)
  assert.equal(rig.detached, false)

  // Critical damage (fire): scorch darkening + one-shot wing/panel detach.
  const firstDetach = stepBodyDamageRig(rig, CRASH_STAGES.FIRE, 1 / 60)
  assert.equal(firstDetach, true)
  assert.equal(rig.detached, true)
  assert.equal(rig.detachActive, true)
  rig.detachY = 0.6
  rig.detachVy = 3.0
  for (let i = 0; i < 30; i++) {
    assert.equal(stepBodyDamageRig(rig, CRASH_STAGES.FIRE, 1 / 60), false, 'detach must trigger only once')
  }
  assert.ok(rig.scorchAmount > 0.4, `expected scorch darkening, got ${rig.scorchAmount}`)
  assert.ok(rig.detachY >= 0.12, 'detached part must bounce on asphalt floor')

  // Extreme crash (exploded): visual body hop/tilt active.
  triggerBodyExplode(rig)
  assert.ok(rig.explodeHopY > 0.2)
  assert.ok(Math.abs(rig.explodeTiltZ) > 0.1)

  // Ghost recovery restores intact body and blinks for ~1.2s before turning opaque.
  triggerGhostRecovery(rig, 1.2)
  assert.equal(rig.detached, false)
  assert.equal(rig.scorchAmount, 0)
  assert.equal(rig.bentAngle, 0)
  assert.ok(rig.ghostTimer > 1.0 && rig.ghostOpacity < 1.0)
  for (let i = 0; i < 90; i++) stepBodyDamageRig(rig, CRASH_STAGES.HEALTHY, 1 / 60)
  assert.equal(rig.ghostTimer, 0)
  assert.equal(rig.ghostOpacity, 1.0)

  // Manual reset clears everything immediately.
  triggerBodyImpact(rig, 0.9, -1, -1)
  triggerBodyExplode(rig)
  resetBodyDamageRig(rig)
  assert.equal(rig.stage, CRASH_STAGES.HEALTHY)
  assert.equal(rig.scorchAmount, 0)
  assert.equal(rig.explodeHopY, 0)
  assert.equal(rig.detached, false)
  assert.equal(rig.ghostOpacity, 1.0)
})
