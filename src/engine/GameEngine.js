import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { WEAPON_LIST, computeWeaponStats, getRecoilMultiplier, computeMovementSpreadBonus } from '../config/weapons.js';
import { getModeConfig, getDefaultModeForMap, rollRouletteLoadout } from '../config/gamemodes.js';
import { AudioEngine } from './AudioEngine.js';
import { ArenaMap } from '../world/ArenaMap.js';
import { PlayerController } from './PlayerController.js';
import { ViewmodelRig, buildWeaponMesh } from './ViewmodelRig.js';
import { CombatSystem } from './CombatSystem.js';

function detectSoftwareGl() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  constructor(mountEl, initialSettings, initialLoadout, onHudUpdate) {
    this.mountEl = mountEl;
    this.settings = initialSettings;
    this.loadout = initialLoadout;
    this.onHudUpdate = onHudUpdate;

    this.isSoftwareGl = detectSoftwareGl();
    this.mode = 'title'; // 'title' | 'gunsmith' | 'playing' | 'paused' | 'gameover'
    this.mapId = 'cargo_arena';
    this.matchResult = null;
    this.selectedWeaponId = 'm4a1';

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(mountEl.clientWidth || window.innerWidth, mountEl.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'fps-canvas');
    mountEl.appendChild(this.renderer.domElement);

    // Handle WebGL context loss safely
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    // World Scene & Camera
    this.scene = new THREE.Scene();
    const aspect = (mountEl.clientWidth || window.innerWidth) / Math.max(1, mountEl.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, aspect, 0.10, 340);
    this.scene.add(this.camera);

    // Studio RoomEnvironment reflection map (mandatory on all devices for realistic PBR metalness)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;

    // 3-Point Daylight Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xcfe4ff, 0x5c5346, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.95);
    this.keyLight.position.set(28, 44, 22);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 10;
      this.keyLight.shadow.camera.far = 120;
      const d = 40;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9bc4e8, 0.55);
    this.rimLight.position.set(-28, 18, -24);
    this.scene.add(this.rimLight);

    // Gunsmith Inspection Showcase Scene
    this.gunsmithScene = new THREE.Scene();
    this.gunsmithScene.background = new THREE.Color(0x141920);
    this.gunsmithScene.environment = this.envTex;
    this.gunsmithCamera = new THREE.PerspectiveCamera(34, aspect, 0.05, 30);
    this.gunsmithCamera.position.set(0.08, 0.22, 1.56);
    this.gunsmithCamera.lookAt(0, -0.02, 0);

    const gKey = new THREE.DirectionalLight(0xfff4e6, 2.2);
    gKey.position.set(2.5, 3.2, 2.4);
    this.gunsmithScene.add(gKey);
    const gFill = new THREE.HemisphereLight(0xaecff2, 0x262b30, 0.95);
    this.gunsmithScene.add(gFill);
    const gRim = new THREE.DirectionalLight(0x5da9e9, 1.1);
    gRim.position.set(-2.5, 1.2, -2.5);
    this.gunsmithScene.add(gRim);

    this.gunsmithTurntable = new THREE.Group();
    this.gunsmithScene.add(this.gunsmithTurntable);
    // Subtle brushed metal studio plinth below weapon
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.62, 0.04, 48),
      new THREE.MeshStandardMaterial({ color: 0x1d232b, roughness: 0.45, metalness: 0.65 })
    );
    plinth.position.set(0, -0.28, 0);
    this.gunsmithScene.add(plinth);
    this.gunsmithWeaponGroup = null;
    this.gunsmithYaw = -1.12;
    this.gunsmithPitch = 0.08;
    this.gunsmithDragging = false;
    this.lastDragX = 0;
    this.lastDragY = 0;

    pmrem.dispose();

    // Core Subsystems
    this.audio = new AudioEngine();
    this.audio.setVolumes(this.settings.masterVolume, this.settings.sfxVolume);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy() || 4;
    this.arenaMap = new ArenaMap(this.scene, maxAniso, this.isSoftwareGl);
    this.controller = new PlayerController(this.camera, this.arenaMap, this.audio, () => this.settings);
    this.viewmodel = new ViewmodelRig(this.camera, this.scene);
    this.combat = new CombatSystem(this.scene, this.camera, this.arenaMap, this.audio, this.viewmodel, {
      onHitmarker: (kind, dmg) => {
        this.hitmarker = { kind, dmg, timer: kind === 'kill' ? 0.28 : 0.16 };
        if (kind === 'kill') this.hitstopTimer = 0.032;
        this._emitHud(true);
      },
      onPlayerDamaged: (angle, hp) => {
        this.damageIndicators.push({ angle, timer: 0.85, id: Math.random() });
        this.trauma = Math.min(1, this.trauma + 0.42);
        if (hp <= 0) this.trauma = 0.85;
        this._emitHud(true);
      },
      onMatchEnd: (result) => {
        this.matchResult = result;
        this.setMode('gameover');
      },
      onExplosion: (shake) => {
        this.trauma = Math.min(1, this.trauma + shake * 0.72);
      },
      onMpChange: (joinedMapId) => {
        if (joinedMapId && joinedMapId !== this.mapId && this.mode === 'title') {
          this.selectMap(joinedMapId);
        }
        this._emitHud(true);
      },
      onMpRestart: () => {
        this.matchResult = null;
        this.grenadeCount = this.gameMode === 'chamber' ? 1 : 2;
        this.grenadeRecharge = 0;
        this.inspectTimer = 0;
        this.recoilShotIdx = 0;
        this.lastMpMove = null;
        this._resetInventory();
        const team = this.combat.playerStats.team || 'friendly';
        const spList = this.arenaMap.spawnPoints[team] || this.arenaMap.spawnPoints.friendly;
        this.controller.reset(spList[0] || { x: 0, y: 0, z: 3.8, yaw: 0 });
        this._equipWeapon(this.gameMode === 'chamber' ? 'glock17' : this.selectedWeaponId, false);
        if (this.mode === 'gameover') {
          this.setMode('playing', false);
        } else {
          this._emitHud(true);
        }
      },
      onPlayerKill: () => {
        if (this.gameMode === 'chamber') {
          const inv = this.weaponInventory.glock17;
          if (inv) inv.ammo = Math.min(2, inv.ammo + 1);
          this.grenadeCount = Math.min(1, this.grenadeCount + 1);
          this._emitHud(true);
        } else if (this.gameMode === 'roulette') {
          this.rouletteKillsSinceSwap += 1;
          const threshold = getModeConfig('roulette', this.mapId).killsPerSwap || 2;
          if (this.rouletteKillsSinceSwap >= threshold) {
            this._triggerRouletteSwap('KILL SWAP');
          }
        }
      },
    });

    // Runtime weapon state
    this.weaponInventory = {};
    this._resetInventory();
    this.activeWeaponStats = computeWeaponStats(
      this.selectedWeaponId,
      this.loadout[this.selectedWeaponId],
      this.settings.fov
    );
    this.mouseDown = false;
    this.semiFired = false;
    this.fireCooldown = 0;
    this.burstQueue = 0;
    this.burstDelay = 0;
    this.reloading = false;
    this.reloadElapsed = 0;
    this.dynamicSpread = 0;
    this.recoilShotIdx = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.grenadeCount = 2;
    this.grenadeRecharge = 0;
    this.inspectTimer = 0;
    this.mpSyncTimer = 0;
    this.mpHeartbeatTimer = 0;
    this.lastMpMove = null;
    this.difficultyId = 'veteran';
    this.gameMode = 'domination';
    this.rouletteTimer = 30;
    this.rouletteKillsSinceSwap = 0;
    this.rouletteAttOverride = null;

    // Visual feedback timers
    this.hitmarker = null;
    this.damageIndicators = [];
    this.showScoreboard = false;
    this.elapsed = 0;
    this.hudTimer = 0;

    // Load initial map & weapon
    this.arenaMap.load(this.mapId);
    this.combat.resetMatch(this.mapId);
    this._equipWeapon(this.selectedWeaponId, false);
    this._rebuildGunsmithPreview();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind DOM events
    this._bindEvents();
    this._syncBodyState();
    this._emitHud(true);

    // Start loop (paused via afterDraw on software WebGL so Chromium stays snappy)
    this.disposed = false;
    this.frameId = 0;
    this.lastTime = performance.now();
    this._tick = this._tick.bind(this);
    this.frameId = requestAnimationFrame(this._tick);
  }

  _resetInventory() {
    for (const w of WEAPON_LIST) {
      const stats = computeWeaponStats(w.id, this.loadout[w.id], this.settings.fov);
      this.weaponInventory[w.id] = {
        ammo: stats.magSize,
        reserve: stats.reserveAmmo,
        fireMode: stats.defaultFireMode,
      };
    }
  }

  _equipWeapon(weaponId, playSound = true) {
    this.selectedWeaponId = weaponId;
    this.reloading = false;
    this.reloadElapsed = 0;
    this.burstQueue = 0;
    this.recoilShotIdx = 0;
    this.dynamicSpread = 0;

    const atts =
      this.gameMode === 'roulette' && this.rouletteAttOverride?.weaponId === weaponId
        ? this.rouletteAttOverride.attachments
        : this.loadout[weaponId] || {};
    this.activeWeaponStats = computeWeaponStats(weaponId, atts, this.settings.fov);
    this.controller.moveSpeedMult = this.activeWeaponStats.moveSpeedMult;

    // Clamp mag ammo if user swapped extended mag off (or 1 round in Chamber mode)
    const inv = this.weaponInventory[weaponId];
    if (inv) {
      if (this.gameMode === 'chamber' && weaponId === 'glock17') {
        inv.ammo = Math.min(1, Math.max(inv.ammo, 1));
        inv.reserve = 0;
      } else if (inv.ammo > this.activeWeaponStats.magSize) {
        inv.ammo = this.activeWeaponStats.magSize;
      }
    }

    this.viewmodel.equip(this.activeWeaponStats, atts);
    if (playSound) this.audio.playReloadEnd();
    this._rebuildGunsmithPreview();
    this._emitHud(true);
  }

  _triggerRouletteSwap(reasonLabel = 'ROULETTE SWAP') {
    const rolled = rollRouletteLoadout(this.selectedWeaponId);
    this.rouletteAttOverride = rolled;
    this.rouletteKillsSinceSwap = 0;
    this.rouletteTimer = getModeConfig('roulette', this.mapId).secondsPerSwap || 30;
    const stats = computeWeaponStats(rolled.weaponId, rolled.attachments, this.settings.fov);
    this.weaponInventory[rolled.weaponId] = {
      ammo: stats.magSize,
      reserve: stats.reserveAmmo,
      fireMode: stats.defaultFireMode,
    };
    this._equipWeapon(rolled.weaponId, true);
    this.combat.killstreakBanner = {
      label: `${reasonLabel} · ${stats.name.toUpperCase()}`,
      count: 0,
      ttl: 2.0,
    };
    this._emitHud(true);
  }

  _rebuildGunsmithPreview() {
    if (this.gunsmithWeaponGroup) {
      this.gunsmithTurntable.remove(this.gunsmithWeaponGroup);
      this.gunsmithWeaponGroup.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
    }
    const atts = this.loadout[this.selectedWeaponId] || {};
    const stats = computeWeaponStats(this.selectedWeaponId, atts, this.settings.fov);
    const built = buildWeaponMesh(stats, atts, false);
    // Center & auto-fit weapon inside turntable so rifles, SMG, sniper, and pistol all frame cleanly
    const box = new THREE.Box3().setFromObject(built.group);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    built.group.position.sub(center);
    const fitGroup = new THREE.Group();
    fitGroup.add(built.group);
    const maxDim = Math.max(size.x, size.y, size.z, 0.35);
    const scale = 0.88 / maxDim;
    fitGroup.scale.setScalar(scale);
    this.gunsmithWeaponGroup = fitGroup;
    this.gunsmithTurntable.add(fitGroup);
  }

  updateSettings(nextSettings) {
    this.settings = nextSettings;
    this.audio.setVolumes(nextSettings.masterVolume, nextSettings.sfxVolume);
    this.activeWeaponStats = computeWeaponStats(
      this.selectedWeaponId,
      this.loadout[this.selectedWeaponId],
      nextSettings.fov
    );
    this._emitHud(true);
  }

  updateLoadout(nextLoadout) {
    this.loadout = nextLoadout;
    this._equipWeapon(this.selectedWeaponId, false);
    // Refill mag if in menu or gunsmith so updated Extended Mag capacity applies immediately
    if (this.mode !== 'playing') {
      const inv = this.weaponInventory[this.selectedWeaponId];
      if (inv) inv.ammo = this.activeWeaponStats.magSize;
    }
    this._emitHud(true);
  }

  selectMap(mapId) {
    if (this.mapId === mapId) return;
    this.mapId = mapId;
    this.gameMode = getDefaultModeForMap(mapId);
    this.rouletteAttOverride = null;
    this.arenaMap.load(mapId);
    this.combat.resetMatch(mapId, this.gameMode);
    this._resetInventory();
    this._equipWeapon(this.selectedWeaponId, false);
    this._emitHud(true);
  }

  selectGameMode(modeId) {
    const cfg = getModeConfig(modeId, this.mapId);
    this.gameMode = cfg.id;
    this.rouletteAttOverride = null;
    this.combat.resetMatch(this.mapId, this.gameMode);
    this._emitHud(true);
  }

  selectWeapon(weaponId) {
    if (this.gameMode === 'chamber' && weaponId !== 'glock17') return;
    if (this.selectedWeaponId === weaponId) return;
    this._equipWeapon(weaponId, this.mode === 'playing');
  }

  setMode(nextMode, unlockAudio = true) {
    this.mode = nextMode;
    this._syncBodyState();

    if (nextMode === 'playing') {
      if (unlockAudio) this.audio.unlock();
      this.controller.enabled = true;
      this.controller.clearInputs();
      this.mouseDown = false;
      this.showScoreboard = false;
      if (document.activeElement && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    } else {
      this.controller.enabled = false;
      this.controller.clearInputs();
      this.mouseDown = false;
      this.showScoreboard = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this._emitHud(true);
  }

  deploy(mapId, requestLock = true) {
    if (mapId && mapId !== this.mapId) {
      this.mapId = mapId;
      this.arenaMap.load(mapId);
    }
    this.gameMode = getModeConfig(this.gameMode, this.mapId).id;
    const wasMpMatchEnded = this.combat.mpStatus.connected && this.combat.matchEnded;
    this.matchResult = null;
    this.grenadeCount = this.gameMode === 'chamber' ? 1 : 2;
    this.grenadeRecharge = 0;
    this.inspectTimer = 0;
    this.recoilShotIdx = 0;
    this.lastMpMove = null;
    this.rouletteTimer = getModeConfig('roulette', this.mapId).secondsPerSwap || 30;
    this.rouletteKillsSinceSwap = 0;
    this.rouletteAttOverride = null;
    this._resetInventory();
    if (this.gameMode === 'chamber') {
      this.weaponInventory.glock17 = { ammo: 1, reserve: 0, fireMode: 'SEMI' };
    }
    this.combat.resetMatch(this.mapId, this.gameMode);
    if (wasMpMatchEnded) {
      this.combat.multiplayer.send('match:restart', {});
    }
    const team = this.combat.playerStats.team || 'friendly';
    const spList = this.arenaMap.spawnPoints[team] || this.arenaMap.spawnPoints.friendly;
    const sp = spList[0] || { x: 0, y: 0, z: 3.8, yaw: 0 };
    this.controller.reset(sp);
    if (this.gameMode === 'roulette') {
      this._triggerRouletteSwap('START');
    } else if (this.gameMode === 'chamber') {
      this._equipWeapon('glock17', false);
    } else {
      this._equipWeapon(this.selectedWeaponId, false);
    }
    this.setMode('playing', requestLock);
    // Request Pointer Lock cleanly on user Deploy gesture only
    if (requestLock) {
      this.requestPointerLock();
    }
  }

  setDifficulty(diffId) {
    this.difficultyId = diffId;
    this.combat.setDifficulty(diffId);
    this._emitHud(true);
  }

  joinMultiplayerRoom(roomCode, callsign, mapId = this.mapId) {
    const cleanName = String(callsign || 'Operator').trim().slice(0, 16) || 'Operator';
    this.combat.playerStats.name = cleanName;
    this.combat.multiplayer.connect(roomCode, cleanName, mapId);
    this._emitHud(true);
  }

  leaveMultiplayerRoom() {
    this.combat.multiplayer.disconnect();
    this.combat.mpStatus = { connected: false, roomCode: null, error: null, team: 'friendly' };
    this._emitHud(true);
  }

  sendChat(text) {
    const trimmed = String(text || '').trim().slice(0, 120);
    if (!trimmed || !this.combat.mpStatus.connected) return;
    this.combat.multiplayer.send('chat', { text: trimmed });
  }

  resumeGame(requestLock = true) {
    if (this.mode === 'paused') {
      this.setMode('playing');
    }
    if (requestLock) {
      this.requestPointerLock();
    }
  }

  requestPointerLock() {
    try {
      this.audio.unlock();
      const el = this.renderer?.domElement;
      if (!el || typeof el.requestPointerLock !== 'function') return;
      if (document.pointerLockElement === el) return;
      if (typeof navigator !== 'undefined' && navigator.userActivation && !navigator.userActivation.isActive) {
        return;
      }
      const res = el.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {
          this.controller.pointerLocked = false;
          this._emitHud(true);
        });
      }
    } catch {
      this.controller.pointerLocked = false;
    }
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this._emitHud(true);
  }

  resetRangeTelemetry() {
    this.combat.resetRangeTelemetry();
    this._emitHud(true);
  }

  _syncBodyState() {
    const mapped = this.mode === 'gunsmith' ? 'title' : this.mode;
    document.body.dataset.state = mapped;
  }

  _bindEvents() {
    this._onResize = () => {
      const w = this.mountEl.clientWidth || window.innerWidth;
      const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.gunsmithCamera.aspect = w / h;
      this.gunsmithCamera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);

    this._onPointerLockChange = () => {
      const locked = document.pointerLockElement === this.renderer.domElement;
      this.controller.pointerLocked = locked;
      this._emitHud(true);
    };
    this._onPointerLockError = () => {
      this.controller.pointerLocked = false;
      this._emitHud(true);
    };
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    document.addEventListener('pointerlockerror', this._onPointerLockError);

    this._onKeyDown = (e) => {
      const target = e.target;
      const tag = target?.tagName || document.activeElement?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable;
      if (isTyping) {
        if (e.code === 'Escape' && target instanceof HTMLElement) {
          target.blur();
        }
        return;
      }
      // Prevent page scroll for gameplay keys
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.mode === 'playing') {
        e.preventDefault();
      }
      if (this.mode === 'playing') {
        const kb = this.settings.keybinds;
        if (e.code === kb.scoreboard) {
          this.showScoreboard = true;
          this._emitHud(true);
          return;
        }
        if (e.code === 'KeyP') {
          this.setMode('paused');
          return;
        }
        if (e.code === 'Escape') {
          this.setMode('paused');
          return;
        }
        if (e.code === 'KeyM') {
          this.toggleMute();
          return;
        }
        if (e.code === kb.weapon1) this.selectWeapon('m4a1');
        else if (e.code === kb.weapon2) this.selectWeapon('mp5');
        else if (e.code === kb.weapon3) this.selectWeapon('intervention');
        else if (e.code === kb.weapon4) this.selectWeapon('glock17');
        else if (e.code === kb.reload) this._startReload();
        else if (e.code === kb.fireMode) this._cycleFireMode();
        else if (e.code === (kb.grenade || 'KeyG') && !e.repeat) this._throwGrenade();
        else if (e.code === (kb.inspect || 'KeyF') && !e.repeat) this._triggerInspect();
        this.controller.handleKeyDown(e.code);
      } else if (this.mode === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
        this.resumeGame(false);
      }
    };
    window.addEventListener('keydown', this._onKeyDown);

    this._onKeyUp = (e) => {
      const tag = e.target?.tagName || document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      const kb = this.settings.keybinds;
      if (e.code === kb.scoreboard) {
        this.showScoreboard = false;
        this._emitHud(true);
      }
      this.controller.handleKeyUp(e.code);
    };
    window.addEventListener('keyup', this._onKeyUp);

    this._onMouseMove = (e) => {
      if (this.mode === 'gunsmith' && this.gunsmithDragging) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.gunsmithYaw += dx * 0.01;
        this.gunsmithPitch = THREE.MathUtils.clamp(this.gunsmithPitch + dy * 0.008, -0.5, 0.55);
        return;
      }
      if (this.mode === 'playing' && this.controller.pointerLocked) {
        this.controller.handleMouseMove(e.movementX, e.movementY);
        this.viewmodel.addMouseSway(e.movementX, e.movementY);
      }
    };
    window.addEventListener('mousemove', this._onMouseMove);

    this._onMouseDown = (e) => {
      if (this.mode === 'gunsmith' && e.target === this.renderer.domElement) {
        this.gunsmithDragging = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        return;
      }
      if (this.mode !== 'playing') return;
      if (e.target !== this.renderer.domElement) return;
      this.audio.unlock();
      if (!this.controller.pointerLocked) {
        this.requestPointerLock();
        return;
      }
      if (e.button === 0) {
        this.mouseDown = true;
        this.semiFired = false;
      } else if (e.button === 2) {
        this.controller.isADS = true;
      }
    };
    window.addEventListener('mousedown', this._onMouseDown);

    this._onMouseUp = (e) => {
      this.gunsmithDragging = false;
      if (e.button === 0) {
        this.mouseDown = false;
        this.semiFired = false;
      } else if (e.button === 2) {
        this.controller.isADS = false;
      }
    };
    window.addEventListener('mouseup', this._onMouseUp);

    this._onWheel = (e) => {
      if (this.mode !== 'playing') return;
      const idx = WEAPON_LIST.findIndex((w) => w.id === this.selectedWeaponId);
      const nextIdx = (idx + (e.deltaY > 0 ? 1 : -1) + WEAPON_LIST.length) % WEAPON_LIST.length;
      this.selectWeapon(WEAPON_LIST[nextIdx].id);
    };
    window.addEventListener('wheel', this._onWheel, { passive: true });

    this._onContextMenu = (e) => {
      if (this.mode === 'playing') e.preventDefault();
    };
    window.addEventListener('contextmenu', this._onContextMenu);

    this._onBlur = () => {
      this.controller.clearInputs();
      this.mouseDown = false;
      this.showScoreboard = false;
    };
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('visibilitychange', this._onBlur);
  }

  _startReload() {
    if (this.reloading) return;
    const inv = this.weaponInventory[this.selectedWeaponId];
    if (!inv || inv.ammo >= this.activeWeaponStats.magSize || inv.reserve <= 0) return;
    this.reloading = true;
    this.reloadElapsed = 0;
    this.audio.playReloadStart();
    this._emitHud(true);
  }

  _cycleFireMode() {
    const inv = this.weaponInventory[this.selectedWeaponId];
    const modes = this.activeWeaponStats.fireModes;
    if (!inv || modes.length <= 1) return;
    const idx = modes.indexOf(inv.fireMode);
    inv.fireMode = modes[(idx + 1) % modes.length];
    this.audio.playEmptyClick();
    this._emitHud(true);
  }

  _throwGrenade() {
    if (this.grenadeCount <= 0 || !this.combat.playerStats.alive || this.combat.matchEnded) return;
    this.grenadeCount -= 1;
    if (this.grenadeRecharge <= 0) this.grenadeRecharge = 16;
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.combat.throwGrenade(
      this.camera.position,
      dir,
      this.combat.playerStats.team || 'friendly',
      this.combat.playerStats.name || 'You'
    );
    this._emitHud(true);
  }

  _triggerInspect() {
    if (this.reloading || this.controller.isADS || this.inspectTimer > 0) return;
    this.inspectTimer = 1.85;
  }

  _attemptFireShot() {
    const inv = this.weaponInventory[this.selectedWeaponId];
    const stats = this.activeWeaponStats;
    if (!inv || this.reloading || !this.combat.playerStats.alive) return false;
    if (inv.ammo <= 0) {
      this.audio.playEmptyClick();
      this._startReload();
      return false;
    }

    this.inspectTimer = 0;
    inv.ammo -= 1;
    const baseSpread = THREE.MathUtils.lerp(stats.hipSpread, stats.adsSpread, this.controller.adsProgress);
    const moveSpread = computeMovementSpreadBonus({
      speedRatio: this.controller.getSpeedRatio(),
      adsProgress: this.controller.adsProgress,
      grounded: this.controller.grounded,
      isSliding: this.controller.isSliding,
      isTacSprinting: this.controller.isTacSprinting,
      isSprinting: this.controller.isSprinting,
      isCrouching: this.controller.isCrouching,
      leanAmount: this.controller.leanAmount,
    });
    const modeSpreadMult = this.gameMode === 'ricochet' && this.controller.adsProgress < 0.35 ? 0.55 : 1.0;
    const totalSpread = Math.min(stats.maxSpread, (baseSpread + moveSpread + this.dynamicSpread) * modeSpreadMult);

    this.combat.firePlayerShot(stats, Number.isFinite(totalSpread) ? totalSpread : stats.hipSpread, {
      isSliding: this.controller.isSliding,
      leanAmount: this.controller.leanAmount,
      adsProgress: this.controller.adsProgress,
    });

    // Float-safe integer recoil curve lookup (FIXES NaN blue-screen bug whilst shooting!)
    const pMult = getRecoilMultiplier(stats.recoil.curvePitch, this.recoilShotIdx, 1.0);
    const yMult = getRecoilMultiplier(stats.recoil.curveYaw, this.recoilShotIdx, 0.0);
    this.recoilShotIdx = Math.floor(Math.max(0, this.recoilShotIdx)) + 1;

    const pitchKick = stats.recoil.pitch * pMult;
    const yawKick = stats.recoil.yaw * yMult + (Math.random() - 0.5) * stats.recoil.yaw * 0.5;
    this.controller.applyRecoilKick(
      Number.isFinite(pitchKick) ? pitchKick : 0,
      Number.isFinite(yawKick) ? yawKick : 0
    );
    this.dynamicSpread = Math.min(stats.maxSpread, this.dynamicSpread + stats.spreadPerShot);
    this.trauma = Math.min(0.65, (Number.isFinite(this.trauma) ? this.trauma : 0) + stats.recoil.cameraPunch * 3.5);
    this.fireCooldown = 60 / Math.max(30, stats.rpm);
    this._emitHud(true);
    return true;
  }

  _afterDraw(cb) {
    const gl = this.renderer.getContext();
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  _tick() {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    if (this.mode === 'gunsmith') {
      // Smooth turntable rotation when not dragging
      if (!this.gunsmithDragging) {
        this.gunsmithYaw += dt * 0.32;
      }
      this.gunsmithTurntable.rotation.y = THREE.MathUtils.damp(this.gunsmithTurntable.rotation.y, this.gunsmithYaw, 10, dt);
      this.gunsmithTurntable.rotation.x = THREE.MathUtils.damp(this.gunsmithTurntable.rotation.x, this.gunsmithPitch, 10, dt);
      this.renderer.render(this.gunsmithScene, this.gunsmithCamera);
    } else if (this.mode === 'title') {
      // Live World Camera Tour / Hero Panorama
      const r = this.mapId === 'firing_range' ? 12 : 24;
      const cx = Math.sin(this.elapsed * 0.14) * r;
      const cz = this.mapId === 'firing_range' ? 5 + Math.cos(this.elapsed * 0.14) * 5 : Math.cos(this.elapsed * 0.14) * (r * 0.72);
      const cy = this.mapId === 'firing_range' ? 4.2 : 9.5;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, this.mapId === 'firing_range' ? 1.8 : 1.5, this.mapId === 'firing_range' ? -24 : 0);
      this.viewmodel.root.visible = false;
      this.arenaMap.update(dt, this.elapsed);
      this.renderer.render(this.scene, this.camera);
    } else if (this.mode === 'playing') {
      // Brief sim hitstop on heavy kills while visual camera/flash still renders
      let simDt = dt;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
        simDt = 0;
      }

      // Reload progress
      if (this.reloading) {
        this.reloadElapsed += dt;
        if (this.reloadElapsed >= this.activeWeaponStats.reloadTime) {
          const inv = this.weaponInventory[this.selectedWeaponId];
          const needed = this.activeWeaponStats.magSize - inv.ammo;
          const transfer = Math.min(needed, inv.reserve);
          inv.ammo += transfer;
          inv.reserve -= transfer;
          this.reloading = false;
          this.reloadElapsed = 0;
          this.audio.playReloadEnd();
          this._emitHud(true);
        }
      }

      // Weapon fire cadence (AUTO / BURST / SEMI)
      if (this.fireCooldown > 0) this.fireCooldown -= dt;
      const inv = this.weaponInventory[this.selectedWeaponId];
      if (this.burstQueue > 0) {
        this.burstDelay -= dt;
        if (this.burstDelay <= 0) {
          this._attemptFireShot();
          this.burstQueue--;
          this.burstDelay = 60 / this.activeWeaponStats.rpm;
        }
      } else if (this.mouseDown && !this.reloading && this.fireCooldown <= 0 && this.controller.pointerLocked) {
        if (inv.fireMode === 'AUTO') {
          this._attemptFireShot();
        } else if (inv.fireMode === 'BURST' && !this.semiFired) {
          this.semiFired = true;
          this._attemptFireShot();
          this.burstQueue = this.activeWeaponStats.burstCount - 1;
          this.burstDelay = 60 / this.activeWeaponStats.rpm;
        } else if (inv.fireMode === 'SEMI' && !this.semiFired) {
          this.semiFired = true;
          this._attemptFireShot();
        }
      }
      if (!this.mouseDown && this.burstQueue <= 0) {
        this.recoilShotIdx = Math.max(0, Math.floor(this.recoilShotIdx - (dt > 0.01 ? 1 : 0)));
      }

      // Grenade recharge & inspect timer
      const maxGrenades = this.gameMode === 'chamber' ? 1 : 2;
      if (this.grenadeCount < maxGrenades) {
        this.grenadeRecharge -= dt;
        if (this.grenadeRecharge <= 0) {
          this.grenadeCount += 1;
          this.grenadeRecharge = this.grenadeCount < maxGrenades ? 16 : 0;
        }
      }
      if (this.gameMode === 'roulette' && !this.combat.matchEnded) {
        this.rouletteTimer -= dt;
        if (this.rouletteTimer <= 0) {
          this._triggerRouletteSwap('TIMED SWAP');
        }
      }
      if (this.inspectTimer > 0) {
        this.inspectTimer = Math.max(0, this.inspectTimer - dt);
      }

      // Slide momentum boost in Ricochet mode
      this.controller.moveSpeedMult =
        this.activeWeaponStats.moveSpeedMult *
        (this.gameMode === 'ricochet' && this.controller.isSliding ? 1.22 : 1.0);

      this.dynamicSpread = Math.max(0, this.dynamicSpread - this.activeWeaponStats.spreadDecay * dt);

      // Update player controller & spring-driven weapon rig
      this.controller.update(
        simDt,
        this.activeWeaponStats.adsZoomFOV,
        this.activeWeaponStats.adsTime,
        this.mouseDown || this.burstQueue > 0,
        (impact) => this.viewmodel.triggerLandingDip(impact)
      );

      // Camera shake from trauma
      this.trauma = Math.max(0, this.trauma - dt * 2.2);
      const shakeAmt = this.trauma * this.trauma * 0.032;
      this.controller.updateCameraTransform(
        dt,
        (Math.random() * 2 - 1) * shakeAmt,
        (Math.random() * 2 - 1) * shakeAmt
      );

      const showAcogOverlay =
        this.activeWeaponStats.opticId === 'acog_4x' && this.controller.adsProgress > 0.72;
      const reloadProgress = this.reloading
        ? THREE.MathUtils.clamp(this.reloadElapsed / this.activeWeaponStats.reloadTime, 0, 1)
        : 0;
      const inspectProgress = this.inspectTimer > 0 ? 1 - this.inspectTimer / 1.85 : 0;
      this.viewmodel.update(dt, this.controller, this.settings, reloadProgress, showAcogOverlay, inspectProgress);

      // Update map targets & combat AI
      this.arenaMap.update(simDt, this.elapsed);
      this.combat.update(simDt, this.controller);

      // Throttled multiplayer state broadcast (~20Hz, skips redundant stationary packets)
      if (this.combat.mpStatus.connected) {
        this.mpSyncTimer += dt;
        this.mpHeartbeatTimer += dt;
        if (this.mpSyncTimer >= 0.05) {
          this.mpSyncTimer = 0;
          const stance = this.controller.isSliding ? 'SLIDE' : this.controller.isCrouching ? 'CROUCH' : 'STAND';
          const payload = {
            x: Number(this.controller.position.x.toFixed(3)),
            y: Number(this.controller.position.y.toFixed(3)),
            z: Number(this.controller.position.z.toFixed(3)),
            yaw: Number(this.controller.yaw.toFixed(3)),
            pitch: Number(this.controller.pitch.toFixed(3)),
            weaponId: this.selectedWeaponId,
            stance,
            alive: this.combat.playerStats.alive,
            hp: Math.round(this.combat.playerStats.hp),
          };
          const prev = this.lastMpMove;
          const changed =
            !prev ||
            Math.abs(payload.x - prev.x) > 0.008 ||
            Math.abs(payload.y - prev.y) > 0.008 ||
            Math.abs(payload.z - prev.z) > 0.008 ||
            Math.abs(payload.yaw - prev.yaw) > 0.01 ||
            Math.abs(payload.pitch - prev.pitch) > 0.01 ||
            payload.weaponId !== prev.weaponId ||
            payload.stance !== prev.stance ||
            payload.alive !== prev.alive ||
            payload.hp !== prev.hp;
          if (changed || this.mpHeartbeatTimer >= 0.6) {
            this.mpHeartbeatTimer = 0;
            this.lastMpMove = payload;
            this.combat.multiplayer.send('move', payload);
          }
        }
      }

      // Decay hitmarker & damage indicators
      if (this.hitmarker) {
        this.hitmarker.timer -= dt;
        if (this.hitmarker.timer <= 0) this.hitmarker = null;
      }
      for (let i = this.damageIndicators.length - 1; i >= 0; i--) {
        this.damageIndicators[i].timer -= dt;
        if (this.damageIndicators[i].timer <= 0) this.damageIndicators.splice(i, 1);
      }

      this.renderer.render(this.scene, this.camera);

      // Throttle React HUD updates (~12Hz)
      this.hudTimer += dt;
      if (this.hudTimer >= 0.08) {
        this.hudTimer = 0;
        this._emitHud(false);
      }
    } else {
      // Paused or Game Over: keep rendering static frozen frame cheaply
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this._afterDraw(this._tick);
    } else {
      this.frameId = requestAnimationFrame(this._tick);
    }
  }

  _emitHud(_immediate) {
    const inv = this.weaponInventory[this.selectedWeaponId] || { ammo: 0, reserve: 0, fireMode: 'AUTO' };
    const moveSpread = computeMovementSpreadBonus({
      speedRatio: this.controller.getSpeedRatio(),
      adsProgress: this.controller.adsProgress,
      grounded: this.controller.grounded,
      isSliding: this.controller.isSliding,
      isTacSprinting: this.controller.isTacSprinting,
      isSprinting: this.controller.isSprinting,
      isCrouching: this.controller.isCrouching,
      leanAmount: this.controller.leanAmount,
    });
    const crosshairGapPx = Math.round(
      this.settings.crosshair.gap +
        this.dynamicSpread * 380 * (1 - this.controller.adsProgress * 0.85) +
        moveSpread * 460
    );
    const showAcogOverlay =
      this.mode === 'playing' &&
      this.activeWeaponStats.opticId === 'acog_4x' &&
      this.controller.adsProgress > 0.72;

    this.onHudUpdate({
      mode: this.mode,
      mapId: this.mapId,
      gameMode: this.gameMode,
      modeConfig: getModeConfig(this.gameMode, this.mapId),
      hotZoneTimer: Math.ceil(this.combat.hotZoneTimer || 0),
      rouletteTimer: Math.ceil(this.rouletteTimer || 0),
      gauntlet: { ...this.combat.gauntletState },
      matchResult: this.matchResult,
      pointerLocked: this.controller.pointerLocked,
      muted: this.audio.muted,
      weaponId: this.selectedWeaponId,
      weaponName: this.activeWeaponStats.name,
      weaponRole: this.activeWeaponStats.role,
      ammo: inv.ammo,
      magSize: this.activeWeaponStats.magSize,
      reserve: inv.reserve,
      fireMode: inv.fireMode,
      reloading: this.reloading,
      reloadProgress: this.reloading ? this.reloadElapsed / Math.max(0.1, this.activeWeaponStats.reloadTime) : 0,
      adsProgress: this.controller.adsProgress,
      showAcogOverlay,
      crosshairGapPx,
      stance: this.controller.isSliding
        ? 'SLIDE'
        : this.controller.isTacSprinting
          ? 'TAC SPRINT'
          : this.controller.isSprinting
            ? 'SPRINT'
            : this.controller.isCrouching
              ? 'CROUCH'
              : 'STAND',
      leanAmount: this.controller.leanAmount,
      hp: Math.round(this.combat.playerStats.hp),
      maxHp: this.combat.playerStats.maxHp,
      alive: this.combat.playerStats.alive,
      respawnTimer: Math.ceil(this.combat.playerStats.respawnTimer),
      scores: { ...this.combat.scores },
      ticketLimit: this.combat.ticketLimit,
      zones: this.combat.zones.map((z) => ({ ...z })),
      killfeed: [...this.combat.killfeed],
      scoreboard: this.showScoreboard || this.mode === 'gameover' ? this.combat.getScoreboard() : null,
      hitmarker: this.hitmarker ? { ...this.hitmarker } : null,
      damageIndicators: [...this.damageIndicators],
      playerStats: { ...this.combat.playerStats },
      difficulty: this.difficultyId,
      grenades: this.grenadeCount,
      grenadeRecharge: Math.ceil(this.grenadeRecharge),
      radarData: this.mode === 'playing' ? this.combat.getRadarData(this.controller) : null,
      damageNumbers: this.mode === 'playing' ? this.combat.getProjectedDamageNumbers() : [],
      killstreakBanner: this.combat.killstreakBanner ? { ...this.combat.killstreakBanner } : null,
      mpStatus: {
        ...this.combat.mpStatus,
        playerCount: this.combat.remotePlayers.size + (this.combat.mpStatus.connected ? 1 : 0),
        chat: [...this.combat.mpChat],
      },
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    document.removeEventListener('pointerlockerror', this._onPointerLockError);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('wheel', this._onWheel);
    window.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('blur', this._onBlur);
    document.removeEventListener('visibilitychange', this._onBlur);

    this.combat.dispose();
    this.viewmodel.dispose();
    this.arenaMap.dispose();
    this.audio.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
