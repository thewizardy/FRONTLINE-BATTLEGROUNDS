/**
 * Data-driven weapon & attachment registry, settings schema, and pure ballistics helpers.
 */

export const ATTACHMENT_SLOTS = ['optic', 'muzzle', 'magazine', 'underbarrel'];

export const ATTACHMENTS = {
  // Optics
  none_optic: {
    id: 'none_optic',
    slot: 'optic',
    name: 'Iron Sights',
    description: 'Clean factory irons with fast ADS handling.',
    modifiers: {},
  },
  red_dot: {
    id: 'red_dot',
    slot: 'optic',
    name: 'Red Dot Sight',
    description: '1x holographic reflex window for rapid target acquisition.',
    modifiers: {
      adsZoomFOV: -6,
      adsTimeMult: 1.04,
      recoilVisMult: 0.94,
    },
  },
  acog_4x: {
    id: 'acog_4x',
    slot: 'optic',
    name: '4x ACOG',
    description: 'Magnified tactical prism optic for mid-to-long-range precision.',
    modifiers: {
      adsZoomFOV: -24,
      adsTimeMult: 1.24,
      adsSpreadMult: 0.6,
      recoilVisMult: 0.9,
    },
  },

  // Muzzles
  none_muzzle: {
    id: 'none_muzzle',
    slot: 'muzzle',
    name: 'Standard Flash Hider',
    description: 'Factory muzzle device.',
    modifiers: {},
  },
  suppressor: {
    id: 'suppressor',
    slot: 'muzzle',
    name: 'Suppressor',
    description: 'Reduces acoustic signature and muzzle flash; slight velocity loss.',
    modifiers: {
      suppressed: true,
      muzzleVelocityMult: 0.88,
      damageMult: 0.95,
      recoilPitchMult: 0.88,
      recoilYawMult: 0.88,
      adsTimeMult: 1.08,
    },
  },
  compensator: {
    id: 'compensator',
    slot: 'muzzle',
    name: 'Compensator',
    description: 'Ports gas upward to dramatically cut vertical muzzle climb.',
    modifiers: {
      recoilPitchMult: 0.72,
      recoilYawMult: 0.86,
      spreadMult: 0.9,
      adsTimeMult: 1.04,
    },
  },

  // Magazines
  none_magazine: {
    id: 'none_magazine',
    slot: 'magazine',
    name: 'Standard Mag',
    description: 'Standard issue magazine capacity.',
    modifiers: {},
  },
  extended_mag: {
    id: 'extended_mag',
    slot: 'magazine',
    name: 'Extended Mag',
    description: 'Boosts magazine capacity by 50% with slightly slower reload.',
    modifiers: {
      magSizeMult: 1.5,
      reloadTimeMult: 1.18,
      adsTimeMult: 1.05,
    },
  },

  // Underbarrel / Rail
  none_underbarrel: {
    id: 'none_underbarrel',
    slot: 'underbarrel',
    name: 'Clean Rail',
    description: 'No rail attachment.',
    modifiers: {},
  },
  tactical_laser: {
    id: 'tactical_laser',
    slot: 'underbarrel',
    name: 'Tactical Laser',
    description: 'Cuts hipfire spread & speeds ADS; visible beam reveals angles and slightly loosens long-range ADS.',
    modifiers: {
      laser: true,
      hipSpreadMult: 0.56,
      adsSpreadMult: 1.08,
      adsTimeMult: 0.9,
      recoilYawMult: 0.94,
    },
  },
};

