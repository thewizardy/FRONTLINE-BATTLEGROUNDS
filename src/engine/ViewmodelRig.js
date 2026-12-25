import * as THREE from 'three';
import { createCriticalSpring } from './Spring.js';
import { WEAPON_FINISHES } from '../config/weapons.js';

/**
 * Procedural 3D tactical weapon & gloved arms rig attached to the camera.
 * Supports live attachment swapping (Red Dot, 4x ACOG, Suppressor, Compensator,
 * Extended Mag, Tactical Laser), smooth spring sway/recoil, ADS alignment to
 * screen center, tactical sprint canted pose, muzzle flash, and brass shell ejection.
 */

function createReticleTexture(type) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const mid = size / 2;

  if (type === 'red_dot') {
    ctx.shadowColor = '#ff3b30';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ff4d42';
    ctx.beginPath();
    ctx.arc(mid, mid, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,80,68,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(mid, mid, 44, 0, Math.PI * 2);
    ctx.stroke();
  } else if (type === 'acog_4x') {
    ctx.strokeStyle = 'rgba(18,22,26,0.92)';
    ctx.lineWidth = 5;
    // Crosshair stadia lines
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(mid - 26, mid);
    ctx.moveTo(mid + 26, mid);
    ctx.lineTo(size, mid);
    ctx.moveTo(mid, mid + 28);
    ctx.lineTo(mid, size);
    ctx.stroke();

    // Glowing red chevron
    ctx.strokeStyle = '#ff473a';
    ctx.lineWidth = 6;
    ctx.shadowColor = '#ff473a';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(mid - 20, mid + 18);
    ctx.lineTo(mid, mid);
    ctx.lineTo(mid + 20, mid + 18);
    ctx.stroke();
    // Range ticks
    ctx.strokeStyle = 'rgba(20,24,28,0.9)';
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    for (let i = 1; i <= 3; i++) {
      const y = mid + 26 + i * 24;
      const hw = 18 - i * 3;
      ctx.beginPath();
      ctx.moveTo(mid - hw, y);
      ctx.lineTo(mid + hw, y);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a composite procedural 3D weapon group with swappable attachment meshes.
 * Returned object exposes `group`, `muzzleTip`, `ejectionPort`, `opticAlignY`,
 * `hipPos`, `adsPos`, and `laserLine`.
 */
export function buildWeaponMesh(weaponConfig, attachments = {}, includeArms = true) {
  const group = new THREE.Group();
  const id = weaponConfig.id;
  const finishPal = attachments.finish && WEAPON_FINISHES[attachments.finish] ? WEAPON_FINISHES[attachments.finish] : null;
  const pal = finishPal || weaponConfig.palette || { body: 0x262b31, accent: 0x4c4840, metal: 0x181b20 };

  const bodyMat = new THREE.MeshStandardMaterial({ color: pal.body, roughness: finishPal?.id === 'arctic' ? 0.42 : 0.52, metalness: 0.38 });
  const metalMat = new THREE.MeshStandardMaterial({ color: pal.metal, roughness: 0.26, metalness: 0.86 });
  const accentMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.68, metalness: 0.18 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.88, metalness: 0.05 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3b443e, roughness: 0.92, metalness: 0.02 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x8cc2e8,
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    metalness: 0.1,
    depthWrite: false,
  });

  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
  };

  let barrelEndZ = -0.5;
  let railY = 0.045;
  let railZ = -0.05;
  let magPos = { x: 0, y: -0.095, z: -0.14 };
  let laserPos = { x: 0.036, y: 0.005, z: -0.26 };
  let ejectionPos = { x: 0.035, y: 0.025, z: -0.04 };
  let hipPos = { x: 0.19, y: -0.17, z: -0.34 };
  let opticCenterY = 0.045;

  if (id === 'm4a1') {
    // Upper + Lower receiver
    add(new THREE.BoxGeometry(0.054, 0.072, 0.3), bodyMat, 0, 0, -0.06);
    add(new THREE.BoxGeometry(0.034, 0.014, 0.44), metalMat, 0, 0.041, -0.12); // Picatinny top rail
    // Handguard
    add(new THREE.BoxGeometry(0.056, 0.056, 0.26), accentMat, 0, 0.004, -0.31);
    // Barrel
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 10), metalMat, 0, 0.008, -0.49, Math.PI / 2);
    // Stock & buffer tube
    add(new THREE.CylinderGeometry(0.016, 0.016, 0.18, 8), metalMat, 0, 0.008, 0.17, Math.PI / 2);
    add(new THREE.BoxGeometry(0.042, 0.09, 0.12), accentMat, 0, -0.012, 0.25);
    // Pistol grip
    add(new THREE.BoxGeometry(0.036, 0.11, 0.052), accentMat, 0, -0.078, 0.045, 0.32);
    // Charging handle / forward assist / ejection cover & MLOK vents
    add(new THREE.BoxGeometry(0.02, 0.015, 0.04), metalMat, 0.032, 0.018, -0.01);
    add(new THREE.BoxGeometry(0.008, 0.014, 0.08), metalMat, -0.031, 0.004, -0.27);
    add(new THREE.BoxGeometry(0.008, 0.014, 0.08), metalMat, 0.031, 0.004, -0.27);
    add(new THREE.BoxGeometry(0.012, 0.022, 0.065), metalMat, 0.029, 0.002, -0.065);
    barrelEndZ = -0.61;
    railY = 0.048;
    railZ = -0.06;
    magPos = { x: 0, y: -0.09, z: -0.14 };
    laserPos = { x: 0.038, y: 0.012, z: -0.35 };
    hipPos = { x: 0.19, y: -0.17, z: -0.34 };
    opticCenterY = 0.072;
  } else if (id === 'mp5') {
    add(new THREE.BoxGeometry(0.052, 0.068, 0.27), bodyMat, 0, 0, -0.05);
    add(new THREE.BoxGeometry(0.032, 0.012, 0.22), metalMat, 0, 0.039, -0.05);
    // Ribbed compact handguard
    add(new THREE.CylinderGeometry(0.028, 0.03, 0.18, 10), accentMat, 0, -0.005, -0.25, Math.PI / 2);
    // Barrel
    add(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 10), metalMat, 0, 0.008, -0.36, Math.PI / 2);
    // Collapsible wire stock
    add(new THREE.BoxGeometry(0.01, 0.014, 0.18), metalMat, -0.026, 0.01, 0.16);
    add(new THREE.BoxGeometry(0.01, 0.014, 0.18), metalMat, 0.026, 0.01, 0.16);
    add(new THREE.BoxGeometry(0.06, 0.08, 0.022), accentMat, 0, -0.008, 0.24);
    // Pistol grip
    add(new THREE.BoxGeometry(0.034, 0.1, 0.048), accentMat, 0, -0.072, 0.04, 0.26);
    barrelEndZ = -0.43;
    railY = 0.045;
    railZ = -0.05;
    magPos = { x: 0, y: -0.095, z: -0.145 };
    laserPos = { x: 0.034, y: 0.004, z: -0.24 };
    hipPos = { x: 0.18, y: -0.16, z: -0.31 };
    opticCenterY = 0.068;
  } else if (id === 'intervention') {
    // Heavy long-action tactical sniper chassis
    add(new THREE.BoxGeometry(0.062, 0.082, 0.36), bodyMat, 0, 0, -0.05);
    add(new THREE.BoxGeometry(0.038, 0.014, 0.36), metalMat, 0, 0.048, -0.08);
    // Heavy fluted barrel
    add(new THREE.CylinderGeometry(0.017, 0.019, 0.56, 12), metalMat, 0, 0.012, -0.48, Math.PI / 2);
    // Muzzle brake
    add(new THREE.BoxGeometry(0.042, 0.036, 0.065), metalMat, 0, 0.012, -0.77);
    // Skeletal chassis stock & cheek riser
    add(new THREE.BoxGeometry(0.048, 0.065, 0.26), accentMat, 0, -0.006, 0.23);
    add(new THREE.BoxGeometry(0.036, 0.025, 0.14), bodyMat, 0, 0.034, 0.21);
    // Bolt handle
    add(new THREE.CylinderGeometry(0.007, 0.007, 0.065, 8), metalMat, 0.048, 0.008, 0.06, 0, 0, Math.PI / 2.2);
    add(new THREE.SphereGeometry(0.014, 8, 8), metalMat, 0.078, -0.006, 0.06);
    // Pistol grip
    add(new THREE.BoxGeometry(0.038, 0.11, 0.054), accentMat, 0, -0.08, 0.07, 0.34);
    // Folded bipod legs under chassis
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), metalMat, -0.032, -0.036, -0.35, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), metalMat, 0.032, -0.036, -0.35, Math.PI / 2);
    barrelEndZ = -0.8;
    railY = 0.055;
    railZ = -0.08;
    magPos = { x: 0, y: -0.078, z: -0.14 };
    laserPos = { x: 0.042, y: 0.004, z: -0.36 };
    hipPos = { x: 0.2, y: -0.17, z: -0.36 };
    opticCenterY = 0.085;
  } else {
    // Glock-17 tactical sidearm
    add(new THREE.BoxGeometry(0.038, 0.042, 0.24), metalMat, 0, 0.022, -0.08); // Slide
    add(new THREE.BoxGeometry(0.036, 0.03, 0.21), bodyMat, 0, -0.01, -0.07); // Frame
    add(new THREE.BoxGeometry(0.035, 0.115, 0.05), bodyMat, 0, -0.068, 0.015, 0.28); // Grip
    // Front iron sight dot & slide serrations
    add(new THREE.BoxGeometry(0.006, 0.009, 0.008), new THREE.MeshBasicMaterial({ color: 0x4ade80 }), 0, 0.048, -0.185);
    for (let s = 0; s < 3; s++) {
      add(new THREE.BoxGeometry(0.042, 0.03, 0.004), bodyMat, 0, 0.022, 0.01 - s * 0.012);
    }
    barrelEndZ = -0.205;
    railY = 0.043;
    railZ = -0.04;
    magPos = { x: 0, y: -0.095, z: 0.022 };
    laserPos = { x: 0, y: -0.03, z: -0.14 };
    ejectionPos = { x: 0.022, y: 0.032, z: -0.05 };
    hipPos = { x: 0.15, y: -0.14, z: -0.28 };
    opticCenterY = 0.052;
  }

  // Magazine (Extended vs Standard)
  const isExtMag = attachments.magazine === 'extended_mag';
  const magH = id === 'intervention' ? (isExtMag ? 0.11 : 0.075) : id === 'glock17' ? (isExtMag ? 0.16 : 0.11) : (isExtMag ? 0.2 : 0.13);
  const magD = id === 'mp5' ? 0.04 : 0.064;
  add(
    new THREE.BoxGeometry(0.03, magH, magD),
    isExtMag ? accentMat : metalMat,
    magPos.x,
    magPos.y - (isExtMag ? 0.028 : 0),
    magPos.z,
    id === 'mp5' ? 0.18 : 0.12
  );

  // Muzzle attachment (Suppressor / Compensator / Standard)
  if (attachments.muzzle === 'suppressor') {
    const supLen = id === 'glock17' ? 0.15 : 0.22;
    const supRad = id === 'intervention' ? 0.025 : 0.02;
    add(new THREE.CylinderGeometry(supRad, supRad, supLen, 12), metalMat, 0, id === 'glock17' ? 0.018 : 0.008, barrelEndZ - supLen * 0.5 + 0.02, Math.PI / 2);
    barrelEndZ -= supLen - 0.02;
  } else if (attachments.muzzle === 'compensator') {
    add(new THREE.BoxGeometry(0.032, 0.032, 0.062), metalMat, 0, id === 'glock17' ? 0.02 : 0.008, barrelEndZ - 0.022);
    add(new THREE.BoxGeometry(0.036, 0.008, 0.016), accentMat, 0, (id === 'glock17' ? 0.02 : 0.008) + 0.016, barrelEndZ - 0.018);
    barrelEndZ -= 0.05;
  }

  // Optic Attachment (Iron Sights / Red Dot / 4x ACOG)
  if (attachments.optic === 'red_dot') {
    const baseY = railY + 0.012;
    add(new THREE.BoxGeometry(0.044, 0.016, 0.072), metalMat, 0, baseY, railZ);
    // Open frame hood
    add(new THREE.BoxGeometry(0.006, 0.036, 0.055), metalMat, -0.021, baseY + 0.026, railZ);
    add(new THREE.BoxGeometry(0.006, 0.036, 0.055), metalMat, 0.021, baseY + 0.026, railZ);
    add(new THREE.BoxGeometry(0.048, 0.006, 0.055), metalMat, 0, baseY + 0.044, railZ);
    // Glass lens
    add(new THREE.PlaneGeometry(0.036, 0.032), glassMat, 0, baseY + 0.026, railZ);
    // Glowing reticle plane shifted cleanly off lens to eliminate near-plane z-fighting
    const retMat = new THREE.MeshBasicMaterial({
      map: createReticleTexture('red_dot'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ret = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.032), retMat);
    ret.position.set(0, baseY + 0.026, railZ + 0.014);
    group.add(ret);
    opticCenterY = baseY + 0.026;
  } else if (attachments.optic === 'acog_4x') {
    const baseY = railY + 0.018;
    add(new THREE.BoxGeometry(0.04, 0.024, 0.09), metalMat, 0, baseY, railZ);
    // Scope tube + mount rings
    add(new THREE.CylinderGeometry(0.024, 0.022, 0.14, 14), bodyMat, 0, baseY + 0.028, railZ, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.027, 0.027, 0.014, 14), metalMat, 0, baseY + 0.028, railZ - 0.032, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.027, 0.027, 0.014, 14), metalMat, 0, baseY + 0.028, railZ + 0.032, Math.PI / 2);
    // Objective bell
    add(new THREE.CylinderGeometry(0.028, 0.024, 0.05, 14), metalMat, 0, baseY + 0.028, railZ - 0.085, Math.PI / 2);
    // Fiber-optic bar on top
    add(new THREE.BoxGeometry(0.009, 0.008, 0.065), new THREE.MeshBasicMaterial({ color: 0xff473a }), 0, baseY + 0.054, railZ - 0.01);
    // Lens + chevron reticle separated cleanly to prevent z-fighting
    add(new THREE.CircleGeometry(0.022, 16), glassMat, 0, baseY + 0.028, railZ + 0.071);
    const retMat = new THREE.MeshBasicMaterial({
      map: createReticleTexture('acog_4x'),
      transparent: true,
      depthWrite: false,
    });
    const ret = new THREE.Mesh(new THREE.CircleGeometry(0.021, 16), retMat);
    ret.position.set(0, baseY + 0.028, railZ + 0.082);
    group.add(ret);
    opticCenterY = baseY + 0.028;
  } else if (id !== 'glock17') {
    // Clean factory iron sights
    add(new THREE.BoxGeometry(0.036, 0.022, 0.014), metalMat, 0, railY + 0.018, railZ + 0.12);
    add(new THREE.BoxGeometry(0.008, 0.026, 0.012), metalMat, 0, railY + 0.018, barrelEndZ + 0.12);
    opticCenterY = railY + 0.022;
  }

  // Tactical Laser Module + active beam
  let laserBeam = null;
  if (attachments.underbarrel === 'tactical_laser') {
    add(new THREE.BoxGeometry(0.024, 0.024, 0.072), accentMat, laserPos.x, laserPos.y, laserPos.z);
    add(new THREE.CircleGeometry(0.005, 8), new THREE.MeshBasicMaterial({ color: 0x4ade80 }), laserPos.x, laserPos.y, laserPos.z - 0.037, 0, Math.PI, 0);
    if (includeArms) {
      const beamGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 18, 6);
      beamGeo.rotateX(Math.PI / 2);
      beamGeo.translate(0, 0, -9);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x39ff75,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      laserBeam = new THREE.Mesh(beamGeo, beamMat);
      laserBeam.position.set(laserPos.x, laserPos.y, laserPos.z - 0.04);
      group.add(laserBeam);
    }
  }

  // Tactical Gloved Arms (first-person view only)
  if (includeArms) {
    // Right trigger hand & forearm
    add(new THREE.BoxGeometry(0.056, 0.058, 0.075), gloveMat, 0.012, -0.095, 0.055, 0.22);
    add(new THREE.BoxGeometry(0.074, 0.072, 0.24), sleeveMat, 0.068, -0.155, 0.21, 0.28, -0.2);
    // Left support hand & forearm tucked neatly beneath handguard
    if (id !== 'glock17') {
      add(new THREE.BoxGeometry(0.056, 0.05, 0.082), gloveMat, -0.022, -0.044, -0.22, 0.05, 0.12);
      add(new THREE.BoxGeometry(0.072, 0.068, 0.28), sleeveMat, -0.105, -0.148, -0.04, 0.36, 0.38);
    } else {
      add(new THREE.BoxGeometry(0.052, 0.05, 0.068), gloveMat, -0.018, -0.094, 0.042, 0.22);
      add(new THREE.BoxGeometry(0.068, 0.066, 0.24), sleeveMat, -0.11, -0.175, 0.18, 0.34, 0.4);
    }
  }

  const muzzleTip = new THREE.Object3D();
  muzzleTip.position.set(0, id === 'glock17' ? 0.022 : 0.008, barrelEndZ - 0.02);
  group.add(muzzleTip);

  const ejectionPort = new THREE.Object3D();
  ejectionPort.position.set(ejectionPos.x, ejectionPos.y, ejectionPos.z);
  group.add(ejectionPort);

  return {
    group,
    muzzleTip,
    ejectionPort,
    laserBeam,
    hipPos,
    adsPos: {
      x: 0,
      y: -opticCenterY,
      z: id === 'intervention' ? -0.16 : attachments.optic === 'acog_4x' ? -0.2 : id === 'glock17' ? -0.2 : -0.21,
    },
  };
}

