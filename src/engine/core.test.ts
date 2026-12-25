import test from 'node:test';
import assert from 'node:assert/strict';
import { Spring, createCriticalSpring } from './Spring.js';
import {
  computeWeaponStats,
  calculateBallisticDamage,
  advanceCaptureZone,
  getRecoilMultiplier,
  computeGrenadeSplashDamage,
  computeMovementSpreadBonus,
  BOT_DIFFICULTIES,
} from '../config/weapons.js';
import {
  getModesForMap,
  getModeConfig,
  rollRouletteLoadout,
  applyGauntletEvent,
  reflectDirection,
} from '../config/gamemodes.js';

test('Spring converges smoothly to target and responds to shove()', () => {
  const spring = createCriticalSpring(18, 1.0);
  spring.setTarget(1, -0.5, 0.25);
  for (let i = 0; i < 60; i++) {
    spring.update(1 / 60);
  }
  assert.ok(Math.abs(spring.x - 1) < 0.02, `expected x near 1, got ${spring.x}`);
  assert.ok(Math.abs(spring.y + 0.5) < 0.02, `expected y near -0.5, got ${spring.y}`);
  assert.ok(Math.abs(spring.z - 0.25) < 0.02, `expected z near 0.25, got ${spring.z}`);

  spring.reset();
  spring.shove(10, 0, 0);
  spring.update(0.016);
  assert.ok(spring.x > 0, 'shove should displace spring positively');
});

test('computeWeaponStats applies suppressor, compensator, extended mag, laser, and ACOG modifiers', () => {
  const base = computeWeaponStats('m4a1', {
    optic: 'none_optic',
    muzzle: 'none_muzzle',
    magazine: 'none_magazine',
    underbarrel: 'none_underbarrel',
  }, 85);

  const modded = computeWeaponStats('m4a1', {
    optic: 'acog_4x',
    muzzle: 'suppressor',
    magazine: 'extended_mag',
    underbarrel: 'tactical_laser',
  }, 85);

  const laserOnly = computeWeaponStats('m4a1', {
    optic: 'none_optic',
    muzzle: 'none_muzzle',
    magazine: 'none_magazine',
    underbarrel: 'tactical_laser',
  }, 85);

  assert.equal(modded.suppressed, true);
  assert.equal(modded.laser, true);
  assert.equal(modded.magSize, Math.round(base.magSize * 1.5));
  assert.ok(modded.adsZoomFOV < base.adsZoomFOV, 'ACOG should zoom FOV tighter than irons');
  assert.ok(laserOnly.hipSpread < base.hipSpread, 'Tactical laser should tighten hipfire spread');
  assert.ok(laserOnly.adsSpread > base.adsSpread, 'Tactical laser should trade slightly looser ADS spread');
  assert.ok(modded.muzzleVelocity < base.muzzleVelocity, 'Suppressor reduces muzzle velocity slightly');
});

test('calculateBallisticDamage handles hitbox zones and range falloff', () => {
  const stats = computeWeaponStats('m4a1', {}, 82);
  const headClose = calculateBallisticDamage(stats, 'head', 10);
  const torsoClose = calculateBallisticDamage(stats, 'torso', 10);
  const limbsClose = calculateBallisticDamage(stats, 'limbs', 10);
  const torsoFar = calculateBallisticDamage(stats, 'torso', 120);

  assert.ok(headClose > torsoClose);
  assert.ok(torsoClose > limbsClose);
  assert.ok(torsoFar < torsoClose, 'Damage should fall off at long distance');
});

test('MP5 favors CQB fire rate/handling with sharper range falloff than M4A1', () => {
  const m4 = computeWeaponStats('m4a1', {}, 82);
  const mp5 = computeWeaponStats('mp5', {}, 82);

  assert.ok(mp5.rpm > m4.rpm);
  assert.ok(mp5.adsTime < m4.adsTime);
  assert.ok(mp5.hipSpread < m4.hipSpread);
  assert.ok(mp5.adsSpread > m4.adsSpread);

  const m4Close = calculateBallisticDamage(m4, 'torso', 10);
  const m4Far = calculateBallisticDamage(m4, 'torso', 35);
  const mp5Close = calculateBallisticDamage(mp5, 'torso', 10);
  const mp5Far = calculateBallisticDamage(mp5, 'torso', 35);
  assert.ok(mp5Far / mp5Close < m4Far / m4Close, 'MP5 should lose a larger share of damage by 35m');
});

test('computeMovementSpreadBonus tightens when crouching/leaning and blooms on sprint/slide/air', () => {
  const walk = computeMovementSpreadBonus({ speedRatio: 0.6, adsProgress: 0, grounded: true });
  const crouch = computeMovementSpreadBonus({ speedRatio: 0.6, adsProgress: 0, grounded: true, isCrouching: true });
  const lean = computeMovementSpreadBonus({ speedRatio: 0.6, adsProgress: 0, grounded: true, leanAmount: 0.8 });
  const sprint = computeMovementSpreadBonus({ speedRatio: 1.0, adsProgress: 0, grounded: true, isSprinting: true });
  const tacSprint = computeMovementSpreadBonus({ speedRatio: 1.2, adsProgress: 0, grounded: true, isTacSprinting: true });
  const slide = computeMovementSpreadBonus({ speedRatio: 1.2, adsProgress: 0, grounded: true, isSliding: true });
  const airborne = computeMovementSpreadBonus({ speedRatio: 0.6, adsProgress: 0, grounded: false });
  const adsWalk = computeMovementSpreadBonus({ speedRatio: 0.6, adsProgress: 1, grounded: true });

  assert.ok(crouch < lean && lean < walk);
  assert.ok(sprint > walk);
  assert.ok(slide > sprint && tacSprint > slide);
  assert.ok(airborne > walk);
  assert.ok(adsWalk < walk);
});