export const WEAPONS = {
  m4a1: {
    id: 'm4a1',
    name: 'M4A1',
    role: 'Assault Rifle',
    slotIndex: 1,
    caliber: '5.56×45mm',
    damage: { head: 54, torso: 28, limbs: 21 },
    rpm: 760,
    fireModes: ['AUTO', 'BURST', 'SEMI'],
    defaultFireMode: 'AUTO',
    burstCount: 3,
    muzzleVelocity: 880,
    magSize: 30,
    reserveAmmo: 150,
    reloadTime: 2.1,
    adsTime: 0.21,
    adsZoomFOV: 54,
    hipSpread: 0.022,
    adsSpread: 0.0024,
    spreadPerShot: 0.0042,
    maxSpread: 0.068,
    spreadDecay: 0.14,
    recoil: {
      pitch: 0.011,
      yaw: 0.0045,
      cameraPunch: 0.015,
      kickBack: 0.055,
      curvePitch: [0.85, 1.0, 1.15, 1.2, 1.05, 0.95, 0.9, 1.0],
      curveYaw: [0.0, 0.35, -0.4, 0.6, -0.55, 0.45, -0.35, 0.2],
    },
    rangeFalloff: { start: 34, end: 88, minMult: 0.72 },
    moveSpeedMult: 0.96,
    compatibleAttachments: {
      optic: ['none_optic', 'red_dot', 'acog_4x'],
      muzzle: ['none_muzzle', 'suppressor', 'compensator'],
      magazine: ['none_magazine', 'extended_mag'],
      underbarrel: ['none_underbarrel', 'tactical_laser'],
    },
    defaultAttachments: {
      optic: 'red_dot',
      muzzle: 'none_muzzle',
      magazine: 'none_magazine',
      underbarrel: 'tactical_laser',
    },
    palette: {
      body: 0x2a2f35,
      accent: 0x5c5548, // subtle tan FDE furniture accent
      metal: 0x1b1f24,
    },
  },

  mp5: {
    id: 'mp5',
    name: 'MP5',
    role: 'SMG',
    slotIndex: 2,
    caliber: '9×19mm',
    damage: { head: 42, torso: 22, limbs: 17 },
    rpm: 920,
    fireModes: ['AUTO', 'BURST', 'SEMI'],
    defaultFireMode: 'AUTO',
    burstCount: 3,
    muzzleVelocity: 460,
    magSize: 30,
    reserveAmmo: 180,
    reloadTime: 1.65,
    adsTime: 0.13,
    adsZoomFOV: 59,
    hipSpread: 0.013,
    adsSpread: 0.0044,
    spreadPerShot: 0.0034,
    maxSpread: 0.055,
    spreadDecay: 0.2,
    recoil: {
      pitch: 0.0085,
      yaw: 0.0052,
      cameraPunch: 0.011,
      kickBack: 0.042,
      curvePitch: [0.8, 0.95, 1.05, 1.0, 0.92, 0.96, 1.0, 0.9],
      curveYaw: [0.2, -0.35, 0.5, -0.6, 0.45, -0.3, 0.25, -0.2],
    },
    rangeFalloff: { start: 14, end: 28, minMult: 0.45 },
    moveSpeedMult: 1.07,
    compatibleAttachments: {
      optic: ['none_optic', 'red_dot'],
      muzzle: ['none_muzzle', 'suppressor', 'compensator'],
      magazine: ['none_magazine', 'extended_mag'],
      underbarrel: ['none_underbarrel', 'tactical_laser'],
    },
    defaultAttachments: {
      optic: 'red_dot',
      muzzle: 'suppressor',
      magazine: 'extended_mag',
      underbarrel: 'tactical_laser',
    },
    palette: {
      body: 0x202429,
      accent: 0x353c45,
      metal: 0x171a1e,
    },
  },

  intervention: {
    id: 'intervention',
    name: 'Intervention',
    role: 'Sniper Rifle',
    slotIndex: 3,
    caliber: '.408 CheyTac',
    damage: { head: 180, torso: 105, limbs: 74 },
    rpm: 52,
    fireModes: ['SEMI'],
    defaultFireMode: 'SEMI',
    burstCount: 1,
    muzzleVelocity: 1120,
    magSize: 5,
    reserveAmmo: 30,
    reloadTime: 3.1,
    adsTime: 0.36,
    adsZoomFOV: 26,
    hipSpread: 0.055,
    adsSpread: 0.0005,
    spreadPerShot: 0.018,
    maxSpread: 0.09,
    spreadDecay: 0.1,
    recoil: {
      pitch: 0.044,
      yaw: 0.008,
      cameraPunch: 0.055,
      kickBack: 0.12,
      curvePitch: [1.0, 1.1],
      curveYaw: [0.3, -0.3],
    },
    rangeFalloff: { start: 80, end: 180, minMult: 0.88 },
    moveSpeedMult: 0.88,
    compatibleAttachments: {
      optic: ['acog_4x', 'red_dot', 'none_optic'],
      muzzle: ['none_muzzle', 'suppressor', 'compensator'],
      magazine: ['none_magazine', 'extended_mag'],
      underbarrel: ['none_underbarrel', 'tactical_laser'],
    },
    defaultAttachments: {
      optic: 'acog_4x',
      muzzle: 'none_muzzle',
      magazine: 'none_magazine',
      underbarrel: 'none_underbarrel',
    },
    palette: {
      body: 0x3b3e42,
      accent: 0x6f6a5e,
      metal: 0x1b1e21,
    },
  },

  glock17: {
    id: 'glock17',
    name: 'Glock-17',
    role: 'Sidearm',
    slotIndex: 4,
    caliber: '9×19mm',
    damage: { head: 48, torso: 24, limbs: 18 },
    rpm: 460,
    fireModes: ['SEMI', 'BURST'],
    defaultFireMode: 'SEMI',
    burstCount: 3,
    muzzleVelocity: 400,
    magSize: 17,
    reserveAmmo: 85,
    reloadTime: 1.4,
    adsTime: 0.12,
    adsZoomFOV: 62,
    hipSpread: 0.014,
    adsSpread: 0.0032,
    spreadPerShot: 0.0055,
    maxSpread: 0.055,
    spreadDecay: 0.22,
    recoil: {
      pitch: 0.014,
      yaw: 0.0035,
      cameraPunch: 0.012,
      kickBack: 0.036,
      curvePitch: [0.9, 1.0, 1.05, 0.95],
      curveYaw: [0.15, -0.2, 0.25, -0.15],
    },
    rangeFalloff: { start: 15, end: 42, minMult: 0.55 },
    moveSpeedMult: 1.08,
    compatibleAttachments: {
      optic: ['none_optic', 'red_dot'],
      muzzle: ['none_muzzle', 'suppressor', 'compensator'],
      magazine: ['none_magazine', 'extended_mag'],
      underbarrel: ['none_underbarrel', 'tactical_laser'],
    },
    defaultAttachments: {
      optic: 'none_optic',
      muzzle: 'none_muzzle',
      magazine: 'none_magazine',
      underbarrel: 'tactical_laser',
    },
    palette: {
      body: 0x26292e,
      accent: 0x3b4048,
      metal: 0x16181c,
    },
  },
};

