import { WEAPONS, WEAPON_LIST, FINISH_LIST } from './weapons.js';

export const GAMEMODES = {
  domination: {
    id: 'domination',
    name: 'Domination',
    shortLabel: 'DOM',
    mapId: 'cargo_arena',
    description: 'Capture and hold A, B, and C to hit 150 tickets.',
    ticketLimit: 150,
  },
  hotzone: {
    id: 'hotzone',
    name: 'Hot Zone',
    shortLabel: 'HOT ZONE',
    mapId: 'cargo_arena',
    description: 'One active ring rotates every 22s. Slide or lean kills earn bonus points.',
    ticketLimit: 100,
    rotateSeconds: 22,
  },
  ricochet: {
    id: 'ricochet',
    name: 'Slide & Ricochet',
    shortLabel: 'RICOCHET',
    mapId: 'cargo_arena',
    description: 'Hipfire shots bounce off surfaces for +45% damage. Slide boosts speed & aim.',
    ticketLimit: 80,
    ricochetMult: 1.45,
  },
  roulette: {
    id: 'roulette',
    name: 'Gunsmith Roulette',
    shortLabel: 'ROULETTE',
    mapId: 'cargo_arena',
    description: 'Weapon, attachments, and finish shuffle every 2 kills or 30 seconds.',
    ticketLimit: 70,
    killsPerSwap: 2,
    secondsPerSwap: 30,
  },
  chamber: {
    id: 'chamber',
    name: 'One in Chamber',
    shortLabel: 'CHAMBER',
    mapId: 'cargo_arena',
    description: '1 lethal Glock round & 1 frag. Every hit or kill refunds ammo.',
    ticketLimit: 40,
  },
  freeplay: {
    id: 'freeplay',
    name: 'Open Range',
    shortLabel: 'RANGE',
    mapId: 'firing_range',
    description: 'Test weapons, leaning, recoil, and live DPS telemetry boards.',
    ticketLimit: 0,
  },
  gauntlet: {
    id: 'gauntlet',
    name: 'Gong Gauntlet',
    shortLabel: 'GAUNTLET',
    mapId: 'firing_range',
    description: '60s score attack. Consecutive hits, headshots & gongs chain multipliers.',
    ticketLimit: 0,
    durationSeconds: 60,
  },
};

export function getModesForMap(mapId) {
  return Object.values(GAMEMODES).filter((m) => m.mapId === mapId);
}

export function getDefaultModeForMap(mapId) {
  return mapId === 'firing_range' ? 'freeplay' : 'domination';
}

export function getModeConfig(modeId, mapId = 'cargo_arena') {
  const m = GAMEMODES[modeId];
  if (m && m.mapId === mapId) return m;
  return GAMEMODES[getDefaultModeForMap(mapId)];
}

/**
 * Pure helper picking a randomized weapon, compatible attachments, and finish for Gunsmith Roulette.
 * @param {string | null} [prevWeaponId]
 * @param {() => number} [rng]
 */
export function rollRouletteLoadout(prevWeaponId = null, rng = Math.random) {
  const pool = WEAPON_LIST.filter((w) => w.id !== prevWeaponId);
  const pickList = pool.length > 0 ? pool : WEAPON_LIST;
  const weapon = pickList[Math.floor(rng() * pickList.length)] || WEAPONS.m4a1;
  const atts = {};
  for (const [slot, options] of Object.entries(weapon.compatibleAttachments || {})) {
    if (Array.isArray(options) && options.length > 0) {
      atts[slot] = options[Math.floor(rng() * options.length)];
    }
  }
  const finish = FINISH_LIST[Math.floor(rng() * FINISH_LIST.length)]?.id || 'factory';
  return { weaponId: weapon.id, attachments: { ...atts, finish } };
}

/**
 * Pure helper scoring Gong Gauntlet hits & misses.
 */
export function applyGauntletEvent(state, event) {
  const next = {
    score: state.score || 0,
    streak: state.streak || 0,
    multiplier: state.multiplier || 1,
    bestStreak: state.bestStreak || 0,
  };
  if (event.miss) {
    next.streak = 0;
    next.multiplier = 1;
    return next;
  }
  next.streak += 1;
  next.bestStreak = Math.max(next.bestStreak, next.streak);
  next.multiplier = Math.min(5, 1 + Math.floor(next.streak / 3));
  const basePts = event.isGong ? 160 : event.zone === 'head' ? 140 : 80;
  next.score += basePts * next.multiplier;
  return next;
}

/**
 * Pure helper returning reflection vector d' = d - 2(d.n)n for ricochet ballistics.
 */
export function reflectDirection(dx, dy, dz, nx, ny, nz) {
  const nLen = Math.hypot(nx, ny, nz) || 1;
  const ux = nx / nLen;
  const uy = ny / nLen;
  const uz = nz / nLen;
  const dot = dx * ux + dy * uy + dz * uz;
  return {
    x: dx - 2 * dot * ux,
    y: dy - 2 * dot * uy,
    z: dz - 2 * dot * uz,
  };
}