export class ViewmodelRig {
  constructor(camera, scene) {
    this.camera = camera;
    this.scene = scene;

    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.swaySpring = createCriticalSpring(18, 0.85);
    this.recoilSpring = createCriticalSpring(24, 0.72);
    this.bobSpring = createCriticalSpring(14, 0.85);

    this.currentRig = null;
    this.muzzleFlash = null;
    this.muzzleLight = null;
    this.muzzleTimer = 0;

    // Pooled ejected brass shell casings in world space
    this.shellGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.032, 6);
    this.shellMat = new THREE.MeshStandardMaterial({ color: 0xd4a445, roughness: 0.28, metalness: 0.92 });
    this.shells = [];
    this.maxShells = 24;
    for (let i = 0; i < this.maxShells; i++) {
      const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shells.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
      });
    }
    this.shellCursor = 0;

    // Pooled muzzle smoke puffs
    this.smokeGeo = new THREE.IcosahedronGeometry(0.045, 0);
    this.smokeMatBase = new THREE.MeshBasicMaterial({
      color: 0xd8dee4,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.smokePuffs = [];
    this.maxSmoke = 18;
    for (let i = 0; i < this.maxSmoke; i++) {
      const m = this.smokeMatBase.clone();
      const mesh = new THREE.Mesh(this.smokeGeo, m);
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokePuffs.push({ mesh, mat: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.35 });
    }
    this.smokeCursor = 0;

    this._tmpPos = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
  }

  equip(weaponStats, attachments) {
    if (this.currentRig) {
      this.root.remove(this.currentRig.group);
      this.currentRig.group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (obj.material.map) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
    }
    this.currentRig = buildWeaponMesh(weaponStats, attachments, true);
    this.root.add(this.currentRig.group);

    // Muzzle flash star mesh + subtle flash light attached at muzzle tip
    const flashGeo = new THREE.OctahedronGeometry(weaponStats.suppressed ? 0.025 : 0.075, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: weaponStats.suppressed ? 0xffe4b5 : 0xffb347,
      transparent: true,
      opacity: weaponStats.suppressed ? 0.35 : 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    this.muzzleFlash.visible = false;
    this.currentRig.muzzleTip.add(this.muzzleFlash);

    this.muzzleLight = new THREE.PointLight(0xffb347, 0, 7);
    this.currentRig.muzzleTip.add(this.muzzleLight);
  }

  triggerFire(weaponStats) {
    const kick = weaponStats.recoil.kickBack;
    this.recoilSpring.shove(
      (Math.random() - 0.5) * 0.25,
      kick * 14,
      kick * 34
    );
    this.muzzleTimer = weaponStats.suppressed ? 0.028 : 0.048;
    if (this.muzzleFlash) {
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      const s = 0.8 + Math.random() * 0.55;
      this.muzzleFlash.scale.set(s, s, s * 1.4);
    }
    if (this.muzzleLight) {
      this.muzzleLight.intensity = weaponStats.suppressed ? 0.8 : 4.2;
    }

    // Spawn pooled brass shell casing
    if (this.currentRig) {
      const slot = this.shells[this.shellCursor];
      this.shellCursor = (this.shellCursor + 1) % this.maxShells;
      this.currentRig.ejectionPort.getWorldPosition(this._tmpPos);
      this.camera.getWorldQuaternion(this._tmpQuat);
      slot.mesh.position.copy(this._tmpPos);
      slot.mesh.quaternion.copy(this._tmpQuat);
      slot.mesh.visible = true;
      slot.life = 1.4;
      slot.vel.set(2.2 + Math.random() * 0.9, 1.5 + Math.random() * 0.7, -0.3 + Math.random() * 0.5).applyQuaternion(this._tmpQuat);
      slot.rotVel.set(Math.random() * 18, Math.random() * 18, Math.random() * 18);

      // Spawn light muzzle smoke puff
      const puff = this.smokePuffs[this.smokeCursor];
      this.smokeCursor = (this.smokeCursor + 1) % this.maxSmoke;
      this.currentRig.muzzleTip.getWorldPosition(this._tmpPos);
      puff.mesh.position.copy(this._tmpPos);
      puff.mesh.scale.setScalar(weaponStats.suppressed ? 0.55 : 0.9);
      puff.mesh.visible = true;
      puff.maxLife = weaponStats.suppressed ? 0.28 : 0.42;
      puff.life = puff.maxLife;
      puff.mat.opacity = weaponStats.suppressed ? 0.16 : 0.26;
      puff.vel.set(
        (Math.random() - 0.5) * 0.4,
        0.55 + Math.random() * 0.45,
        -0.5
      ).applyQuaternion(this._tmpQuat);
    }
  }

  triggerLandingDip(intensity) {
    this.bobSpring.shove(0, -intensity * 1.6, 0);
  }

  addMouseSway(dx, dy) {
    this.swaySpring.shove(
      THREE.MathUtils.clamp(-dx * 0.0025, -0.35, 0.35),
      THREE.MathUtils.clamp(dy * 0.0025, -0.35, 0.35),
      0
    );
  }

  getMuzzleWorldPosition(outVec) {
    if (this.currentRig) {
      return this.currentRig.muzzleTip.getWorldPosition(outVec);
    }
    return this.camera.getWorldPosition(outVec);
  }

  update(dt, controller, settings, reloadProgress, showAcogOverlay, inspectProgress = 0) {
    if (!this.currentRig) return;

    this.swaySpring.update(dt);
    this.recoilSpring.update(dt);
    this.bobSpring.update(dt);

    // Hide weapon mesh when full 4x ACOG scope reticle overlay takes over
    this.root.visible = !showAcogOverlay;

    const ads = controller.adsProgress;
    const hip = this.currentRig.hipPos;
    const adsP = this.currentRig.adsPos;

    // Apply user custom viewmodel offsets (fades out during ADS so reticle stays dead-center)
    const userX = settings.viewmodelOffsetX * 0.06 * (1 - ads);
    const userY = settings.viewmodelOffsetY * 0.06 * (1 - ads);
    const userZ = settings.viewmodelOffsetZ * 0.08 * (1 - ads);

    let tx = THREE.MathUtils.lerp(hip.x + userX, adsP.x, ads);
    let ty = THREE.MathUtils.lerp(hip.y + userY, adsP.y, ads);
    let tz = THREE.MathUtils.lerp(hip.z + userZ, adsP.z, ads);

    let rx = 0;
    let ry = 0;
    let rz = 0;

    // Tactical sprint canted upward pose (Frontlines style!)
    if (controller.isTacSprinting && ads < 0.1) {
      tx -= 0.07;
      ty += 0.045;
      rx += 0.56;
      ry += 0.28;
      rz += 0.24;
    } else if (controller.isSprinting && ads < 0.1) {
      tx -= 0.04;
      ty -= 0.02;
      rx -= 0.16;
      ry += 0.36;
      rz -= 0.1;
    }

    // Momentum slide cant
    if (controller.isSliding) {
      rz += 0.24 * (1 - ads);
      ty -= 0.015 * (1 - ads);
    }

    // Reload tilt down animation
    if (reloadProgress > 0) {
      const dip = Math.sin(reloadProgress * Math.PI);
      ty -= dip * 0.14;
      rx -= dip * 0.45;
      rz -= dip * 0.52;
    } else if (inspectProgress > 0 && ads < 0.1) {
      // Smooth weapon inspect flourish (KeyF) showing both sides of receiver & finish
      const wave = Math.sin(inspectProgress * Math.PI);
      const tilt = Math.sin(inspectProgress * Math.PI * 2);
      tx -= wave * 0.08;
      ty += wave * 0.055;
      tz -= wave * 0.04;
      ry += wave * 0.85;
      rz += tilt * 0.58;
      rx += wave * 0.18;
    }

    // Distance-synced figure-8 walk bob
    const speedRatio = controller.getSpeedRatio();
    const bobWeight = (1 - ads * 0.85) * (controller.grounded && !controller.isSliding ? Math.min(1, speedRatio) : 0);
    const bobX = Math.cos(controller.bobDistance * Math.PI * 0.44) * 0.014 * bobWeight;
    const bobY = Math.abs(Math.sin(controller.bobDistance * Math.PI * 0.44)) * 0.016 * bobWeight;

    const swayScale = 1 - ads * 0.78;
    this.root.position.set(
      tx + bobX + this.swaySpring.x * 0.14 * swayScale,
      ty - bobY + this.swaySpring.y * 0.14 * swayScale + this.bobSpring.y * 0.055,
      tz + this.recoilSpring.z * 0.032
    );
    this.root.rotation.set(
      rx + this.recoilSpring.y * 0.065 + this.swaySpring.y * 0.45 * swayScale,
      ry + this.swaySpring.x * 0.55 * swayScale,
      rz + this.recoilSpring.x * 0.08
    );

    // Muzzle flash timer
    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        if (this.muzzleFlash) this.muzzleFlash.visible = false;
        if (this.muzzleLight) this.muzzleLight.intensity = 0;
      }
    }

    // Update ejected brass shells
    for (let i = 0; i < this.maxShells; i++) {
      const s = this.shells[i];
      if (!s.mesh.visible) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.vel.y -= 13.5 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      if (s.mesh.position.y < 0.015) {
        s.mesh.position.y = 0.015;
        s.vel.y *= -0.35;
        s.vel.x *= 0.6;
        s.vel.z *= 0.6;
      }
    }
    // Update muzzle smoke puffs
    for (let i = 0; i < this.maxSmoke; i++) {
      const p = this.smokePuffs[i];
      if (!p.mesh.visible) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.multiplyScalar(1 + dt * 3.4);
      const t = p.life / p.maxLife;
      p.mat.opacity = 0.22 * t;
    }
  }

  dispose() {
    this.shells.forEach((s) => this.scene.remove(s.mesh));
    this.smokePuffs.forEach((p) => {
      this.scene.remove(p.mesh);
      p.mat.dispose();
    });
    this.smokeGeo.dispose();
    this.smokeMatBase.dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();
    if (this.currentRig) {
      this.root.remove(this.currentRig.group);
    }
    this.camera.remove(this.root);
  }
}