export const WEAPON_LIST = [WEAPONS.m4a1, WEAPONS.mp5, WEAPONS.intervention, WEAPONS.glock17];

export const WEAPON_FINISHES = {
  factory: { id: 'factory', name: 'Obsidian', body: 0x262b31, accent: 0x5c5548, metal: 0x181c20, swatch: '#3d454e' },
  fde: { id: 'fde', name: 'Desert FDE', body: 0x9d8662, accent: 0x6e5b40, metal: 0x23262b, swatch: '#9d8662' },
  arctic: { id: 'arctic', name: 'Arctic Slate', body: 0xc2ccd6, accent: 0x5a6875, metal: 0x20262d, swatch: '#c2ccd6' },
  olive: { id: 'olive', name: 'OD Tactical', body: 0x4b5842, accent: 0x333c2d, metal: 0x1b1e21, swatch: '#4b5842' },
};

export const FINISH_LIST = Object.values(WEAPON_FINISHES);

export const BOT_DIFFICULTIES = {
  recruit: { id: 'recruit', label: 'Recruit', accuracy: 0.24, fireInterval: 1.55, reactionTime: 0.55, damageMult: 0.72 },
  veteran: { id: 'veteran', label: 'Veteran', accuracy: 0.38, fireInterval: 1.1, reactionTime: 0.36, damageMult: 1.0 },
  apex: { id: 'apex', label: 'Apex', accuracy: 0.52, fireInterval: 0.82, reactionTime: 0.22, damageMult: 1.2 },
};