test('advanceCaptureZone captures for majority team and holds when contested', () => {
  let zone = { id: 'B', owner: 'neutral', progress: 0, contested: false };
  // Contested freezes progress
  const contested = advanceCaptureZone(zone, 1, 1, 1.0);
  assert.equal(contested.contested, true);
  assert.equal(contested.progress, 0);

  // Friendly majority captures over time
  for (let i = 0; i < 60; i++) {
    zone = advanceCaptureZone(zone, 1, 0, 0.1);
  }
  assert.equal(zone.owner, 'friendly');
  assert.equal(zone.progress, 1);
});

test('Spring clamps huge dt safely without exploding', () => {
  const s = new Spring(220, 20, 1);
  s.setTarget(1, 0, 0);
  s.update(5.0);
  assert.ok(Number.isFinite(s.x) && Math.abs(s.x) < 5);
});

test('getRecoilMultiplier stays finite for float, negative, and NaN shot indices (blue-screen regression)', () => {
  const curve = [0.85, 1.0, 1.15, 1.2];
  assert.equal(getRecoilMultiplier(curve, 2.74, 1), 1.15);
  assert.equal(getRecoilMultiplier(curve, -3.5, 1), 0.85);
  assert.equal(getRecoilMultiplier(curve, Number.NaN, 1), 0.85);
  assert.ok(Number.isFinite(getRecoilMultiplier(curve, 4.318, 1)));
  assert.equal(getRecoilMultiplier([], 2, 1.5), 1.5);
});

test('computeGrenadeSplashDamage falls off quadratically and zeroes outside blast radius', () => {
  const center = computeGrenadeSplashDamage(0, 7.5, 135);
  const mid = computeGrenadeSplashDamage(3.75, 7.5, 135);
  const outside = computeGrenadeSplashDamage(8.0, 7.5, 135);
  assert.equal(center, 135);
  assert.ok(mid > 0 && mid < center);
  assert.equal(outside, 0);
});

test('BOT_DIFFICULTIES scale monotonically from recruit to apex', () => {
  assert.ok(BOT_DIFFICULTIES.recruit.accuracy < BOT_DIFFICULTIES.veteran.accuracy);
  assert.ok(BOT_DIFFICULTIES.veteran.accuracy < BOT_DIFFICULTIES.apex.accuracy);
  assert.ok(BOT_DIFFICULTIES.recruit.damageMult < BOT_DIFFICULTIES.apex.damageMult);
  assert.ok(BOT_DIFFICULTIES.recruit.reactionTime > BOT_DIFFICULTIES.apex.reactionTime);
});

test('gamemode registry filters modes per map and falls back safely', () => {
  const cargoModes = getModesForMap('cargo_arena').map((m) => m.id);
  const rangeModes = getModesForMap('firing_range').map((m) => m.id);
  assert.ok(cargoModes.includes('domination'));
  assert.ok(cargoModes.includes('hotzone'));
  assert.ok(cargoModes.includes('ricochet'));
  assert.ok(cargoModes.includes('roulette'));
  assert.ok(cargoModes.includes('chamber'));
  assert.ok(rangeModes.includes('gauntlet'));
  assert.equal(getModeConfig('gauntlet', 'cargo_arena').id, 'domination');
  assert.equal(getModeConfig('hotzone', 'firing_range').id, 'freeplay');
});

test('rollRouletteLoadout swaps weapon and picks compatible attachments', () => {
  const rolled = rollRouletteLoadout('m4a1', () => 0.42);
  assert.notEqual(rolled.weaponId, 'm4a1');
  assert.ok(rolled.attachments && typeof rolled.attachments.finish === 'string');
});

test('applyGauntletEvent builds multipliers on consecutive hits and resets on miss', () => {
  let state = { score: 0, streak: 0, multiplier: 1, bestStreak: 0 };
  for (let i = 0; i < 6; i++) {
    state = applyGauntletEvent(state, { zone: 'head', isGong: i === 5 });
  }
  assert.equal(state.streak, 6);
  assert.equal(state.bestStreak, 6);
  assert.equal(state.multiplier, 3);
  assert.ok(state.score > 1000);

  state = applyGauntletEvent(state, { miss: true });
  assert.equal(state.streak, 0);
  assert.equal(state.multiplier, 1);
  assert.equal(state.bestStreak, 6);
});

test('reflectDirection mirrors incoming vector cleanly across surface normal', () => {
  const out = reflectDirection(1, -1, 0, 0, 1, 0);
  assert.ok(Math.abs(out.x - 1) < 1e-6);
  assert.ok(Math.abs(out.y - 1) < 1e-6);
  assert.ok(Math.abs(out.z) < 1e-6);
});
