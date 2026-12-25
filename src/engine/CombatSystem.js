import * as THREE from 'three';
import {
  calculateBallisticDamage,
  advanceCaptureZone,
  BOT_DIFFICULTIES,
  computeGrenadeSplashDamage,
} from '../config/weapons.js';
import {
  getModeConfig,
  applyGauntletEvent,
  reflectDirection,
} from '../config/gamemodes.js';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _grenadeDir = new THREE.Vector3();
const _grenadeOrigin = new THREE.Vector3();

/**
 * Real WebSocket multiplayer client connecting to /ws on the Express server.
 * Falls back smoothly to local bots when offline.
 */
export class MultiplayerAdapter {
  constructor() {
    this.socket = null;
    this.connected = false;
    this.roomCode = null;
    this.selfId = null;
    this.selfTeam = 'friendly';
    this.handlers = new Map();
    this.pendingJoin = null;
  }

  connect(roomCode, name, mapId) {
    this.disconnect();
    if (typeof window === 'undefined') return false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    this.pendingJoin = { roomCode, name, mapId };

    try {
      this.socket = new WebSocket(url);
      this.socket.onopen = () => {
        this.connected = true;
        if (this.pendingJoin) {
          this.send('join', this.pendingJoin);
        }
        this._emit('connected', { url });
      };
      this.socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'room:joined' && msg.payload) {
            this.selfId = msg.payload.selfId;
            this.roomCode = msg.payload.roomCode;
            this.selfTeam = msg.payload.team || 'friendly';
          }
          this._emit(msg.type, msg.payload);
        } catch {
          // ignore malformed packet
        }
      };
      this.socket.onclose = () => {
        this.connected = false;
        this.roomCode = null;
        this.selfId = null;
        this._emit('disconnected', {});
      };
      this.socket.onerror = () => {
        this.connected = false;
        this._emit('error', { message: 'Unable to reach multiplayer server.' });
      };
      return true;
    } catch {
      return false;
    }
  }

  send(type, payload) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ type, payload }));
  }

  on(event, callback) {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(callback);
  }

  _emit(event, payload) {
    const list = this.handlers.get(event);
    if (list) list.forEach((fn) => fn(payload));
  }

  disconnect() {
    if (this.socket) {
      try {
        this.socket.onclose = null;
        this.socket.close();
      } catch {
        // ignore
      }
      this.socket = null;
    }
    this.connected = false;
    this.roomCode = null;
    this.selfId = null;
    this.pendingJoin = null;
  }
}

const ENEMY_CALLSIGNS = ['Viper', 'Kestrel', 'Rook', 'Sable', 'Warden'];
const ALLY_CALLSIGNS = ['Apex', 'Nomad', 'Cipher'];
const BOT_ROLES = ['assault', 'flanker', 'marksman', 'assault', 'flanker'];

const STREAK_LABELS = {
  2: 'DOUBLE KILL',
  3: 'TRIPLE KILL',
  4: 'QUAD KILL',
  5: 'RAMPAGE',
};

function createCharacterMesh(team, role = 'assault', isRemotePlayer = false) {
  const group = new THREE.Group();
  const isEnemy = team === 'enemy';
  const armorColor = isEnemy
    ? role === 'marksman' ? 0x552238 : role === 'flanker' ? 0x7c3a1d : 0x6b2d2d
    : isRemotePlayer ? 0x1e6091 : 0x2b4e6b;
  const accentColor = isEnemy
    ? role === 'marksman' ? 0xf43f5e : role === 'flanker' ? 0xfb923c : 0xef4444
    : isRemotePlayer ? 0x4ade80 : 0x38bdf8;

  const torsoMat = new THREE.MeshStandardMaterial({ color: armorColor, roughness: 0.62, metalness: 0.28, userData: { shared: false } });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x252b32, roughness: 0.42, metalness: 0.56, userData: { shared: false } });
  const visorMat = new THREE.MeshBasicMaterial({ color: accentColor, userData: { shared: false } });
  const limbMat = new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.85, metalness: 0.08, userData: { shared: false } });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x181c20, roughness: 0.35, metalness: 0.82, userData: { shared: false } });

  // Grounded contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.36, depthWrite: false, userData: { shared: false } })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.19), limbMat);
  leftLeg.position.set(-0.14, 0.39, 0);
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.19), limbMat);
  rightLeg.position.set(0.14, 0.39, 0);
  bodyPivot.add(rightLeg);

  // Torso plate carrier
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.64, 0.28), torsoMat);
  torso.position.set(0, 1.09, 0);
  bodyPivot.add(torso);

  // Role-distinct silhouette attachments (shoulder pads / pack / marksman antenna)
  if (role === 'assault' || isRemotePlayer) {
    const lPad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.24), headMat);
    lPad.position.set(-0.31, 1.34, 0);
    bodyPivot.add(lPad);
    const rPad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.24), headMat);
    rPad.position.set(0.31, 1.34, 0);
    bodyPivot.add(rPad);
  }
  if (role === 'flanker') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.16), headMat);
    pack.position.set(0, 1.12, 0.2);
    bodyPivot.add(pack);
  }
  if (role === 'marksman') {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), visorMat);
    antenna.position.set(-0.18, 1.56, 0.14);
    bodyPivot.add(antenna);
    const cloak = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 0.34), torsoMat);
    cloak.position.set(0, 1.32, 0.02);
    bodyPivot.add(cloak);
  }

  // Arms
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.16), limbMat);
  leftArm.position.set(-0.32, 1.08, 0.08);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.16), limbMat);
  rightArm.position.set(0.32, 1.08, 0.08);
  bodyPivot.add(rightArm);

  // Weapon silhouette
  const gunLen = role === 'marksman' ? 0.88 : role === 'flanker' ? 0.46 : 0.62;
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, gunLen), gunMat);
  rifle.position.set(0.24, 1.12, -gunLen * 0.48);
  bodyPivot.add(rifle);

  const muzzleGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff9f43, transparent: true, opacity: 0.9 })
  );
  muzzleGlow.position.set(0.24, 1.13, -gunLen - 0.02);
  muzzleGlow.visible = false;
  bodyPivot.add(muzzleGlow);

  // Marksman laser telegraph beam
  let sniperLaser = null;
  if (role === 'marksman') {
    const laserGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 5);
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, -0.5);
    const laserMat = new THREE.MeshBasicMaterial({
      color: 0xff2f55,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    sniperLaser = new THREE.Mesh(laserGeo, laserMat);
    sniperLaser.position.set(0.24, 1.13, -gunLen - 0.04);
    sniperLaser.visible = false;
    bodyPivot.add(sniperLaser);
  }

  // Helmet + visor (pushed cleanly forward to z = -0.162 to eliminate z-fighting with head face at -0.145!)
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.29, 0.29), headMat);
  head.position.set(0, 1.56, 0);
  bodyPivot.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.025), visorMat);
  visor.position.set(0, 1.57, -0.162);
  bodyPivot.add(visor);

  return {
    group,
    bodyPivot,
    torsoMat,
    headMat,
    muzzleGlow,
    sniperLaser,
    leftLeg,
    rightLeg,
    hitboxes: [head, torso, leftLeg, rightLeg, leftArm, rightArm],
    parts: { head, torso, leftLeg, rightLeg, leftArm, rightArm },
  };
}

/**
 * High-precision raycast ballistics, pooled bullet tracers, impact sparks/decals,
 * frag grenades with bounce physics & radial splash, hitbox detection, smart role-based
 * AI bots, real WebSocket multiplayer avatars, killstreaks, floating damage numbers,
 * Domination zone capture, and Firing Range telemetry.
 */
export class CombatSystem {
  constructor(scene, camera, arenaMap, audioEngine, viewmodelRig, callbacks) {
    this.scene = scene;
    this.camera = camera;
    this.arenaMap = arenaMap;
    this.audio = audioEngine;
    this.viewmodel = viewmodelRig;
    this.callbacks = callbacks;

    this.raycaster = new THREE.Raycaster();
    this.multiplayer = new MultiplayerAdapter();
    this.difficultyId = 'veteran';

    // Remote multiplayer players map: id -> { id, name, team, mesh, targetPos, targetYaw, alive, hp, kills, deaths, captures }
    this.remotePlayers = new Map();
    this.mpChat = [];
    this.mpStatus = { connected: false, roomCode: null, error: null, team: 'friendly' };

    this._bindMultiplayerEvents();

    // Pooled tracers
    this.tracerGeo = new THREE.CylinderGeometry(0.014, 0.014, 1, 5);
    this.tracerGeo.rotateX(Math.PI / 2);
    this.tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.enemyTracerMat = new THREE.MeshBasicMaterial({
      color: 0xff5a4a,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.tracers = [];
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(this.tracerGeo, this.tracerMat);
      m.visible = false;
      this.scene.add(m);
      this.tracers.push({ mesh: m, life: 0, maxLife: 0.09 });
    }
    this.tracerIdx = 0;

    // Pooled impact sparks
    this.sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc45c });
    this.sparks = [];
    for (let i = 0; i < 56; i++) {
      const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      m.visible = false;
      this.scene.add(m);
      this.sparks.push({ mesh: m, vel: new THREE.Vector3(), life: 0 });
    }
    this.sparkIdx = 0;