export function createDefaultLoadout() {
  return {
    m4a1: { ...WEAPONS.m4a1.defaultAttachments, finish: 'factory' },
    mp5: { ...WEAPONS.mp5.defaultAttachments, finish: 'factory' },
    intervention: { ...WEAPONS.intervention.defaultAttachments, finish: 'fde' },
    glock17: { ...WEAPONS.glock17.defaultAttachments, finish: 'factory' },
  };
}

/**
 * Pure function calculating effective weapon stats from base config + equipped attachments.
 */
export function computeWeaponStats(weaponId, equippedAttachments = {}, baseFov = 82) {
  const base = WEAPONS[weaponId] || WEAPONS.m4a1;
  let damageMult = 1;
  let muzzleVelocityMult = 1;
  let magSizeMult = 1;
  let reloadTimeMult = 1;
  let adsTimeMult = 1;
  let adsZoomDelta = 0;
  let hipSpreadMult = 1;
  let adsSpreadMult = 1;
  let recoilPitchMult = 1;
  let recoilYawMult = 1;
  let recoilVisMult = 1;
  let suppressed = false;
  let laser = false;

  for (const slot of ATTACHMENT_SLOTS) {
    const attId = equippedAttachments[slot];
    const att = ATTACHMENTS[attId];
    if (!att || !att.modifiers) continue;
    const m = att.modifiers;
    if (m.damageMult) damageMult *= m.damageMult;
    if (m.muzzleVelocityMult) muzzleVelocityMult *= m.muzzleVelocityMult;
    if (m.magSizeMult) magSizeMult *= m.magSizeMult;
    if (m.reloadTimeMult) reloadTimeMult *= m.reloadTimeMult;
    if (m.adsTimeMult) adsTimeMult *= m.adsTimeMult;
    if (typeof m.adsZoomFOV === 'number') adsZoomDelta += m.adsZoomFOV;
    if (m.hipSpreadMult) hipSpreadMult *= m.hipSpreadMult;
    if (m.adsSpreadMult) adsSpreadMult *= m.adsSpreadMult;
    if (m.spreadMult) {
      hipSpreadMult *= m.spreadMult;
      adsSpreadMult *= m.spreadMult;
    }
    if (m.recoilPitchMult) recoilPitchMult *= m.recoilPitchMult;
    if (m.recoilYawMult) recoilYawMult *= m.recoilYawMult;
    if (m.recoilVisMult) recoilVisMult *= m.recoilVisMult;
    if (m.suppressed) suppressed = true;
    if (m.laser) laser = true;
  }

  // Clamp zoom FOV safely relative to base FOV
  const computedAdsFov = Math.max(
    18,
    Math.min(baseFov - 8, base.adsZoomFOV + adsZoomDelta)
  );

  return {
    ...base,
    damage: {
      head: Math.round(base.damage.head * damageMult),
      torso: Math.round(base.damage.torso * damageMult),
      limbs: Math.round(base.damage.limbs * damageMult),
    },
    muzzleVelocity: Math.round(base.muzzleVelocity * muzzleVelocityMult),
    magSize: Math.round(base.magSize * magSizeMult),
    reloadTime: Number((base.reloadTime * reloadTimeMult).toFixed(2)),
    adsTime: Number((base.adsTime * adsTimeMult).toFixed(3)),
    adsZoomFOV: computedAdsFov,
    hipSpread: base.hipSpread * hipSpreadMult,
    adsSpread: base.adsSpread * adsSpreadMult,
    recoil: {
      ...base.recoil,
      pitch: base.recoil.pitch * recoilPitchMult,
      yaw: base.recoil.yaw * recoilYawMult,
      cameraPunch: base.recoil.cameraPunch * recoilVisMult,
      kickBack: base.recoil.kickBack * recoilVisMult,
    },
    suppressed,
    laser,
    opticId: equippedAttachments.optic || 'none_optic',
    muzzleId: equippedAttachments.muzzle || 'none_muzzle',
    magazineId: equippedAttachments.magazine || 'none_magazine',
    underbarrelId: equippedAttachments.underbarrel || 'none_underbarrel',
  };
}

/**
 * Pure ballistics damage calculator with hitbox zone & distance falloff.
 */
export function calculateBallisticDamage(stats, hitZone, distanceMeters) {
  const baseDmg =
    hitZone === 'head'
      ? stats.damage.head
      : hitZone === 'limbs'
        ? stats.damage.limbs
        : stats.damage.torso;

  const { start, end, minMult } = stats.rangeFalloff;
  if (distanceMeters <= start) return baseDmg;
  if (distanceMeters >= end) return Math.max(1, Math.round(baseDmg * minMult));
  const t = (distanceMeters - start) / Math.max(0.001, end - start);
  const mult = 1 + (minMult - 1) * t;
  return Math.max(1, Math.round(baseDmg * mult));
}

/**
 * Float-safe recoil curve lookup (prevents undefined/NaN poisoning when index decays as a float).
 */
export function getRecoilMultiplier(curve, shotIdx, fallback = 1) {
  if (!Array.isArray(curve) || curve.length === 0) return fallback;
  const safeIdx = Number.isFinite(shotIdx) ? Math.floor(Math.max(0, shotIdx)) : 0;
  const val = curve[safeIdx % curve.length];
  return Number.isFinite(val) ? val : fallback;
}

/**
 * Pure radial splash damage falloff for frag grenades.
 */
export function computeGrenadeSplashDamage(distanceMeters, blastRadius = 7.5, maxDamage = 135) {
  if (!Number.isFinite(distanceMeters) || distanceMeters >= blastRadius || distanceMeters < 0) return 0;
  const falloff = 1 - distanceMeters / blastRadius;
  return Math.max(0, Math.round(maxDamage * falloff * falloff));
}

/**
 * Pure movement-state spread modifier: crouch/lean/stationary stabilize aim,
 * while sprinting, sliding, or airborne shots bloom noticeably wider.
 */
export function computeMovementSpreadBonus(state = {}) {
  const speedRatio = Number.isFinite(state.speedRatio) ? Math.max(0, state.speedRatio) : 0;
  const ads = Number.isFinite(state.adsProgress) ? Math.max(0, Math.min(1, state.adsProgress)) : 0;
  const airborneBonus = state.grounded === false ? 0.032 : 0;
  const stanceMult = state.isSliding
    ? 1.45
    : state.isTacSprinting
      ? 1.65
      : state.isSprinting
        ? 1.35
        : state.isCrouching
          ? 0.62
          : Math.abs(state.leanAmount || 0) > 0.25
            ? 0.85
            : 1.0;
  return (speedRatio * 0.02 + airborneBonus) * stanceMult * (1 - ads * 0.72);
}

/**
 * Pure Domination capture progress updater.
 */
export function advanceCaptureZone(zone, friendlyCount, enemyCount, dt) {
  const next = { ...zone };
  const captureRate = 0.22; // ~4.5s solo capture
  const net = friendlyCount - enemyCount;

  next.contested = friendlyCount > 0 && enemyCount > 0;
  if (next.contested) {
    return next;
  }

  if (net > 0) {
    const rate = captureRate * Math.min(2, net) * dt;
    if (next.owner !== 'friendly') {
      next.progress = Math.min(1, next.progress + rate);
      if (next.progress >= 1) {
        next.owner = 'friendly';
        next.progress = 1;
      }
    } else {
      next.progress = Math.min(1, next.progress + rate);
    }
  } else if (net < 0) {
    const rate = captureRate * Math.min(2, Math.abs(net)) * dt;
    if (next.owner !== 'enemy') {
      next.progress = Math.max(-1, next.progress - rate);
      if (next.progress <= -1) {
        next.owner = 'enemy';
        next.progress = -1;
      }
    } else {
      next.progress = Math.max(-1, next.progress - rate);
    }
  } else {
    // Slowly settle partial unclaimed progress back toward current owner
    const target = next.owner === 'friendly' ? 1 : next.owner === 'enemy' ? -1 : 0;
    const settle = 0.08 * dt;
    if (next.progress < target) next.progress = Math.min(target, next.progress + settle);
    else if (next.progress > target) next.progress = Math.max(target, next.progress - settle);
  }

  return next;
}