    // Pooled bullet impact decals
    this.decalGeo = new THREE.CircleGeometry(0.045, 8);
    this.decalMat = new THREE.MeshBasicMaterial({
      color: 0x16191d,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.decals = [];
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(this.decalGeo, this.decalMat);
      m.visible = false;
      this.scene.add(m);
      this.decals.push({ mesh: m, life: 0 });
    }
    this.decalIdx = 0;

    // Pooled frag grenades + explosion bursts
    this.grenadeGeo = new THREE.SphereGeometry(0.085, 10, 10);
    this.grenadeMat = new THREE.MeshStandardMaterial({ color: 0x3b4d38, roughness: 0.5, metalness: 0.35 });
    this.grenadeRingGeo = new THREE.RingGeometry(0.2, 0.45, 24);
    this.grenadeRingGeo.rotateX(-Math.PI / 2);
    this.grenades = [];
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.grenades.push({
        mesh,
        vel: new THREE.Vector3(),
        fuse: 0,
        active: false,
        byTeam: 'friendly',
        ownerName: 'You',
        ownerId: 'player',
      });
    }
    this.grenadeIdx = 0;

    // Explosion visuals (expanding fireball sphere + ground shockwave ring)
    this.blastSphereGeo = new THREE.IcosahedronGeometry(1, 1);
    this.blasts = [];
    for (let i = 0; i < 4; i++) {
      const sphereMat = new THREE.MeshBasicMaterial({
        color: 0xff8c2b,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffe099,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const sphere = new THREE.Mesh(this.blastSphereGeo, sphereMat);
      const ring = new THREE.Mesh(this.grenadeRingGeo, ringMat);
      sphere.visible = false;
      ring.visible = false;
      this.scene.add(sphere, ring);
      this.blasts.push({ sphere, ring, sphereMat, ringMat, life: 0, maxLife: 0.45 });
    }
    this.blastIdx = 0;

    // Bots & match state
    this.bots = [];
    this.botHitboxes = [];
    this.zones = [];
    this.gameMode = 'domination';
    this.hotZoneIndex = 1;
    this.hotZoneTimer = 22;
    this.gauntletState = { active: false, timeLeft: 60, score: 0, streak: 0, bestStreak: 0, multiplier: 1 };
    this.currentShotCtx = {};
    this.scores = { friendly: 0, enemy: 0 };
    this.ticketLimit = 150;
    this.ticketTimer = 0;
    this.matchEnded = false;

    this.playerStats = this._createFreshPlayerStats('You', 'friendly');
    this.hitLog = [];
    this.killfeed = [];
    this.floatingDamages = [];
    this.floatingDamagePool = [];
    for (let i = 0; i < 16; i++) {
      this.floatingDamagePool.push({
        id: '',
        worldPos: new THREE.Vector3(),
        text: '',
        color: '#ffffff',
        ttl: 0,
        maxTtl: 0.72,
        active: false,
      });
    }
    this.streakCount = 0;
    this.streakWindow = 0;
    this.killstreakBanner = null;
  }

  _createFreshPlayerStats(name, team) {
    return {
      name,
      team,
      hp: 100,
      maxHp: 100,
      alive: true,
      respawnTimer: 0,
      kills: 0,
      deaths: 0,
      headshots: 0,
      captures: 0,
      shots: 0,
      hits: 0,
      damageDealt: 0,
      lastHitDmg: 0,
      lastHitZone: 'torso',
      regenDelay: 0,
    };
  }

  _bindMultiplayerEvents() {
    this.multiplayer.on('connected', () => {
      this.mpStatus.connected = true;
      this.mpStatus.error = null;
      this.callbacks.onMpChange?.();
    });

    this.multiplayer.on('disconnected', () => {
      this.mpStatus.connected = false;
      this.mpStatus.roomCode = null;
      this._clearRemotePlayers();
      this.callbacks.onMpChange?.();
    });

    this.multiplayer.on('error', (p) => {
      this.mpStatus.error = p?.message || 'Connection error';
      this.callbacks.onMpChange?.();
    });

    this.multiplayer.on('room:joined', (payload) => {
      if (!payload) return;
      this.mpStatus.connected = true;
      this.mpStatus.roomCode = payload.roomCode;
      this.mpStatus.team = payload.team || 'friendly';
      this.mpStatus.error = null;
      this.playerStats.team = this.mpStatus.team;
      if (payload.scores) this.scores = { ...payload.scores };
      this._clearRemotePlayers();
      for (const p of payload.players || []) {
        if (p.id !== payload.selfId) this._upsertRemotePlayer(p);
      }
      this.callbacks.onMpChange?.(payload.mapId);
    });

    this.multiplayer.on('player:joined', (p) => {
      if (!p || p.id === this.multiplayer.selfId) return;
      this._upsertRemotePlayer(p);
      this.mpChat.push({ id: `${Date.now()}_sys`, system: true, text: `${p.name} joined (${p.team === 'friendly' ? 'Blue' : 'Red'})` });
      if (this.mpChat.length > 20) this.mpChat.shift();
      this.callbacks.onMpChange?.();
    });

    this.multiplayer.on('player:left', (p) => {
      if (!p) return;
      const existing = this.remotePlayers.get(p.id);
      if (existing) {
        this.scene.remove(existing.char.group);
        this.remotePlayers.delete(p.id);
        this.mpChat.push({ id: `${Date.now()}_sys`, system: true, text: `${existing.name} left` });
        if (this.mpChat.length > 20) this.mpChat.shift();
      }
      this.callbacks.onMpChange?.();
    });

    this.multiplayer.on('player:move', (p) => {
      if (!p || p.id === this.multiplayer.selfId) return;
      this._upsertRemotePlayer(p);
    });

    this.multiplayer.on('player:shoot', (p) => {
      if (!p || !p.start || !p.end) return;
      const rp = this.remotePlayers.get(p.id);
      const isEnemy = rp ? rp.team !== this.playerStats.team : true;
      _v1.set(p.start.x, p.start.y, p.start.z);
      _v2.set(p.end.x, p.end.y, p.end.z);
      this._spawnTracer(_v1, _v2, isEnemy);
      const dist = this.camera.position.distanceTo(_v1);
      this.audio.playShot(p.weaponId || 'm4a1', Boolean(p.suppressed), THREE.MathUtils.clamp(1 - dist / 55, 0.08, 0.5));
    });

    this.multiplayer.on('player:damaged', (p) => {
      if (!p) return;
      if (p.targetId === this.multiplayer.selfId) {
        const attacker = this.remotePlayers.get(p.attackerId);
        const srcPos = attacker ? attacker.char.group.position : this.camera.position;
        this._damagePlayer(p.dmg, srcPos, p.attackerName || 'Enemy', p.weaponName || 'Rifle', false);
      }
    });

    this.multiplayer.on('player:kill', (p) => {
      if (!p) return;
      if (p.scores) this.scores = { ...p.scores };
      const isPlayerKiller = p.killerId === this.multiplayer.selfId;
      if (isPlayerKiller) {
        this.playerStats.kills += 1;
        this._registerKillstreak();
        this.audio.playHitmarker('kill');
        this.callbacks.onHitmarker('kill', 100);
      } else {
        const killerRp = this.remotePlayers.get(p.killerId);
        if (killerRp) killerRp.kills += 1;
      }
      if (p.victimId !== this.multiplayer.selfId) {
        const victimRp = this.remotePlayers.get(p.victimId);
        if (victimRp) {
          victimRp.deaths += 1;
          victimRp.alive = false;
          victimRp.char.group.visible = false;
        }
      }
      this._pushKillfeed(p.killerName, p.victimName, p.weaponName, p.headshot, isPlayerKiller);
    });

    this.multiplayer.on('match:end', (p) => {
      if (!p) return;
      if (p.scores) this.scores = { ...p.scores };
      this.matchEnded = true;
      const won = p.winnerTeam === this.playerStats.team;
      this.callbacks.onMatchEnd(won ? 'victory' : 'defeat');
    });

    this.multiplayer.on('match:restart', (p) => {
      if (!p) return;
      if (p.scores) this.scores = { ...p.scores };
      this.matchEnded = false;
      this.playerStats.hp = 100;
      this.playerStats.alive = true;
      this.playerStats.kills = 0;
      this.playerStats.deaths = 0;
      this.playerStats.captures = 0;
      for (const pl of p.players || []) {
        if (pl.id !== this.multiplayer.selfId) this._upsertRemotePlayer(pl);
      }
      this.callbacks.onMpRestart?.();
    });

    this.multiplayer.on('chat:msg', (m) => {
      if (!m) return;
      this.mpChat.push(m);
      if (this.mpChat.length > 24) this.mpChat.shift();
      this.callbacks.onMpChange?.();
    });
  }

  _upsertRemotePlayer(p) {
    let rp = this.remotePlayers.get(p.id);
    if (!rp) {
      const char = createCharacterMesh(p.team || 'enemy', 'assault', true);
      char.parts.head.userData = { isRemote: true, remoteId: p.id, zone: 'head' };
      char.parts.torso.userData = { isRemote: true, remoteId: p.id, zone: 'torso' };
      char.parts.leftLeg.userData = { isRemote: true, remoteId: p.id, zone: 'limbs' };
      char.parts.rightLeg.userData = { isRemote: true, remoteId: p.id, zone: 'limbs' };
      char.parts.leftArm.userData = { isRemote: true, remoteId: p.id, zone: 'limbs' };
      char.parts.rightArm.userData = { isRemote: true, remoteId: p.id, zone: 'limbs' };
      char.group.position.set(p.x || 0, p.y || 0, p.z || 0);
      this.scene.add(char.group);
      rp = {
        id: p.id,
        name: p.name || 'Operator',
        team: p.team || 'enemy',
        char,
        targetPos: new THREE.Vector3(p.x || 0, p.y || 0, p.z || 0),
        targetYaw: p.yaw || 0,
        alive: p.alive !== false,
        hp: p.hp ?? 100,
        kills: p.kills || 0,
        deaths: p.deaths || 0,
        captures: p.captures || 0,
        walkPhase: 0,
      };
      this.remotePlayers.set(p.id, rp);
    } else {
      rp.name = p.name || rp.name;
      rp.team = p.team || rp.team;
      rp.targetPos.set(p.x ?? rp.targetPos.x, p.y ?? rp.targetPos.y, p.z ?? rp.targetPos.z);
      rp.targetYaw = p.yaw ?? rp.targetYaw;
      rp.alive = p.alive !== false;
      rp.hp = p.hp ?? rp.hp;
      rp.kills = p.kills ?? rp.kills;
      rp.deaths = p.deaths ?? rp.deaths;
      rp.captures = p.captures ?? rp.captures;
    }
    rp.char.group.visible = rp.alive;
  }

  _clearRemotePlayers() {
    const disposedGeos = new Set();
    const disposedMats = new Set();
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.char.group);
      rp.char.group.traverse((o) => {
        if (o.geometry && !disposedGeos.has(o.geometry)) {
          disposedGeos.add(o.geometry);
          o.geometry.dispose();
        }
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const mat of mats) {
          if (mat && !disposedMats.has(mat) && mat.userData?.shared !== true) {
            disposedMats.add(mat);
            mat.dispose();
          }
        }
      });
    }
    this.remotePlayers.clear();
  }

  setDifficulty(diffId) {
    if (BOT_DIFFICULTIES[diffId]) {
      this.difficultyId = diffId;
    }
  }

  resetMatch(mapId, gameMode = this.gameMode) {
    this.clearBots();
    const modeCfg = getModeConfig(gameMode, mapId);
    this.gameMode = modeCfg.id;
    this.ticketLimit = modeCfg.ticketLimit || 150;
    this.hotZoneIndex = 1;
    this.hotZoneTimer = modeCfg.rotateSeconds || 22;
    this.gauntletState = {
      active: modeCfg.id === 'gauntlet',
      timeLeft: modeCfg.durationSeconds || 60,
      score: 0,
      streak: 0,
      bestStreak: 0,
      multiplier: 1,
    };
    this.matchEnded = false;
    this.scores = { friendly: 0, enemy: 0 };
    this.ticketTimer = 0;
    this.hitLog = [];
    this.killfeed = [];
    this.floatingDamages = [];
    this.streakCount = 0;
    this.streakWindow = 0;
    this.killstreakBanner = null;
    for (const g of this.grenades) {
      g.active = false;
      g.mesh.visible = false;
    }

    const name = this.playerStats.name || 'You';
    const team = this.mpStatus.connected ? this.mpStatus.team : 'friendly';
    this.playerStats = this._createFreshPlayerStats(name, team);

    this.zones = this.arenaMap.zones.map((z, idx) => ({
      ...z,
      active: this.gameMode === 'hotzone' ? idx === this.hotZoneIndex : true,
    }));
    this.arenaMap.updateZoneVisuals(this.zones);

    if (mapId === 'cargo_arena') {
      // Spawn smart role-based bots (keep arena lively even during small multiplayer rooms!)
      const enemyCount = this.mpStatus.connected ? 3 : 5;
      const allyCount = this.mpStatus.connected ? 2 : 3;
      for (let i = 0; i < enemyCount; i++) {
        this._spawnBot(ENEMY_CALLSIGNS[i], 'enemy', i, BOT_ROLES[i % BOT_ROLES.length]);
      }
      for (let i = 0; i < allyCount; i++) {
        this._spawnBot(ALLY_CALLSIGNS[i], 'friendly', i + 1, i === 0 ? 'assault' : 'flanker');
      }
    } else {
      this._updateRangeBoard();
    }
  }

  clearBots() {
    for (const bot of this.bots) {
      this.scene.remove(bot.group);
      bot.group.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    }
    this.bots = [];
    this.botHitboxes = [];
  }

  _spawnBot(name, team, index, role = 'assault') {
    const char = createCharacterMesh(team, role, false);
    const isEnemy = team === 'enemy';
    const spawns = this.arenaMap.spawnPoints[team];
    const sp = spawns[index % spawns.length] || { x: isEnemy ? 28 : -28, y: 0, z: 0 };
    char.group.position.set(sp.x, sp.y || 0, sp.z);
    this.scene.add(char.group);

    const bot = {
      id: `${team}_${index}`,
      name,
      team,
      role,
      ...char,
      hp: role === 'assault' ? 115 : 95,
      maxHp: role === 'assault' ? 115 : 95,
      alive: true,
      respawnTimer: 0,
      koTimer: 0,
      flashTimer: 0,
      kills: 0,
      deaths: 0,
      captures: 0,
      state: 'patrol', // patrol | strafe | cover | retreat
      targetPos: new THREE.Vector3(0, 0, 0),
      stateTimer: 1.5 + Math.random() * 2,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      fireCooldown: 0.7 + Math.random() * 1.1,
      grenadeCooldown: 9 + Math.random() * 8,
      spawnGrace: 1.5,
      telegraphTimer: 0,
      burstRemaining: 0,
      burstTimer: 0,
      walkPhase: Math.random() * 6,
    };

    char.parts.head.userData = { isBot: true, bot, zone: 'head' };
    char.parts.torso.userData = { isBot: true, bot, zone: 'torso' };
    char.parts.leftLeg.userData = { isBot: true, bot, zone: 'limbs' };
    char.parts.rightLeg.userData = { isBot: true, bot, zone: 'limbs' };
    char.parts.leftArm.userData = { isBot: true, bot, zone: 'limbs' };
    char.parts.rightArm.userData = { isBot: true, bot, zone: 'limbs' };

    this.botHitboxes.push(...char.hitboxes);
    this.bots.push(bot);
    this._pickNextWaypoint(bot);
  }

  _pickSafestSpawn(team, fallbackIndex = 0) {
    const spawns = this.arenaMap.spawnPoints[team] || this.arenaMap.spawnPoints.friendly;
    if (!spawns.length) return { x: team === 'enemy' ? 28 : -28, y: 0, z: 0 };
    if (this.bots.length === 0) return spawns[fallbackIndex % spawns.length];

    let best = spawns[0];
    let bestScore = -1;
    for (const sp of spawns) {
      let minDist = 999;
      for (const b of this.bots) {
        if (!b.alive || b.team === team) continue;
        const d = Math.hypot(b.group.position.x - sp.x, b.group.position.z - sp.z);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestScore) {
        bestScore = minDist;
        best = sp;
      }
    }
    return best;
  }

  _pickNextWaypoint(bot) {
    const wps = this.arenaMap.botWaypoints;
    if (!wps.length) return;
    // Marksman prefers elevated/outer perimeter lanes
    if (bot.role === 'marksman' && this.arenaMap.coverSpots.length > 0 && Math.random() < 0.6) {
      const spot = this.arenaMap.coverSpots[Math.floor(Math.random() * this.arenaMap.coverSpots.length)];
      bot.targetPos.set(spot.x + (Math.random() - 0.5) * 2.5, 0, spot.z + (Math.random() - 0.5) * 2.5);
      return;
    }
    const priorityZones = this.zones.filter((z) => z.owner !== bot.team);
    if (priorityZones.length > 0 && Math.random() < (bot.role === 'flanker' ? 0.5 : 0.78)) {
      const z = priorityZones[Math.floor(Math.random() * priorityZones.length)];
      bot.targetPos.set(z.x + (Math.random() - 0.5) * 4, 0, z.z + (Math.random() - 0.5) * 4);
    } else {
      const wp = wps[Math.floor(Math.random() * wps.length)];
      bot.targetPos.set(wp.x + (Math.random() - 0.5) * 3, 0, wp.z + (Math.random() - 0.5) * 3);
    }
  }

  throwGrenade(origin, dir, byTeam = 'friendly', ownerName = 'You', ownerId = 'player') {
    const slot = this.grenades[this.grenadeIdx];
    this.grenadeIdx = (this.grenadeIdx + 1) % this.grenades.length;
    slot.active = true;
    slot.fuse = 2.05;
    slot.byTeam = byTeam;
    slot.ownerName = ownerName;
    slot.ownerId = ownerId;
    slot.mesh.position.copy(origin).addScaledVector(dir, 0.55);
    slot.mesh.visible = true;
    slot.vel.copy(dir).multiplyScalar(17.5);
    slot.vel.y += 4.2;
    this.audio.playPinPull();
  }

  _detonateGrenade(g) {
    g.active = false;
    g.mesh.visible = false;
    const pos = g.mesh.position;
    const distToPlayer = this.camera.position.distanceTo(pos);
    const att = THREE.MathUtils.clamp(1 - distToPlayer / 48, 0.15, 1.0);
    this.audio.playExplosion(att);
    this.callbacks.onExplosion?.(THREE.MathUtils.clamp(1 - distToPlayer / 24, 0, 1));

    // Visual fireball + ground ring
    const b = this.blasts[this.blastIdx];
    this.blastIdx = (this.blastIdx + 1) % this.blasts.length;
    b.life = b.maxLife;
    b.sphere.position.copy(pos);
    b.sphere.scale.setScalar(0.5);
    b.sphere.visible = true;
    b.ring.position.set(pos.x, Math.max(0.06, pos.y * 0.08), pos.z);
    b.ring.scale.setScalar(0.5);
    b.ring.visible = true;
    this._spawnSparks(pos, 18);

    const blastRadius = 7.8;
    const byPlayer = g.ownerId === 'player';

    // Damage opposing bots in radius
    for (const bot of this.bots) {
      if (!bot.alive || bot.team === g.byTeam) continue;
      const d = bot.group.position.distanceTo(pos);
      const dmg = computeGrenadeSplashDamage(d, blastRadius, 145);
      if (dmg > 0) {
        this._damageBot(bot, dmg, 'torso', g.ownerName, 'Frag Grenade', byPlayer, g.ownerId);
      }
    }

    // Zero damage from friendly-bot grenades; mild reduced self-damage only if player threw it
    if (this.playerStats.alive) {
      const d = this.camera.position.distanceTo(pos);
      const rawDmg = computeGrenadeSplashDamage(d, blastRadius, 120);
      const teamScale = byPlayer ? 0.28 : g.byTeam === this.playerStats.team ? 0 : 1.0;
      const finalDmg = Math.round(rawDmg * teamScale);
      if (finalDmg > 0) {
        this._damagePlayer(finalDmg, pos, g.ownerName, 'Frag Grenade', true);
      }
    }
  }

  firePlayerShot(weaponStats, currentSpread, shotCtx = {}) {
    if (!this.playerStats.alive || this.matchEnded) return;
    this.currentShotCtx = shotCtx || {};

    this.playerStats.shots += 1;
    this.viewmodel.triggerFire(weaponStats);
    this.audio.playShot(weaponStats.id, weaponStats.suppressed, 1.0);

    // Apply random circular spread inside cone
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.random() * currentSpread;
    const ndcX = Math.cos(angle) * rad;
    const ndcY = Math.sin(angle) * rad;

    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    this.raycaster.far = 220;

    const enemyBotHitboxes = this.bots
      .filter((b) => b.alive && b.team !== this.playerStats.team)
      .flatMap((b) => b.hitboxes);

    const enemyRemoteHitboxes = [];
    for (const rp of this.remotePlayers.values()) {
      if (rp.alive && rp.team !== this.playerStats.team) {
        enemyRemoteHitboxes.push(...rp.char.hitboxes);
      }
    }

    const rangeHitboxes = (this.arenaMap.targetHitboxes || []).filter(
      (m) => m.userData?.target && m.userData.target.downTimer <= 0
    );

    const targets = [...enemyBotHitboxes, ...enemyRemoteHitboxes, ...rangeHitboxes, ...this.arenaMap.raycastMeshes];
    const hits = this.raycaster.intersectObjects(targets, false);

    this.viewmodel.getMuzzleWorldPosition(_v1);
    const endPoint = _v2.copy(this.raycaster.ray.origin).addScaledVector(this.raycaster.ray.direction, 120);
    let hitAnyTarget = false;

    const applyActorHit = (hit, dmgMult = 1.0, ricochet = false) => {
      const ud = hit.object.userData;
      const isChamber = this.gameMode === 'chamber';
      if (ud.isBot && ud.bot && ud.bot.alive) {
        hitAnyTarget = true;
        const dmg = isChamber
          ? 999
          : Math.round(calculateBallisticDamage(weaponStats, ud.zone, hit.distance) * dmgMult);
        this._damageBot(ud.bot, dmg, ud.zone, this.playerStats.name, ricochet ? `${weaponStats.name} ↺` : weaponStats.name, true, 'player');
        this._spawnFloatingDamage(hit.point, dmg, ricochet ? '#38bdf8' : ud.zone === 'head' ? '#fbbf24' : '#f8fafc', ud.zone === 'head' || ricochet);
        this._spawnSparks(hit.point, ricochet ? 10 : 7);
        return true;
      }
      if (ud.isRemote && ud.remoteId) {
        hitAnyTarget = true;
        const dmg = isChamber
          ? 999
          : Math.round(calculateBallisticDamage(weaponStats, ud.zone, hit.distance) * dmgMult);
        this.playerStats.hits += 1;
        this.playerStats.damageDealt += dmg;
        this.audio.playHitmarker(ud.zone === 'head' ? 'head' : 'body');
        this.callbacks.onHitmarker(ud.zone === 'head' ? 'head' : 'body', dmg);
        this._spawnFloatingDamage(hit.point, dmg, ricochet ? '#38bdf8' : ud.zone === 'head' ? '#fbbf24' : '#f8fafc', ud.zone === 'head' || ricochet);
        this._spawnSparks(hit.point, 7);
        // Send weaponId + zone only — server calculates authoritative damage!
        this.multiplayer.send('hit', {
          targetId: ud.remoteId,
          weaponId: weaponStats.id,
          zone: ud.zone,
        });
        return true;
      }
      if (ud.isTarget && ud.target) {
        hitAnyTarget = true;
        const dmg = Math.round(calculateBallisticDamage(weaponStats, ud.zone, hit.distance) * dmgMult);
        this._hitRangeTarget(ud.target, dmg, ud.zone, Boolean(ud.isGong), hit.point);
        this._spawnSparks(hit.point, ud.isGong ? 10 : 5);
        return true;
      }
      return false;
    };

    if (hits.length > 0) {
      const hit = hits[0];
      endPoint.copy(hit.point);
      if (!applyActorHit(hit, 1.0, false)) {
        this._spawnSparks(hit.point, 5);
        if (hit.face) {
          this._spawnDecal(hit.point, hit.face.normal);
          // Slide & Ricochet mode: hipfire bounces once off hard surfaces for +45% damage!
          if (this.gameMode === 'ricochet' && (shotCtx.adsProgress || 0) < 0.35) {
            const nWorld = _v3.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
            const d = this.raycaster.ray.direction;
            const ref = reflectDirection(d.x, d.y, d.z, nWorld.x, nWorld.y, nWorld.z);
            _dir.set(ref.x, ref.y, ref.z).normalize();
            const bounceOrigin = hit.point.clone().addScaledVector(nWorld, 0.08);
            this.raycaster.set(bounceOrigin, _dir);
            this.raycaster.far = 90;
            const bHits = this.raycaster.intersectObjects(targets, false);
            const bounceEnd = bounceOrigin.clone().addScaledVector(_dir, 55);
            if (bHits.length > 0) {
              bounceEnd.copy(bHits[0].point);
              if (!applyActorHit(bHits[0], 1.45, true)) {
                this._spawnSparks(bHits[0].point, 6);
              }
            }
            this._spawnTracer(bounceOrigin, bounceEnd, true);
            this.audio.playGongPing();
          }
        }
      }
    }

    if (this.gauntletState.active && !hitAnyTarget) {
      this.gauntletState = { ...this.gauntletState, ...applyGauntletEvent(this.gauntletState, { miss: true }) };
    }

    this._spawnTracer(_v1, endPoint, false);
    if (this.mpStatus.connected) {
      this.multiplayer.send('shoot', {
        weaponId: weaponStats.id,
        suppressed: weaponStats.suppressed,
        start: { x: _v1.x, y: _v1.y, z: _v1.z },
        end: { x: endPoint.x, y: endPoint.y, z: endPoint.z },
      });
    }
    this._updateRangeBoard();
  }

  _spawnFloatingDamage(worldPos, dmg, color, isHeadshot = false) {
    // Reuse pooled slot to avoid hot-path Vector3 allocation on rapid hits
    let slot = this.floatingDamagePool.find((item) => !item.active);
    if (!slot) slot = this.floatingDamagePool[0];
    slot.id = `${Date.now()}_${Math.random()}`;
    slot.worldPos.set(
      worldPos.x + (Math.random() - 0.5) * 0.25,
      worldPos.y + 0.25,
      worldPos.z
    );
    slot.text = isHeadshot ? `${dmg}!` : `${dmg}`;
    slot.color = color;
    slot.ttl = 0.72;
    slot.maxTtl = 0.72;
    slot.active = true;
    if (!this.floatingDamages.includes(slot)) {
      this.floatingDamages.push(slot);
    }
  }

  _registerKillstreak() {
    this.streakCount = this.streakWindow > 0 ? this.streakCount + 1 : 1;
    this.streakWindow = 5.5;
    if (this.streakCount >= 2) {
      const label = STREAK_LABELS[Math.min(5, this.streakCount)] || 'RAMPAGE';
      this.killstreakBanner = { label, count: this.streakCount, ttl: 2.3 };
      this.audio.playKillStreak(this.streakCount);
    }
  }

  _hitRangeTarget(target, dmg, zone, isGong, hitPoint) {
    this.playerStats.hits += 1;
    this.playerStats.damageDealt += dmg;
    this.playerStats.lastHitDmg = dmg;
    this.playerStats.lastHitZone = zone;
    if (zone === 'head') this.playerStats.headshots += 1;

    const now = performance.now();
    this.hitLog.push({ t: now, dmg });
    target.flashTimer = 0.11;
    target.flashZone = zone;

    if (this.gauntletState.active && !this.matchEnded) {
      this.gauntletState = { ...this.gauntletState, ...applyGauntletEvent(this.gauntletState, { zone, isGong }) };
    }

    if (isGong) {
      this.audio.playGongPing();
      this.callbacks.onHitmarker('head', dmg);
      this._spawnFloatingDamage(hitPoint, dmg, '#38bdf8', true);
      return;
    }

    target.hp -= dmg;
    if (target.hp <= 0) {
      target.downTimer = 2.0;
      this.audio.playHitmarker('kill');
      this.callbacks.onHitmarker('kill', dmg);
      this._spawnFloatingDamage(hitPoint, dmg, '#ef4444', true);
    } else if (zone === 'head') {
      this.audio.playHitmarker('head');
      this.callbacks.onHitmarker('head', dmg);
      this._spawnFloatingDamage(hitPoint, dmg, '#fbbf24', true);
    } else {
      this.audio.playHitmarker('body');
      this.callbacks.onHitmarker('body', dmg);
      this._spawnFloatingDamage(hitPoint, dmg, '#f8fafc', false);
    }
  }

  _damageBot(bot, dmg, zone, attackerName, weaponName, byPlayer, attackerId = null) {
    if (bot.spawnGrace > 0) return;
    bot.hp -= dmg;
    bot.flashTimer = 0.07;

    if (byPlayer) {
      this.playerStats.hits += 1;
      this.playerStats.damageDealt += dmg;
      this.playerStats.lastHitDmg = dmg;
      this.playerStats.lastHitZone = zone;
      this.hitLog.push({ t: performance.now(), dmg });
    }

    if (bot.hp <= 0) {
      bot.alive = false;
      bot.deaths += 1;
      bot.koTimer = 0.45;
      bot.respawnTimer = 3.2;
      bot.muzzleGlow.visible = false;
      if (bot.sniperLaser) bot.sniperLaser.visible = false;

      if (byPlayer) {
        this.playerStats.kills += 1;
        if (zone === 'head') this.playerStats.headshots += 1;
        this._registerKillstreak();
        this.audio.playHitmarker('kill');
        this.callbacks.onHitmarker('kill', dmg);
        const ctx = this.currentShotCtx || {};
        const styleBonus = this.gameMode === 'hotzone' && (ctx.isSliding || Math.abs(ctx.leanAmount || 0) > 0.25) ? 2 : 0;
        if (styleBonus > 0) {
          this.killstreakBanner = {
            label: ctx.isSliding ? 'SLIDE BONUS +2' : 'LEAN BONUS +2',
            count: this.streakCount,
            ttl: 1.5,
          };
        }
        const pts = 2 + styleBonus;
        if (this.playerStats.team === 'friendly') {
          this.scores.friendly = Math.min(this.ticketLimit, this.scores.friendly + pts);
        } else {
          this.scores.enemy = Math.min(this.ticketLimit, this.scores.enemy + pts);
        }
        this.callbacks.onPlayerKill?.({
          isSliding: Boolean(ctx.isSliding),
          leanAmount: ctx.leanAmount || 0,
          viaGrenade: weaponName === 'Frag Grenade',
        });
      } else {
        // Attribute kill accurately by bot ID instead of string name
        const killerBot = attackerId
          ? this.bots.find((b) => b.id === attackerId)
          : this.bots.find((b) => b.name === attackerName);
        if (killerBot) killerBot.kills += 1;
        const killerTeam = killerBot ? killerBot.team : 'enemy';
        if (killerTeam === 'friendly') this.scores.friendly = Math.min(this.ticketLimit, this.scores.friendly + 1);
        else this.scores.enemy = Math.min(this.ticketLimit, this.scores.enemy + 1);
      }

      this._pushKillfeed(attackerName, bot.name, weaponName, zone === 'head', byPlayer);
    } else if (byPlayer) {
      const kind = zone === 'head' ? 'head' : 'body';
      this.audio.playHitmarker(kind);
      this.callbacks.onHitmarker(kind, dmg);
    } else if (bot.hp < bot.maxHp * 0.45) {
      // Tactical retreat to nearby cover when hurt!
      bot.state = 'retreat';
      bot.stateTimer = 2.0;
    }
  }

  _damagePlayer(dmg, sourcePos, attackerName, weaponName, addTicket = true) {
    if (!this.playerStats.alive || this.matchEnded) return;
    this.playerStats.hp = Math.max(0, this.playerStats.hp - dmg);
    this.playerStats.regenDelay = 4.2;
    this.audio.playDamageTaken();

    const dx = sourcePos.x - this.camera.position.x;
    const dz = sourcePos.z - this.camera.position.z;
    const worldAngle = Math.atan2(dx, dz);
    const camYaw = this.camera.rotation.y;
    const relAngle = worldAngle - camYaw + Math.PI;
    this.callbacks.onPlayerDamaged(relAngle, this.playerStats.hp);

    if (this.playerStats.hp <= 0) {
      this.playerStats.alive = false;
      this.playerStats.deaths += 1;
      this.playerStats.respawnTimer = 3.0;
      this.streakCount = 0;
      this.streakWindow = 0;
      if (addTicket) {
        if (this.playerStats.team === 'friendly') {
          this.scores.enemy = Math.min(this.ticketLimit, this.scores.enemy + 2);
        } else {
          this.scores.friendly = Math.min(this.ticketLimit, this.scores.friendly + 2);
        }
        this._pushKillfeed(attackerName, this.playerStats.name, weaponName, false, false);
      }
    }
  }

  _pushKillfeed(killer, victim, weapon, headshot, isPlayerKiller) {
    this.killfeed.unshift({
      id: `${Date.now()}_${Math.random()}`,
      killer,
      victim,
      weapon,
      headshot,
      isPlayerKiller,
      ttl: 5.5,
    });
    if (this.killfeed.length > 5) this.killfeed.pop();
  }

  _spawnTracer(start, end, isEnemy) {
    const slot = this.tracers[this.tracerIdx];
    this.tracerIdx = (this.tracerIdx + 1) % this.tracers.length;
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    slot.mesh.material = isEnemy ? this.enemyTracerMat : this.tracerMat;
    slot.mesh.position.copy(start).lerp(end, 0.5);
    slot.mesh.scale.set(1, 1, Math.min(dist, 90));
    slot.mesh.lookAt(end);
    slot.mesh.visible = true;
    slot.life = slot.maxLife;
  }

  _spawnSparks(pos, count) {
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.sparkIdx];
      this.sparkIdx = (this.sparkIdx + 1) % this.sparks.length;
      s.mesh.position.copy(pos);
      s.mesh.visible = true;
      s.life = 0.22 + Math.random() * 0.16;
      s.vel.set((Math.random() - 0.5) * 6.5, 1.8 + Math.random() * 4.8, (Math.random() - 0.5) * 6.5);
    }
  }

  _spawnDecal(pos, normal) {
    const d = this.decals[this.decalIdx];
    this.decalIdx = (this.decalIdx + 1) % this.decals.length;
    d.mesh.position.copy(pos).addScaledVector(normal, 0.018);
    _v1.copy(pos).add(normal);
    d.mesh.lookAt(_v1);
    d.mesh.visible = true;
    d.life = 14;
  }

  _updateRangeBoard() {
    if (this.arenaMap.mapId !== 'firing_range') return;
    const now = performance.now();
    this.hitLog = this.hitLog.filter((h) => now - h.t < 4000);
    const dmgWindow = this.hitLog.reduce((s, h) => s + h.dmg, 0);
    const dps = dmgWindow / 4;
    const accuracy = this.playerStats.shots > 0 ? (this.playerStats.hits / this.playerStats.shots) * 100 : 0;
    this.arenaMap.updateTelemetry({
      dps,
      accuracy,
      lastHit: this.playerStats.lastHitDmg,
      lastZone: this.playerStats.lastHitZone,
      headshots: this.playerStats.headshots,
      shots: this.playerStats.shots,
      hits: this.playerStats.hits,
    });
  }

  resetRangeTelemetry() {
    this.playerStats.shots = 0;
    this.playerStats.hits = 0;
    this.playerStats.headshots = 0;
    this.playerStats.damageDealt = 0;
    this.playerStats.lastHitDmg = 0;
    this.hitLog = [];
    this.arenaMap.resetTargets?.();
    this._updateRangeBoard();
  }

  update(dt, controller) {
    // Tick tracers
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (!t.mesh.visible) continue;
      t.life -= dt;
      if (t.life <= 0) t.mesh.visible = false;
    }

    // Tick sparks
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.mesh.visible) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.vel.y -= 14 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
    }

    // Tick decals
    for (let i = 0; i < this.decals.length; i++) {
      const d = this.decals[i];
      if (!d.mesh.visible) continue;
      d.life -= dt;
      if (d.life <= 0) d.mesh.visible = false;
    }

    // Tick frag grenades
    for (let i = 0; i < this.grenades.length; i++) {
      const g = this.grenades[i];
      if (!g.active) continue;
      g.fuse -= dt;
      g.vel.y -= 18 * dt;
      const nx = g.mesh.position.x + g.vel.x * dt;
      const ny = g.mesh.position.y + g.vel.y * dt;
      const nz = g.mesh.position.z + g.vel.z * dt;
      if (this._isPointBlocked(nx, nz, 0.12)) {
        g.vel.x *= -0.45;
        g.vel.z *= -0.45;
      } else {
        g.mesh.position.x = nx;
        g.mesh.position.z = nz;
      }
      const floorY = this.arenaMap.getGroundHeight(g.mesh.position.x, g.mesh.position.z, g.mesh.position.y) + 0.085;
      if (ny <= floorY) {
        g.mesh.position.y = floorY;
        g.vel.y *= -0.42;
        g.vel.x *= 0.72;
        g.vel.z *= 0.72;
      } else {
        g.mesh.position.y = ny;
      }
      g.mesh.rotation.x += dt * 8;
      g.mesh.rotation.z += dt * 6;
      if (g.fuse <= 0) {
        this._detonateGrenade(g);
      }
    }

    // Tick explosion visuals
    for (let i = 0; i < this.blasts.length; i++) {
      const b = this.blasts[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.sphere.visible = false;
        b.ring.visible = false;
        continue;
      }
      const t = 1 - b.life / b.maxLife;
      b.sphere.scale.setScalar(0.6 + t * 4.4);
      b.sphereMat.opacity = (1 - t) * 0.85;
      b.ring.scale.setScalar(0.8 + t * 14);
      b.ringMat.opacity = (1 - t) * 0.65;
    }

    // Tick killfeed, killstreak, and floating damage numbers
    for (let i = this.killfeed.length - 1; i >= 0; i--) {
      this.killfeed[i].ttl -= dt;
      if (this.killfeed[i].ttl <= 0) this.killfeed.splice(i, 1);
    }
    if (this.streakWindow > 0) this.streakWindow -= dt;
    if (this.killstreakBanner) {
      this.killstreakBanner.ttl -= dt;
      if (this.killstreakBanner.ttl <= 0) this.killstreakBanner = null;
    }
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      const fd = this.floatingDamages[i];
      fd.ttl -= dt;
      fd.worldPos.y += dt * 1.1;
      if (fd.ttl <= 0) {
        fd.active = false;
        this.floatingDamages.splice(i, 1);
      }
    }

    // Smoothly interpolate remote multiplayer avatars
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive) continue;
      const moveDist = rp.char.group.position.distanceTo(rp.targetPos);
      rp.char.group.position.lerp(rp.targetPos, Math.min(1, dt * 12));
      rp.char.group.rotation.y = rp.targetYaw;
      if (moveDist > 0.03) {
        rp.walkPhase += dt * 10;
        rp.char.leftLeg.rotation.x = Math.sin(rp.walkPhase) * 0.45;
        rp.char.rightLeg.rotation.x = -Math.sin(rp.walkPhase) * 0.45;
      } else {
        rp.char.leftLeg.rotation.x *= 0.85;
        rp.char.rightLeg.rotation.x *= 0.85;
      }
    }

    if (this.arenaMap.mapId === 'firing_range') {
      if (this.hitLog.length > 0) this._updateRangeBoard();
      if (this.gauntletState.active && !this.matchEnded) {
        this.gauntletState.timeLeft = Math.max(0, this.gauntletState.timeLeft - dt);
        if (this.gauntletState.timeLeft <= 0) {
          this.matchEnded = true;
          this.callbacks.onMatchEnd('victory');
        }
      }
      return;
    }

    // Player health regen / respawn
    if (!this.playerStats.alive) {
      this.playerStats.respawnTimer -= dt;
      if (this.playerStats.respawnTimer <= 0) {
        this.playerStats.alive = true;
        this.playerStats.hp = this.playerStats.maxHp;
        const spawns = this.arenaMap.spawnPoints[this.playerStats.team] || this.arenaMap.spawnPoints.friendly;
        controller.reset(spawns[0]);
        if (this.mpStatus.connected) this.multiplayer.send('respawn', {});
      }
    } else if (this.playerStats.hp < this.playerStats.maxHp) {
      if (this.playerStats.regenDelay > 0) {
        this.playerStats.regenDelay -= dt;
      } else {
        this.playerStats.hp = Math.min(this.playerStats.maxHp, this.playerStats.hp + 16 * dt);
      }
    }

    // Update role-based AI bots
    this._updateBots(dt, controller);

    // Update Domination Capture Zones & tickets
    if (!this.matchEnded) {
      // Rotate active ring in Hot Zone mode
      if (this.gameMode === 'hotzone' && this.zones.length > 0) {
        this.hotZoneTimer -= dt;
        if (this.hotZoneTimer <= 0) {
          this.hotZoneTimer = getModeConfig('hotzone', 'cargo_arena').rotateSeconds || 22;
          this.hotZoneIndex = (this.hotZoneIndex + 1) % this.zones.length;
          this.killstreakBanner = {
            label: `HOT ZONE → ${this.zones[this.hotZoneIndex].id}`,
            count: 0,
            ttl: 2.0,
          };
          this.audio.playZoneCaptured(true);
        }
      }

      let friendlyHeld = 0;
      let enemyHeld = 0;
      for (let i = 0; i < this.zones.length; i++) {
        const z = this.zones[i];
        const isActive = this.gameMode !== 'hotzone' || i === this.hotZoneIndex;
        if (!isActive) {
          this.zones[i] = { ...z, owner: 'neutral', progress: 0, contested: false, active: false };
          continue;
        }
        const prevOwner = z.owner;
        let fCount = 0;
        let eCount = 0;

        if (this.playerStats.alive) {
          const pd = Math.hypot(controller.position.x - z.x, controller.position.z - z.z);
          if (pd <= z.radius && Math.abs(controller.position.y - z.y) < 2.2) {
            if (this.playerStats.team === 'friendly') fCount++;
            else eCount++;
          }
        }
        for (const bot of this.bots) {
          if (!bot.alive) continue;
          const bd = Math.hypot(bot.group.position.x - z.x, bot.group.position.z - z.z);
          if (bd <= z.radius) {
            if (bot.team === 'friendly') fCount++;
            else eCount++;
          }
        }

        const updated = { ...advanceCaptureZone(z, fCount, eCount, dt), active: true };
        this.zones[i] = updated;

        if (updated.owner !== prevOwner && updated.owner !== 'neutral') {
          const isPlayerTeam = updated.owner === this.playerStats.team;
          this.audio.playZoneCaptured(isPlayerTeam);
          if (isPlayerTeam && this.playerStats.alive) {
            const pd = Math.hypot(controller.position.x - z.x, controller.position.z - z.z);
            if (pd <= z.radius + 1.5) this.playerStats.captures += 1;
          }
        }
        const holdWeight = this.gameMode === 'hotzone' ? 2 : 1;
        if (updated.owner === 'friendly') friendlyHeld += holdWeight;
        else if (updated.owner === 'enemy') enemyHeld += holdWeight;
      }

      this.arenaMap.updateZoneVisuals(this.zones);

      this.ticketTimer += dt;
      if (this.ticketTimer >= 1.5) {
        this.ticketTimer = 0;
        this.scores.friendly = Math.min(this.ticketLimit, this.scores.friendly + friendlyHeld);
        this.scores.enemy = Math.min(this.ticketLimit, this.scores.enemy + enemyHeld);
        if (this.scores.friendly >= this.ticketLimit || this.scores.enemy >= this.ticketLimit) {
          this.matchEnded = true;
          const won = this.playerStats.team === 'friendly'
            ? this.scores.friendly >= this.ticketLimit
            : this.scores.enemy >= this.ticketLimit;
          this.callbacks.onMatchEnd(won ? 'victory' : 'defeat');
        }
      }
    }
  }

  _steerAroundObstacles(pos, desiredDir) {
    // 3-ray whisker steering so bots glide smoothly around containers instead of stalling
    const stepDist = 1.6;
    if (!this._isPointBlocked(pos.x + desiredDir.x * stepDist, pos.z + desiredDir.z * stepDist, 0.52)) {
      return desiredDir;
    }
    const baseAngle = Math.atan2(desiredDir.z, desiredDir.x);
    const offsets = [0.65, -0.65, 1.25, -1.25, 2.0, -2.0];
    for (const off of offsets) {
      const ax = Math.cos(baseAngle + off);
      const az = Math.sin(baseAngle + off);
      if (!this._isPointBlocked(pos.x + ax * stepDist, pos.z + az * stepDist, 0.52)) {
        return desiredDir.set(ax, 0, az);
      }
    }
    return desiredDir;
  }

  _updateBots(dt, controller) {
    const diff = BOT_DIFFICULTIES[this.difficultyId] || BOT_DIFFICULTIES.veteran;

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];

      if (bot.flashTimer > 0) {
        bot.flashTimer -= dt;
        const flash = bot.flashTimer > 0;
        bot.torsoMat.emissive.setHex(flash ? 0xffffff : 0x000000);
        bot.torsoMat.emissiveIntensity = flash ? 0.55 : 0;
        bot.headMat.emissive.setHex(flash ? 0xfbbf24 : 0x000000);
        bot.headMat.emissiveIntensity = flash ? 0.7 : 0;
      }

      if (bot.spawnGrace > 0) bot.spawnGrace = Math.max(0, bot.spawnGrace - dt);
      if (bot.grenadeCooldown > 0) bot.grenadeCooldown = Math.max(0, bot.grenadeCooldown - dt);

      if (!bot.alive) {
        if (bot.koTimer > 0) {
          bot.koTimer -= dt;
          bot.bodyPivot.rotation.x = THREE.MathUtils.damp(bot.bodyPivot.rotation.x, -Math.PI / 2, 12, dt);
        } else {
          bot.group.visible = false;
        }
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          bot.alive = true;
          bot.hp = bot.maxHp;
          bot.spawnGrace = 1.5;
          bot.bodyPivot.rotation.x = 0;
          const sp = this._pickSafestSpawn(bot.team);
          bot.group.position.set(sp.x, sp.y || 0, sp.z);
          bot.group.visible = true;
          bot.state = 'patrol';
          this._pickNextWaypoint(bot);
        }
        continue;
      }

      const targetActor = this._findBotTarget(bot, controller);
      bot.stateTimer -= dt;

      if (targetActor) {
        const dist = bot.group.position.distanceTo(targetActor.pos);
        const dx = targetActor.pos.x - bot.group.position.x;
        const dz = targetActor.pos.z - bot.group.position.z;
        const targetYaw = Math.atan2(-dx, -dz);
        bot.group.rotation.y = targetYaw;

        // Tactical bot grenade throw when assault/flanker sees an enemy at mid-range
        if ((bot.role === 'assault' || bot.role === 'flanker') && bot.grenadeCooldown <= 0 && dist > 10 && dist < 24 && Math.random() < 0.012) {
          bot.grenadeCooldown = 14 + Math.random() * 10;
          _grenadeOrigin.set(bot.group.position.x, bot.group.position.y + 1.4, bot.group.position.z);
          _grenadeDir.copy(targetActor.pos).sub(_grenadeOrigin).normalize();
          this.throwGrenade(_grenadeOrigin, _grenadeDir, bot.team, bot.name, bot.id);
        }

        if (bot.stateTimer <= 0) {
          bot.strafeDir = -bot.strafeDir;
          bot.stateTimer = bot.role === 'flanker' ? 0.8 + Math.random() * 0.9 : 1.3 + Math.random() * 1.6;
        }

        // Role-specific combat movement
        let moveSpeed = bot.role === 'flanker' ? 4.4 : bot.role === 'marksman' ? 2.1 : 3.2;
        if (bot.state === 'retreat') {
          _dir.set(-dx, 0, -dz).normalize();
          moveSpeed = 4.6;
          if (bot.stateTimer <= 0) bot.state = 'strafe';
        } else if (bot.role === 'flanker' && dist > 11) {
          // Close angle aggressively while strafing
          _dir.set(dx * 0.45 + Math.cos(targetYaw) * bot.strafeDir * 1.1, 0, dz * 0.45 - Math.sin(targetYaw) * bot.strafeDir * 1.1).normalize();
        } else if (bot.role === 'marksman' && dist < 16) {
          // Backpedal to hold long sightlines
          _dir.set(-dx, 0, -dz).normalize();
        } else {
          _dir.set(Math.cos(targetYaw) * bot.strafeDir, 0, -Math.sin(targetYaw) * bot.strafeDir);
        }
        this._steerAroundObstacles(bot.group.position, _dir);

        const nx = bot.group.position.x + _dir.x * moveSpeed * dt;
        const nz = bot.group.position.z + _dir.z * moveSpeed * dt;
        if (!this._isPointBlocked(nx, nz, 0.45)) {
          bot.group.position.x = nx;
          bot.group.position.z = nz;
        } else {
          bot.strafeDir = -bot.strafeDir;
        }

        bot.walkPhase += moveSpeed * dt * 2.5;
        bot.leftLeg.rotation.x = Math.sin(bot.walkPhase) * 0.42;
        bot.rightLeg.rotation.x = -Math.sin(bot.walkPhase) * 0.42;

        // Telegraph & role-specific burst fire
        if (bot.telegraphTimer > 0) {
          bot.telegraphTimer -= dt;
          bot.muzzleGlow.visible = true;
          if (bot.sniperLaser) {
            bot.sniperLaser.visible = true;
            bot.sniperLaser.scale.set(1, 1, Math.min(dist, 48));
          }
          if (bot.telegraphTimer <= 0) {
            bot.burstRemaining = bot.role === 'marksman' ? 1 : bot.role === 'flanker' ? 4 : 3;
            bot.burstTimer = 0;
            if (bot.sniperLaser) bot.sniperLaser.visible = false;
          }
        } else if (bot.burstRemaining > 0) {
          bot.burstTimer -= dt;
          if (bot.burstTimer <= 0) {
            bot.burstRemaining--;
            bot.burstTimer = bot.role === 'flanker' ? 0.095 : 0.14;
            this._fireBotShot(bot, targetActor, diff);
          }
        } else {
          bot.muzzleGlow.visible = false;
          if (bot.sniperLaser) bot.sniperLaser.visible = false;
          bot.fireCooldown -= dt;
          const maxRange = bot.role === 'marksman' ? 54 : 42;
          if (bot.fireCooldown <= 0 && dist < maxRange) {
            bot.telegraphTimer = bot.role === 'marksman' ? diff.reactionTime + 0.38 : diff.reactionTime;
            bot.fireCooldown = bot.role === 'marksman' ? diff.fireInterval * 1.45 : diff.fireInterval * (0.85 + Math.random() * 0.4);
          }
        }
      } else {
        bot.muzzleGlow.visible = false;
        if (bot.sniperLaser) bot.sniperLaser.visible = false;
        const toWp = _v1.copy(bot.targetPos).sub(bot.group.position);
        toWp.y = 0;
        if (toWp.length() < 1.8 || bot.stateTimer <= 0) {
          this._pickNextWaypoint(bot);
          bot.stateTimer = 4 + Math.random() * 3;
        } else {
          toWp.normalize();
          this._steerAroundObstacles(bot.group.position, toWp);
          const speed = bot.role === 'flanker' ? 4.8 : 4.0;
          const nx = bot.group.position.x + toWp.x * speed * dt;
          const nz = bot.group.position.z + toWp.z * speed * dt;
          if (!this._isPointBlocked(nx, nz, 0.45)) {
            bot.group.position.x = nx;
            bot.group.position.z = nz;
          } else {
            this._pickNextWaypoint(bot);
          }
          bot.group.rotation.y = Math.atan2(-toWp.x, -toWp.z);
          bot.walkPhase += speed * dt * 2.5;
          bot.leftLeg.rotation.x = Math.sin(bot.walkPhase) * 0.45;
          bot.rightLeg.rotation.x = -Math.sin(bot.walkPhase) * 0.45;
        }
      }

      bot.group.position.x = THREE.MathUtils.clamp(bot.group.position.x, -34, 34);
      bot.group.position.z = THREE.MathUtils.clamp(bot.group.position.z, -24.5, 24.5);
    }
  }

  _isPointBlocked(x, z, r = 0.45) {
    for (let i = 0; i < this.arenaMap.colliders.length; i++) {
      const c = this.arenaMap.colliders[i];
      if (c.maxY <= 0.5) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        return true;
      }
    }
    return false;
  }

  _findBotTarget(bot, controller) {
    let best = null;
    let bestDist = bot.role === 'marksman' ? 54 : 38;
    const eyePos = _v1.set(bot.group.position.x, bot.group.position.y + 1.45, bot.group.position.z);

    if (bot.team !== this.playerStats.team && this.playerStats.alive) {
      const pPos = controller.position;
      const dist = eyePos.distanceTo(pPos);
      if (dist < bestDist && this._hasLineOfSight(eyePos, _v2.set(pPos.x, pPos.y + 1.25, pPos.z))) {
        bestDist = dist;
        best = { type: 'player', pos: pPos };
      }
    }

    for (const other of this.bots) {
      if (!other.alive || other.team === bot.team) continue;
      const dist = eyePos.distanceTo(other.group.position);
      if (dist < bestDist && this._hasLineOfSight(eyePos, _v2.set(other.group.position.x, other.group.position.y + 1.25, other.group.position.z))) {
        bestDist = dist;
        best = { type: 'bot', bot: other, pos: other.group.position };
      }
    }

    return best;
  }

  _hasLineOfSight(from, to) {
    _dir.copy(to).sub(from);
    const dist = _dir.length();
    if (dist < 0.5) return true;
    _dir.normalize();
    this.raycaster.set(from, _dir);
    this.raycaster.far = dist - 0.3;
    const hits = this.raycaster.intersectObjects(this.arenaMap.raycastMeshes, false);
    return hits.length === 0;
  }

  _fireBotShot(bot, targetActor, diff) {
    const start = _v1.set(bot.group.position.x, bot.group.position.y + 1.18, bot.group.position.z);
    const dist = start.distanceTo(targetActor.pos);
    const att = THREE.MathUtils.clamp(1 - dist / 52, 0.08, 0.45);
    const wId = bot.role === 'marksman' ? 'intervention' : bot.role === 'flanker' ? 'mp5' : 'm4a1';
    this.audio.playShot(wId, bot.role === 'flanker', att);

    const end = _v2.set(
      targetActor.pos.x + (Math.random() - 0.5) * 1.1,
      targetActor.pos.y + 1.2 + (Math.random() - 0.5) * 0.6,
      targetActor.pos.z + (Math.random() - 0.5) * 1.1
    );
    this._spawnTracer(start, end, bot.team !== this.playerStats.team);

    const hitChance = THREE.MathUtils.clamp(diff.accuracy - dist * 0.0055, 0.12, 0.56);
    if (Math.random() < hitChance) {
      const baseDmg = bot.role === 'marksman' ? 24 : bot.role === 'flanker' ? 8 : 11;
      const dmg = Math.max(4, Math.round((baseDmg + Math.random() * 4) * diff.damageMult));
      const wLabel = bot.role === 'marksman' ? 'Intervention' : bot.role === 'flanker' ? 'MP5' : 'M4A1';
      if (targetActor.type === 'player') {
        this._damagePlayer(dmg, bot.group.position, bot.name, wLabel);
      } else if (targetActor.bot && targetActor.bot.alive) {
        this._damageBot(targetActor.bot, dmg, 'torso', bot.name, wLabel, false, bot.id);
      }
    }
  }

  getProjectedDamageNumbers() {
    const out = [];
    for (let i = 0; i < this.floatingDamages.length; i++) {
      const fd = this.floatingDamages[i];
      _v3.copy(fd.worldPos).project(this.camera);
      if (_v3.z < -1 || _v3.z > 1) continue;
      out.push({
        id: fd.id,
        text: fd.text,
        color: fd.color,
        x: (_v3.x * 0.5 + 0.5) * 100,
        y: (-_v3.y * 0.5 + 0.5) * 100,
        alpha: Math.max(0, fd.ttl / fd.maxTtl),
      });
    }
    return out;
  }

  getRadarData(controller) {
    if (this.arenaMap.mapId !== 'cargo_arena') return null;
    const actors = [];
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      actors.push({ x: bot.group.position.x, z: bot.group.position.z, friendly: bot.team === this.playerStats.team });
    }
    for (const rp of this.remotePlayers.values()) {
      if (!rp.alive) continue;
      actors.push({ x: rp.char.group.position.x, z: rp.char.group.position.z, friendly: rp.team === this.playerStats.team, isHuman: true });
    }
    return {
      px: controller.position.x,
      pz: controller.position.z,
      yaw: controller.yaw,
      zones: this.zones.map((z) => ({ id: z.id, x: z.x, z: z.z, owner: z.owner, active: z.active !== false })),
      actors,
    };
  }

  getScoreboard() {
    const rows = [
      {
        id: 'player',
        name: this.playerStats.name,
        team: this.playerStats.team,
        kills: this.playerStats.kills,
        deaths: this.playerStats.deaths,
        captures: this.playerStats.captures,
        isPlayer: true,
      },
      ...Array.from(this.remotePlayers.values()).map((rp) => ({
        id: rp.id,
        name: `${rp.name} (MP)`,
        team: rp.team,
        kills: rp.kills,
        deaths: rp.deaths,
        captures: rp.captures,
        isPlayer: false,
      })),
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        kills: b.kills,
        deaths: b.deaths,
        captures: b.captures,
        isPlayer: false,
      })),
    ];
    return rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  }

  dispose() {
    this.clearBots();
    this._clearRemotePlayers();
    this.multiplayer.disconnect();
    this.tracers.forEach((t) => this.scene.remove(t.mesh));
    this.sparks.forEach((s) => this.scene.remove(s.mesh));
    this.decals.forEach((d) => this.scene.remove(d.mesh));
    this.grenades.forEach((g) => this.scene.remove(g.mesh));
    this.blasts.forEach((b) => {
      this.scene.remove(b.sphere, b.ring);
      b.sphereMat.dispose();
      b.ringMat.dispose();
    });
    this.tracerGeo.dispose();
    this.tracerMat.dispose();
    this.enemyTracerMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
    this.grenadeGeo.dispose();
    this.grenadeMat.dispose();
    this.grenadeRingGeo.dispose();
    this.blastSphereGeo.dispose();
  }
}