export const DEFAULT_KEYBINDS = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  sprint: 'ShiftLeft',
  crouch: 'KeyC',
  leanLeft: 'KeyQ',
  leanRight: 'KeyE',
  reload: 'KeyR',
  fireMode: 'KeyB',
  grenade: 'KeyG',
  inspect: 'KeyF',
  weapon1: 'Digit1',
  weapon2: 'Digit2',
  weapon3: 'Digit3',
  weapon4: 'Digit4',
  scoreboard: 'Tab',
};

export const KEYBIND_LABELS = {
  forward: 'Move Forward',
  backward: 'Move Backward',
  left: 'Strafe Left',
  right: 'Strafe Right',
  jump: 'Jump / Mantle',
  sprint: 'Sprint (2× Tac Sprint)',
  crouch: 'Crouch / Slide',
  leanLeft: 'Lean Left',
  leanRight: 'Lean Right',
  reload: 'Reload',
  fireMode: 'Fire Mode',
  grenade: 'Frag Grenade',
  inspect: 'Inspect Weapon',
  weapon1: 'Primary (M4A1)',
  weapon2: 'SMG (MP5)',
  weapon3: 'Sniper (Intervention)',
  weapon4: 'Sidearm (Glock-17)',
  scoreboard: 'Scoreboard',
};

export const DEFAULT_SETTINGS = {
  fov: 82,
  hipSensitivity: 1.0,
  adsSensitivity: 0.65,
  masterVolume: 0.75,
  sfxVolume: 0.85,
  viewmodelOffsetX: 0,
  viewmodelOffsetY: 0,
  viewmodelOffsetZ: 0,
  crosshair: {
    color: '#e6f5ff',
    length: 8,
    thickness: 2,
    gap: 6,
    centerDot: true,
    outline: true,
  },
  keybinds: { ...DEFAULT_KEYBINDS },
};

const SETTINGS_STORAGE_KEY = 'frontline_fps_settings_v1';
const LOADOUT_STORAGE_KEY = 'frontline_fps_loadout_v1';

export function formatKeyCode(code) {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = {
    Space: 'SPACE',
    ShiftLeft: 'L-SHIFT',
    ShiftRight: 'R-SHIFT',
    ControlLeft: 'L-CTRL',
    ControlRight: 'R-CTRL',
    AltLeft: 'L-ALT',
    Tab: 'TAB',
    Escape: 'ESC',
    ArrowUp: 'UP',
    ArrowDown: 'DOWN',
    ArrowLeft: 'LEFT',
    ArrowRight: 'RIGHT',
  };
  return map[code] || code.toUpperCase();
}

export function loadSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      crosshair: {
        ...DEFAULT_SETTINGS.crosshair,
        ...(parsed.crosshair || {}),
      },
      keybinds: {
        ...DEFAULT_KEYBINDS,
        ...(parsed.keybinds || {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings) {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLoadout() {
  try {
    const raw = window.localStorage.getItem(LOADOUT_STORAGE_KEY);
    if (!raw) return createDefaultLoadout();
    const parsed = JSON.parse(raw);
    const def = createDefaultLoadout();
    for (const key of Object.keys(def)) {
      if (parsed[key]) {
        def[key] = { ...def[key], ...parsed[key] };
      }
    }
    return def;
  } catch {
    return createDefaultLoadout();
  }
}

export function saveLoadout(loadout) {
  try {
    window.localStorage.setItem(LOADOUT_STORAGE_KEY, JSON.stringify(loadout));
  } catch {
    // ignore storage quota errors
  }
}
