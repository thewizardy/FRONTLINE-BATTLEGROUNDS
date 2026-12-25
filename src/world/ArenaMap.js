import * as THREE from 'three';

/**
 * Procedural PBR CanvasTexture generator and dual playable map builder:
 * 1. 3-Lane CQB Cargo Arena (zero z-fighting, gradient sky dome, radar tower landmark,
 *    harbor cranes, corrugated shipping containers, steel barrels, sandbags, catwalks, Domination A/B/C)
 * 2. Tactical Firing Range (zero z-fighting floor seams, structural bay trusses, 10m-100m markers,
 *    moving strafe targets, steel gong targets, lean cover walls, unobstructed live DPS telemetry boards)
 */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, isColor, repeatX = 1, repeatY = 1, maxAniso = 4) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSkyDomeMaterial(topHex, midHex, horizonHex, sunHex) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(topHex) },
      midColor: { value: new THREE.Color(midHex) },
      horizonColor: { value: new THREE.Color(horizonHex) },
      sunColor: { value: new THREE.Color(sunHex) },
      sunDir: { value: new THREE.Vector3(0.45, 0.42, 0.35).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.22, 0.85, h));
        float sunAmt = max(dot(normalize(vWorldDir), sunDir), 0.0);
        col += sunColor * (pow(sunAmt, 24.0) * 0.28 + pow(sunAmt, 260.0) * 0.9);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createConcreteTextures(maxAniso) {
  const size = 512;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  ctx.fillStyle = '#9aa2ab';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 5200; i++) {
    const v = 132 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.22)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  ctx.strokeStyle = 'rgba(54,60,68,0.44)';
  ctx.lineWidth = 3;
  for (let g = 0; g <= size; g += 128) {
    ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(size, g); ctx.stroke();
  }

  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4000; i++) {
    const v = 96 + Math.floor(Math.random() * 64);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 4;
  for (let g = 0; g <= size; g += 128) {
    bctx.beginPath(); bctx.moveTo(g, 0); bctx.lineTo(g, size); bctx.stroke();
    bctx.beginPath(); bctx.moveTo(0, g); bctx.lineTo(size, g); bctx.stroke();
  }

  return {
    map: finalizeTexture(col, true, 6, 4, maxAniso),
    bumpMap: finalizeTexture(bump, false, 6, 4, maxAniso),
  };
}

function createAsphaltTextures(maxAniso) {
  const size = 512;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  ctx.fillStyle = '#474d56';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 7200; i++) {
    const v = 54 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  // Faint expansion seams & oil patches
  ctx.fillStyle = 'rgba(26,28,32,0.18)';
  for (let p = 0; p < 5; p++) {
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 24 + Math.random() * 34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(24,28,34,0.38)';
  ctx.lineWidth = 2;
  for (let g = 0; g <= size; g += 256) {
    ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(size, g); ctx.stroke();
  }

  const bump = makeCanvas(size, size);
  const bctx = bump.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5500; i++) {
    const v = 82 + Math.floor(Math.random() * 90);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  return {
    map: finalizeTexture(col, true, 14, 10, maxAniso),
    bumpMap: finalizeTexture(bump, false, 14, 10, maxAniso),
  };
}

function createContainerMaterial(baseHex, labelText, maxAniso) {
  const w = 512;
  const h = 256;
  const col = makeCanvas(w, h);
  const ctx = col.getContext('2d');
  const bump = makeCanvas(w, h);
  const bctx = bump.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  const ribW = 16;
  for (let x = 0; x < w; x += ribW) {
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(x, 14, ribW * 0.45, h - 28);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + ribW * 0.55, 14, ribW * 0.4, h - 28);

    bctx.fillStyle = '#d0d0d0';
    bctx.fillRect(x, 14, ribW * 0.48, h - 28);
    bctx.fillStyle = '#383838';
    bctx.fillRect(x + ribW * 0.52, 14, ribW * 0.48, h - 28);
  }

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(0, h - 16, w, 16);
  ctx.fillRect(0, 0, 16, h);
  ctx.fillRect(w - 16, 0, 16, h);

  const grad = ctx.createLinearGradient(0, h - 80, 0, h);
  grad.addColorStop(0, 'rgba(30,22,16,0)');
  grad.addColorStop(1, 'rgba(18,14,10,0.44)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h - 80, w, 80);

  // Diagonal subtle hazard stripe on bottom right
  ctx.fillStyle = 'rgba(245,158,11,0.72)';
  ctx.fillRect(w - 94, h - 38, 66, 8);

  ctx.fillStyle = 'rgba(240,244,248,0.78)';
  ctx.font = 'bold 30px "Barlow Condensed", sans-serif';
  ctx.fillText(labelText, 30, 58);
  ctx.fillRect(30, 68, 92, 3);

  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: finalizeTexture(col, true, 1, 1, maxAniso),
    bumpMap: finalizeTexture(bump, false, 1, 1, maxAniso),
    bumpScale: 0.09,
    roughness: 0.58,
    metalness: 0.48,
  });
}

function createSteelPlateMaterial(maxAniso) {
  const size = 256;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  ctx.fillStyle = '#535c66';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(18,22,28,0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.fillStyle = 'rgba(220,230,240,0.22)';
  for (let y = 16; y < size; y += 32) {
    for (let x = 16; x < size; x += 32) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-6, -2, 12, 4);
      ctx.restore();
    }
  }
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: finalizeTexture(col, true, 3, 2, maxAniso),
    roughness: 0.4,
    metalness: 0.8,
  });
}

function createCrateMaterial(maxAniso) {
  const size = 256;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  ctx.fillStyle = '#9c7b52';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(0, y, size, 30);
    ctx.fillStyle = 'rgba(40,26,14,0.48)';
    ctx.fillRect(0, y + 30, size, 2);
  }
  ctx.strokeStyle = '#5a4228';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, size - 18, size - 18);
  ctx.beginPath(); ctx.moveTo(16, 16); ctx.lineTo(size - 16, size - 16); ctx.stroke();
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: finalizeTexture(col, true, 1, 1, maxAniso),
    roughness: 0.86,
    metalness: 0.04,
  });
}

function createRangeTurfMaterial(maxAniso) {
  const size = 512;
  const col = makeCanvas(size, size);
  const ctx = col.getContext('2d');
  ctx.fillStyle = '#6c7356';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 6200; i++) {
    const r = Math.random();
    ctx.fillStyle = r < 0.4 ? 'rgba(88,96,68,0.35)' : r < 0.75 ? 'rgba(132,124,92,0.3)' : 'rgba(68,74,52,0.28)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 3 + Math.random() * 5, 3 + Math.random() * 5);
  }
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: finalizeTexture(col, true, 22, 22, maxAniso),
    roughness: 0.96,
    metalness: 0.0,
  });
}

function createSignTexture(text, subText = '', bg = '#151a22', fg = '#f59e0b') {
  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = '#eef2f5';
  ctx.font = 'bold 62px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, subText ? 52 : 66);
  if (subText) {
    ctx.fillStyle = fg;
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    ctx.fillText(subText, 128, 96);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTelemetryBoard() {
  const c = makeCanvas(512, 320);
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const update = (data) => {
    ctx.fillStyle = '#11161d';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 308);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 24px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LIVE RANGE TELEMETRY', 28, 44);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(28, 60); ctx.lineTo(484, 60); ctx.stroke();

    const rows = [
      ['DPS', `${Math.round(data.dps || 0)}`, '#eef2f5'],
      ['ACCURACY', `${(data.accuracy || 0).toFixed(1)}%`, '#38bdf8'],
      ['LAST HIT', `${data.lastHit || 0} DMG`, data.lastZone === 'head' ? '#fbbf24' : '#eef2f5'],
      ['HEADSHOTS', `${data.headshots || 0}`, '#fbbf24'],
      ['SHOTS / HITS', `${data.shots || 0} / ${data.hits || 0}`, '#cbd5e1'],
    ];
    rows.forEach(([label, val, color], i) => {
      const y = 104 + i * 44;
      ctx.fillStyle = '#8b98a6';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, 28, y);
      ctx.fillStyle = color;
      ctx.font = 'bold 28px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(val, 484, y);
    });
    tex.needsUpdate = true;
  };
  update({ dps: 0, accuracy: 0, lastHit: 0, lastZone: 'torso', headshots: 0, shots: 0, hits: 0 });
  return { texture: tex, update };
}

export class ArenaMap {
  constructor(scene, maxAnisotropy = 4, isSoftwareGl = false) {
    this.scene = scene;
    this.maxAnisotropy = maxAnisotropy;
    this.isSoftwareGl = isSoftwareGl;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.mapId = 'cargo_arena';
    this.colliders = [];
    this.ramps = [];
    this.raycastMeshes = [];
    this.spawnPoints = { friendly: [], enemy: [] };
    this.botWaypoints = [];
    this.coverSpots = [];
    this.zones = [];
    this.zoneVisuals = [];
    this.rangeTargets = [];
    this.targetHitboxes = [];
    this.telemetryBoards = [];
    this.radarDish = null;
    this.dustPoints = null;
    this.disposables = [];

    this._initSharedMaterials();
  }

  _initSharedMaterials() {
    const concrete = createConcreteTextures(this.maxAnisotropy);
    const asphalt = createAsphaltTextures(this.maxAnisotropy);
    this.mats = {
      concrete: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: concrete.map,
        bumpMap: concrete.bumpMap,
        bumpScale: 0.04,
        roughness: 0.88,
        metalness: 0.05,
      }),
      asphalt: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: asphalt.map,
        bumpMap: asphalt.bumpMap,
        bumpScale: 0.05,
        roughness: 0.9,
        metalness: 0.06,
      }),
      concreteWall: new THREE.MeshStandardMaterial({
        color: 0x868f99,
        bumpMap: concrete.bumpMap,
        bumpScale: 0.04,
        roughness: 0.9,
        metalness: 0.04,
      }),
      jerseyBarrier: new THREE.MeshStandardMaterial({
        color: 0xa2aab3,
        bumpMap: concrete.bumpMap,
        bumpScale: 0.035,
        roughness: 0.86,
        metalness: 0.05,
      }),
      containerSlate: createContainerMaterial('#3a4f61', 'FRT-204', this.maxAnisotropy),
      containerRust: createContainerMaterial('#8f462d', 'CQB-88', this.maxAnisotropy),
      containerOlive: createContainerMaterial('#485742', 'OPS-19', this.maxAnisotropy),
      containerNavy: createContainerMaterial('#2c394d', 'NAV-41', this.maxAnisotropy),
      steel: createSteelPlateMaterial(this.maxAnisotropy),
      darkSteel: new THREE.MeshStandardMaterial({ color: 0x232931, roughness: 0.42, metalness: 0.82 }),
      crate: createCrateMaterial(this.maxAnisotropy),
      turf: createRangeTurfMaterial(this.maxAnisotropy),
      berm: new THREE.MeshStandardMaterial({ color: 0x7b7158, roughness: 0.96, metalness: 0.0 }),
      foliage: new THREE.MeshStandardMaterial({ color: 0x3b4d37, roughness: 0.92, metalness: 0.0 }),
      water: new THREE.MeshStandardMaterial({ color: 0x2b4f69, roughness: 0.22, metalness: 0.38 }),
      hazardYellow: new THREE.MeshStandardMaterial({
        color: 0xe0a224,
        roughness: 0.62,
        metalness: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      barrelRed: new THREE.MeshStandardMaterial({ color: 0xa8382e, roughness: 0.45, metalness: 0.52 }),
      barrelBlue: new THREE.MeshStandardMaterial({ color: 0x2e5e8a, roughness: 0.45, metalness: 0.52 }),
      sandbag: new THREE.MeshStandardMaterial({ color: 0x9b8c6c, roughness: 0.96, metalness: 0.0 }),
      targetBody: new THREE.MeshStandardMaterial({ color: 0xdcd6c8, roughness: 0.78, metalness: 0.05 }),
      targetHead: new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.55, metalness: 0.08 }),
      targetFrame: new THREE.MeshStandardMaterial({ color: 0x2c323a, roughness: 0.45, metalness: 0.78 }),
      gongSteel: new THREE.MeshStandardMaterial({ color: 0xe5b842, roughness: 0.25, metalness: 0.9 }),
    };
  }

  clear() {
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    this.disposables.forEach((d) => d && typeof d.dispose === 'function' && d.dispose());
    this.disposables = [];
    this.colliders = [];
    this.ramps = [];
    this.raycastMeshes = [];
    this.spawnPoints = { friendly: [], enemy: [] };
    this.botWaypoints = [];
    this.coverSpots = [];
    this.zones = [];
    this.zoneVisuals = [];
    this.rangeTargets = [];
    this.targetHitboxes = [];
    this.telemetryBoards = [];
    this.radarDish = null;
    this.dustPoints = null;
  }

  load(mapId) {
    this.clear();
    this.mapId = mapId;
    if (mapId === 'firing_range') {
      this._buildFiringRange();
    } else {
      this._buildCargoArena();
    }
    this._addAmbientDust();
  }

  _addSkyDome(topHex, midHex, horizonHex, sunHex) {
    const geo = new THREE.SphereGeometry(280, 24, 16);
    const mat = createSkyDomeMaterial(topHex, midHex, horizonHex, sunHex);
    this.disposables.push(geo, mat);
    const dome = new THREE.Mesh(geo, mat);
    this.group.add(dome);
  }

  _addAmbientDust() {
    const count = 160;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 70;
      positions[i * 3 + 1] = 0.8 + Math.random() * 8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dotCanvas = document.createElement('canvas');
    dotCanvas.width = 32;
    dotCanvas.height = 32;
    const dctx = dotCanvas.getContext('2d');
    const grad = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,248,225,0.95)');
    grad.addColorStop(0.5, 'rgba(255,245,210,0.45)');
    grad.addColorStop(1, 'rgba(255,245,210,0)');
    dctx.fillStyle = grad;
    dctx.fillRect(0, 0, 32, 32);
    const dotTex = new THREE.CanvasTexture(dotCanvas);
    const mat = new THREE.PointsMaterial({
      map: dotTex,
      color: 0xfff5e0,
      size: 0.22,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(geo, mat, dotTex);
    this.dustPoints = new THREE.Points(geo, mat);
    this.group.add(this.dustPoints);
  }

  _addBox(x, y, z, w, h, d, mat, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + h * 0.5, z);
    mesh.castShadow = !this.isSoftwareGl && opts.castShadow !== false;
    mesh.receiveShadow = !this.isSoftwareGl && opts.receiveShadow !== false;
    mesh.userData = { isWorld: true, metal: Boolean(opts.metal) };
    this.group.add(mesh);

    if (opts.collide !== false) {
      this.colliders.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: y,
        maxY: y + h,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        metal: Boolean(opts.metal),
      });
    }
    if (opts.raycast !== false) this.raycastMeshes.push(mesh);
    return mesh;
  }

  /**
   * Builds a composite shipping container with ZERO coplanar faces:
   * rails wrap cleanly outside the corrugated body, and twist-lock pads separate stacked containers.
   */
  _addContainer(x, y, z, length, width, height, mat, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    this.group.add(g);

    const isRotated = Math.abs(Math.sin(rotY)) > 0.5;
    const worldW = isRotated ? width : length;
    const worldD = isRotated ? length : width;

    // Slight vertical margin at bottom/top so end rails wrap cleanly without z-fighting
    const mainH = height - 0.12;
    const mainGeo = new THREE.BoxGeometry(length - 0.04, mainH, width - 0.04);
    this.disposables.push(mainGeo);
    const mainMesh = new THREE.Mesh(mainGeo, mat);
    mainMesh.position.y = 0.06 + mainH * 0.5;
    mainMesh.castShadow = !this.isSoftwareGl;
    mainMesh.receiveShadow = !this.isSoftwareGl;
    mainMesh.userData = { isWorld: true, metal: true };
    g.add(mainMesh);
    this.raycastMeshes.push(mainMesh);

    const railGeo = new THREE.BoxGeometry(length + 0.08, 0.12, width + 0.08);
    this.disposables.push(railGeo);
    const botRail = new THREE.Mesh(railGeo, this.mats.darkSteel);
    botRail.position.y = 0.06;
    g.add(botRail);
    const topRail = new THREE.Mesh(railGeo, this.mats.darkSteel);
    topRail.position.y = height - 0.06;
    g.add(topRail);

    // Corner vertical posts pushed outward 0.04 so they never overlap corrugated ribs
    const cornerGeo = new THREE.BoxGeometry(0.14, height - 0.24, 0.14);
    this.disposables.push(cornerGeo);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(cornerGeo, this.mats.darkSteel);
        post.position.set(sx * (length * 0.5 + 0.01), height * 0.5, sz * (width * 0.5 + 0.01));
        g.add(post);
      }
    }

    // End door locking bars pushed off end face by 0.08
    const barGeo = new THREE.CylinderGeometry(0.028, 0.028, height - 0.36, 6);
    this.disposables.push(barGeo);
    for (const endSign of [-1, 1]) {
      for (const oz of [-0.36, 0.36]) {
        const bar = new THREE.Mesh(barGeo, this.mats.darkSteel);
        bar.position.set(endSign * (length * 0.5 + 0.07), height * 0.5, oz);
        g.add(bar);
      }
    }

    this.colliders.push({
      minX: x - worldW * 0.5,
      maxX: x + worldW * 0.5,
      minY: y,
      maxY: y + height,
      minZ: z - worldD * 0.5,
      maxZ: z + worldD * 0.5,
      metal: true,
    });
  }

  _addBarrelCluster(x, z, mat1, mat2) {
    const bodyGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.96, 12);
    const rimGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.06, 12);
    this.disposables.push(bodyGeo, rimGeo);

    const coords = [
      [0, 0, mat1],
      [0.7, 0.12, mat2],
      [0.34, -0.62, mat1],
    ];
    coords.forEach(([ox, oz, m]) => {
      const b = new THREE.Mesh(bodyGeo, m);
      b.position.set(x + ox, 0.48, z + oz);
      b.castShadow = !this.isSoftwareGl;
      b.userData = { isWorld: true, metal: true };
      this.group.add(b);
      this.raycastMeshes.push(b);

      const r1 = new THREE.Mesh(rimGeo, this.mats.darkSteel);
      r1.position.set(x + ox, 0.32, z + oz);
      this.group.add(r1);
      const r2 = new THREE.Mesh(rimGeo, this.mats.darkSteel);
      r2.position.set(x + ox, 0.68, z + oz);
      this.group.add(r2);
      // Individual per-barrel collider for accurate corner hugging and nade bounces
      this.colliders.push({
        minX: x + ox - 0.34,
        maxX: x + ox + 0.34,
        minY: 0,
        maxY: 1.0,
        minZ: z + oz - 0.34,
        maxZ: z + oz + 0.34,
        metal: true,
      });
    });
  }

  _addSandbagWall(x, z, count, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.group.add(g);

    const bagGeo = new THREE.BoxGeometry(0.68, 0.24, 0.38);
    this.disposables.push(bagGeo);
    for (let row = 0; row < 3; row++) {
      const offset = row % 2 === 1 ? 0.32 : 0;
      const n = row === 2 ? count - 1 : count;
      for (let i = 0; i < n; i++) {
        const bag = new THREE.Mesh(bagGeo, this.mats.sandbag);
        bag.position.set((i - (n - 1) * 0.5) * 0.72 + (row === 1 ? 0.08 : 0), 0.12 + row * 0.25, 0);
        bag.castShadow = !this.isSoftwareGl;
        bag.userData = { isWorld: true, metal: false };
        g.add(bag);
        this.raycastMeshes.push(bag);
        void offset;
      }
    }

    const totalLen = count * 0.74;
    const cosR = Math.abs(Math.cos(rotY));
    const sinR = Math.abs(Math.sin(rotY));
    const halfX = (totalLen * 0.5) * cosR + 0.24 * sinR;
    const halfZ = (totalLen * 0.5) * sinR + 0.24 * cosR;
    this.colliders.push({
      minX: x - halfX,
      maxX: x + halfX,
      minY: 0,
      maxY: 0.78,
      minZ: z - halfZ,
      maxZ: z + halfZ,
      metal: false,
    });
  }

  _addRamp(xStart, xEnd, zCenter, width, yStart, yEnd, axis = 'x') {
    const run = Math.abs(xEnd - xStart);
    const len = Math.hypot(run, yEnd - yStart);
    const angle = Math.atan2(yEnd - yStart, run);

    const geo = axis === 'x' ? new THREE.BoxGeometry(len, 0.16, width) : new THREE.BoxGeometry(width, 0.16, len);
    this.disposables.push(geo);
    const mesh = new THREE.Mesh(geo, this.mats.steel);
    if (axis === 'x') {
      mesh.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 - 0.08, zCenter);
      mesh.rotation.z = xEnd > xStart ? angle : -angle;
    } else {
      mesh.position.set(zCenter, (yStart + yEnd) * 0.5 - 0.08, (xStart + xEnd) * 0.5);
      mesh.rotation.x = xEnd > xStart ? -angle : angle;
    }
    mesh.castShadow = !this.isSoftwareGl;
    mesh.receiveShadow = !this.isSoftwareGl;
    mesh.userData = { isWorld: true, metal: true };
    this.group.add(mesh);
    this.raycastMeshes.push(mesh);

    // Register subtle side-curb colliders along the upper half of the ramp to prevent sideways underside clipping
    const minA = Math.min(xStart, xEnd);
    const maxA = Math.max(xStart, xEnd);
    const midY = Math.max(yStart, yEnd);
    if (axis === 'x') {
      for (const sz of [-1, 1]) {
        this.colliders.push({
          minX: minA + run * 0.45,
          maxX: maxA,
          minY: 0,
          maxY: midY * 0.65,
          minZ: zCenter + sz * (width * 0.5 + 0.04) - 0.06,
          maxZ: zCenter + sz * (width * 0.5 + 0.04) + 0.06,
          metal: true,
        });
      }
    }

    this.ramps.push({
      axis,
      aStart: xStart,
      aEnd: xEnd,
      cMin: zCenter - width * 0.5,
      cMax: zCenter + width * 0.5,
      yStart,
      yEnd,
    });
  }

  _addRailing(x1, z1, x2, z2, y) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(z2 - z1, x2 - x1);
    const midX = (x1 + x2) * 0.5;
    const midZ = (z1 + z2) * 0.5;

    const topGeo = new THREE.BoxGeometry(len, 0.07, 0.07);
    this.disposables.push(topGeo);
    const topBar = new THREE.Mesh(topGeo, this.mats.hazardYellow);
    topBar.position.set(midX, y + 0.98, midZ);
    topBar.rotation.y = -angle;
    this.group.add(topBar);

    const midBar = new THREE.Mesh(topGeo, this.mats.darkSteel);
    midBar.position.set(midX, y + 0.52, midZ);
    midBar.rotation.y = -angle;
    this.group.add(midBar);

    const posts = Math.max(2, Math.floor(len / 2.2) + 1);
    const postGeo = new THREE.BoxGeometry(0.07, 0.98, 0.07);
    this.disposables.push(postGeo);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const post = new THREE.Mesh(postGeo, this.mats.darkSteel);
      post.position.set(x1 + (x2 - x1) * t, y + 0.49, z1 + (z2 - z1) * t);
      this.group.add(post);
    }
  }

  _buildCargoArena() {
    this.scene.background = new THREE.Color(0x9fb8cf);
    this.scene.fog = new THREE.Fog(0xadc2d4, 52, 195);
    this._addSkyDome(0x3a6a9c, 0x8fb0cf, 0xdbe3e8, 0xfff0cc);

    // Distant harbor water well beneath pier
    const waterGeo = new THREE.PlaneGeometry(460, 460);
    this.disposables.push(waterGeo);
    const water = new THREE.Mesh(waterGeo, this.mats.water);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -1.9;
    this.group.add(water);

    // Main asphalt pier deck (top exactly y = 0.0)
    this._addBox(0, -1.4, 0, 84, 1.4, 64, this.mats.asphalt, { castShadow: false });

    // Center court elevated concrete pad (y = 0.00..0.045, zero coplanar z-fighting!)
    this._addBox(0, 0, 0, 26, 0.045, 18, this.mats.concrete, { castShadow: false, collide: false, raycast: false });
    // Painted perimeter curb stripes sitting cleanly on asphalt outside center pad
    this._addBox(0, 0.012, -26.2, 71, 0.018, 0.32, this.mats.hazardYellow, { castShadow: false, collide: false, raycast: false });
    this._addBox(0, 0.012, 26.2, 71, 0.018, 0.32, this.mats.hazardYellow, { castShadow: false, collide: false, raycast: false });

    // Non-overlapping concrete perimeter quay walls
    this._addBox(0, 0, -27.4, 72.2, 2.2, 0.8, this.mats.concreteWall);
    this._addBox(0, 0, 27.4, 72.2, 2.2, 0.8, this.mats.concreteWall);
    this._addBox(-36.5, 0, 0, 0.8, 2.2, 55.6, this.mats.concreteWall);
    this._addBox(36.5, 0, 0, 0.8, 2.2, 55.6, this.mats.concreteWall);

    // Distant rotating radar landmark tower (clear silhouette visible from every lane!)
    this._addBox(-32, 0, -36, 3.6, 16, 3.6, this.mats.darkSteel, { collide: false, raycast: false });
    this._addBox(-32, 16, -36, 5.2, 0.7, 5.2, this.mats.hazardYellow, { collide: false, raycast: false });
    this.radarDish = new THREE.Group();
    this.radarDish.position.set(-32, 18.2, -36);
    const dishBar = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.6, 0.55), this.mats.concreteWall);
    const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 1.8, 8), this.mats.darkSteel);
    dishMast.position.y = -0.7;
    this.radarDish.add(dishBar, dishMast);
    this.disposables.push(dishBar.geometry, dishMast.geometry);
    this.group.add(this.radarDish);

    // Distant harbor cranes & container stacks
    for (const cx of [-18, 18]) {
      this._addBox(cx - 2.2, 0, -40, 1.1, 21, 1.1, this.mats.hazardYellow, { collide: false, raycast: false });
      this._addBox(cx + 2.2, 0, -40, 1.1, 21, 1.1, this.mats.hazardYellow, { collide: false, raycast: false });
      this._addBox(cx, 21.0, -36, 6.2, 1.2, 24, this.mats.darkSteel, { collide: false, raycast: false });
    }
    this._addContainer(-20, 0, -34, 11.5, 3.0, 2.7, this.mats.containerRust, 0);
    this._addContainer(-20, 2.72, -34, 11.5, 3.0, 2.7, this.mats.containerSlate, 0);
    this._addContainer(19, 0, -34, 11.5, 3.0, 2.7, this.mats.containerNavy, 0);
    this._addContainer(19, 2.72, -34, 11.5, 3.0, 2.7, this.mats.containerOlive, 0);
    this._addContainer(-10, 0, 35, 13.5, 3.0, 2.7, this.mats.containerSlate, 0);
    this._addContainer(16, 0, 35, 13.5, 3.0, 2.7, this.mats.containerRust, 0);

    // --- Symmetrical 3-Lane Competitive Layout ---
    // Team Blue spawn protection bunkers
    this._addContainer(-22, 0, -7, 8, 2.8, 2.7, this.mats.containerSlate, 0);
    this._addContainer(-22, 0, 7, 8, 2.8, 2.7, this.mats.containerNavy, 0);
    this._addBox(-24.8, 0, 0, 1.1, 1.12, 4.8, this.mats.jerseyBarrier);
    this._addBox(-24.8, 1.12, 0, 1.12, 0.06, 4.82, this.mats.hazardYellow, { collide: false, raycast: false });

    // Team Red spawn protection bunkers
    this._addContainer(22, 0, -7, 8, 2.8, 2.7, this.mats.containerRust, 0);
    this._addContainer(22, 0, 7, 8, 2.8, 2.7, this.mats.containerOlive, 0);
    this._addBox(24.8, 0, 0, 1.1, 1.12, 4.8, this.mats.jerseyBarrier);
    this._addBox(24.8, 1.12, 0, 1.12, 0.06, 4.82, this.mats.hazardYellow, { collide: false, raycast: false });

    // North Lane (Zone A)
    this._addContainer(-12, 0, -19.5, 9.5, 2.8, 2.7, this.mats.containerOlive, 0);
    this._addContainer(-12, 2.72, -19.5, 9.5, 2.8, 2.7, this.mats.containerRust, 0);
    this._addContainer(12, 0, -19.5, 9.5, 2.8, 2.7, this.mats.containerSlate, 0);
    this._addSandbagWall(0, -18.2, 5, Math.PI / 2);
    this._addBox(-6, 0, -11.5, 1.5, 1.1, 1.5, this.mats.crate);
    this._addBox(6, 0, -11.5, 1.5, 1.1, 1.5, this.mats.crate);
    this._addBarrelCluster(-19.5, -18.5, this.mats.barrelRed, this.mats.barrelBlue);
    this._addBarrelCluster(18.5, -18.5, this.mats.barrelBlue, this.mats.barrelRed);

    // South Lane (Zone C)
    this._addContainer(-12, 0, 19.5, 9.5, 2.8, 2.7, this.mats.containerNavy, 0);
    this._addContainer(12, 0, 19.5, 9.5, 2.8, 2.7, this.mats.containerRust, 0);
    this._addContainer(12, 2.72, 19.5, 9.5, 2.8, 2.7, this.mats.containerOlive, 0);
    this._addSandbagWall(0, 18.2, 5, Math.PI / 2);
    this._addBox(-6, 0, 11.5, 1.5, 1.1, 1.5, this.mats.crate);
    this._addBox(6, 0, 11.5, 1.5, 1.1, 1.5, this.mats.crate);
    this._addBarrelCluster(-19.5, 18.5, this.mats.barrelBlue, this.mats.barrelRed);
    this._addBarrelCluster(18.5, 18.5, this.mats.barrelRed, this.mats.barrelBlue);

    // Mid Courtyard around Zone B (elevated concrete slab y = 0.045)
    this._addContainer(-8.5, 0.045, -4.5, 5.2, 2.4, 2.4, this.mats.containerRust, Math.PI * 0.5);
    this._addContainer(8.5, 0.045, 4.5, 5.2, 2.4, 2.4, this.mats.containerSlate, Math.PI * 0.5);
    this._addBox(-4.2, 0.045, 3.8, 1.3, 1.05, 3.0, this.mats.jerseyBarrier);
    this._addBox(4.2, 0.045, -3.8, 1.3, 1.05, 3.0, this.mats.jerseyBarrier);
    this._addBox(-11.8, 0.045, -4.5, 1.45, 1.12, 1.45, this.mats.crate);
    this._addBox(11.8, 0.045, 4.5, 1.45, 1.12, 1.45, this.mats.crate);

    // Elevated Steel Catwalk Bridges (non-overlapping support posts & flush ramps)
    const cwY = 3.0;
    for (const cz of [-11.5, 11.5]) {
      this._addBox(0, cwY - 0.18, cz, 14, 0.18, 3.0, this.mats.steel, { metal: true });
      const postZ = cz < 0 ? cz + 1.25 : cz - 1.25;
      this._addBox(-6.5, 0, postZ, 0.24, cwY - 0.19, 0.24, this.mats.darkSteel, { metal: true });
      this._addBox(6.5, 0, postZ, 0.24, cwY - 0.19, 0.24, this.mats.darkSteel, { metal: true });

      const outerZ = cz < 0 ? cz - 1.56 : cz + 1.56;
      const innerZ = cz < 0 ? cz + 1.56 : cz - 1.56;
      this._addRailing(-7, outerZ, 7, outerZ, cwY);
      this._addRailing(-7, innerZ, -2.5, innerZ, cwY);
      this._addRailing(2.5, innerZ, 7, innerZ, cwY);

      this._addRamp(-13.6, -7.02, cz, 2.6, 0, cwY);
      this._addRamp(7.02, 13.6, cz, 2.6, cwY, 0);
    }

    // Industrial light masts
    for (const [mx, mz] of [[-28, -22], [28, -22], [-28, 22], [28, 22]]) {
      this._addBox(mx, 0, mz, 0.34, 10.6, 0.34, this.mats.darkSteel, { collide: false, raycast: false });
      this._addBox(mx, 10.62, mz, 1.8, 0.36, 0.78, this.mats.hazardYellow, { collide: false, raycast: false });
    }

    // Domination Capture Zones: A, B, C (Zone B lifted cleanly above center slab y = 0.045!)
    this._addCaptureZone('A', -15.5, 0.0, -14.2, 3.6);
    this._addCaptureZone('B', 0, 0.045, 0, 4.0);
    this._addCaptureZone('C', 15.5, 0.0, 14.2, 3.6);

    // Clear sightline spawns
    this.spawnPoints.friendly = [
      { x: -30.5, y: 0, z: 0, yaw: -Math.PI / 2 },
      { x: -30.5, y: 0, z: -12.5, yaw: -Math.PI / 2 },
      { x: -30.5, y: 0, z: 12.5, yaw: -Math.PI / 2 },
      { x: -27, y: 0, z: -18, yaw: -Math.PI / 2 },
    ];
    this.spawnPoints.enemy = [
      { x: 30.5, y: 0, z: 0, yaw: Math.PI / 2 },
      { x: 30.5, y: 0, z: -12.5, yaw: Math.PI / 2 },
      { x: 30.5, y: 0, z: 12.5, yaw: Math.PI / 2 },
      { x: 27, y: 0, z: 18, yaw: Math.PI / 2 },
    ];

    this.botWaypoints = [
      new THREE.Vector3(-15.5, 0, -14.2),
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(15.5, 0, 14.2),
      new THREE.Vector3(-16, 0, 13),
      new THREE.Vector3(16, 0, -13),
      new THREE.Vector3(0, 0, -15),
      new THREE.Vector3(0, 0, 15),
      new THREE.Vector3(-6, 0, 0),
      new THREE.Vector3(6, 0, 0),
    ];

    this.coverSpots = [
      new THREE.Vector3(-4.2, 0, 5.2),
      new THREE.Vector3(4.2, 0, -5.2),
      new THREE.Vector3(0, 0, -16.4),
      new THREE.Vector3(0, 0, 16.4),
      new THREE.Vector3(-11.5, 0, -15.5),
      new THREE.Vector3(11.5, 0, 15.5),
      new THREE.Vector3(-10.5, 0, -6.5),
      new THREE.Vector3(10.5, 0, 6.5),
    ];
  }

  _addCaptureZone(id, x, y, z, radius) {
    this.zones.push({ id, x, y, z, radius, owner: 'neutral', progress: 0, contested: false });

    const ringGeo = new THREE.RingGeometry(radius - 0.24, radius, 40);
    const fillGeo = new THREE.CircleGeometry(radius - 0.24, 40);
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.08, 4.4, 8);
    const flagGeo = new THREE.BoxGeometry(1.1, 0.65, 0.06);
    this.disposables.push(ringGeo, fillGeo, poleGeo, flagGeo);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      emissive: 0x475569,
      emissiveIntensity: 0.45,
      roughness: 0.5,
      metalness: 0.2,
    });
    this.disposables.push(ringMat, fillMat, flagMat);

    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.04, z);
    this.group.add(ring);

    const fill = new THREE.Mesh(fillGeo, fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(x, y + 0.025, z);
    this.group.add(fill);

    const pole = new THREE.Mesh(poleGeo, this.mats.darkSteel);
    pole.position.set(x, y + 2.2, z);
    this.group.add(pole);

    const flag = new THREE.Mesh(flagGeo, flagMat);
    flag.position.set(x + 0.59, y + 3.9, z);
    this.group.add(flag);

    const labelTex = createSignTexture(id, '', 'rgba(14,18,24,0.88)', '#cbd5e1');
    const spriteMat = new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false });
    this.disposables.push(labelTex, spriteMat);
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.set(x, y + 5.1, z);
    sprite.scale.set(1.5, 0.75, 1);
    this.group.add(sprite);

    this.zoneVisuals.push({ id, ringMat, fillMat, flagMat });
  }

  updateZoneVisuals(zones) {
    for (let i = 0; i < this.zoneVisuals.length; i++) {
      const vis = this.zoneVisuals[i];
      const z = zones.find((item) => item.id === vis.id);
      if (!z) continue;
      if (z.contested) {
        vis.ringMat.color.setHex(0xf59e0b);
        vis.fillMat.color.setHex(0xf59e0b);
        vis.flagMat.color.setHex(0xf59e0b);
        vis.flagMat.emissive.setHex(0xb45309);
      } else if (z.owner === 'friendly') {
        vis.ringMat.color.setHex(0x38bdf8);
        vis.fillMat.color.setHex(0x38bdf8);
        vis.flagMat.color.setHex(0x38bdf8);
        vis.flagMat.emissive.setHex(0x0284c7);
      } else if (z.owner === 'enemy') {
        vis.ringMat.color.setHex(0xef4444);
        vis.fillMat.color.setHex(0xef4444);
        vis.flagMat.color.setHex(0xef4444);
        vis.flagMat.emissive.setHex(0xb91c1c);
      } else {
        vis.ringMat.color.setHex(0xe2e8f0);
        vis.fillMat.color.setHex(0x94a3b8);
        vis.flagMat.color.setHex(0xcbd5e1);
        vis.flagMat.emissive.setHex(0x475569);
      }
    }
  }

  _buildFiringRange() {
    this.scene.background = new THREE.Color(0xb8cde0);
    this.scene.fog = new THREE.Fog(0xc6d5e0, 58, 225);
    this._addSkyDome(0x3c71a8, 0x99bddb, 0xeadec8, 0xfff3cf);

    // Wide surrounding turf cleanly below pad level (-0.12)
    const terrainGeo = new THREE.PlaneGeometry(460, 460);
    this.disposables.push(terrainGeo);
    const terrain = new THREE.Mesh(terrainGeo, this.mats.turf);
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.set(0, -0.12, -55);
    terrain.receiveShadow = !this.isSoftwareGl;
    this.group.add(terrain);

    // Non-overlapping floor slabs: concrete bay (z: 0..12) & downrange asphalt (z: -112..0)
    this._addBox(0, -0.25, 6, 34, 0.25, 12, this.mats.concrete, { castShadow: false });
    this._addBox(0, -0.25, -56, 28, 0.25, 112, this.mats.asphalt, { castShadow: false });

    // Overhead shooting pavilion canopy + wide-span perimeter steel trusses (clear unobstructed sightlines!)
    const roofY = 4.25;
    this._addBox(0, roofY, 3.8, 28, 0.32, 9.2, this.mats.darkSteel, { collide: false });
    for (const px of [-12.6, 12.6]) {
      this._addBox(px, 0, 7.6, 0.34, roofY - 0.02, 0.34, this.mats.darkSteel, { metal: true });
      this._addBox(px, 0, -0.4, 0.34, roofY - 0.02, 0.34, this.mats.darkSteel, { metal: true });
    }

    // Firing bay benches & crates
    this._addBox(-8, 0, -0.8, 3.2, 0.9, 1.0, this.mats.crate);
    this._addBox(8, 0, -0.8, 3.2, 0.9, 1.0, this.mats.crate);
    this._addBarrelCluster(-11.8, 2.2, this.mats.barrelBlue, this.mats.barrelRed);
    this._addBarrelCluster(11.2, 2.2, this.mats.barrelRed, this.mats.barrelBlue);

    // Lean-test tactical cover walls on flanks (positioned cleanly so boards stay 100% readable)
    this._addBox(-6.0, 0, -3.2, 1.6, 1.85, 0.42, this.mats.concreteWall);
    this._addBox(6.0, 0, -3.2, 1.6, 1.85, 0.42, this.mats.concreteWall);
    // Low center peek barrier with hazard cap
    this._addBox(0, 0, -4.6, 2.8, 0.98, 0.45, this.mats.jerseyBarrier);
    this._addBox(0, 0.99, -4.6, 2.8, 0.06, 0.46, this.mats.hazardYellow, { collide: false, raycast: false });

    // Natural side berms & backstop
    this._addBox(-21, -0.1, -56, 12, 6.4, 126, this.mats.berm);
    this._addBox(21, -0.1, -56, 12, 6.4, 126, this.mats.berm);
    this._addBox(0, -0.1, -112, 54, 11.5, 14, this.mats.berm);
    this._addBox(0, 0, 11.6, 34, 2.4, 0.5, this.mats.concreteWall);

    // Distant pine silhouettes
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 2.2, 6);
    const crownGeo = new THREE.ConeGeometry(1.9, 5.2, 7);
    this.disposables.push(trunkGeo, crownGeo);
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tz = -10 - Math.floor(i / 2) * 13;
      const tx = side * (21 + (i % 3) * 1.8);
      const tMesh = new THREE.Mesh(trunkGeo, this.mats.crate);
      tMesh.position.set(tx, 7.2, tz);
      this.group.add(tMesh);
      const cMesh = new THREE.Mesh(crownGeo, this.mats.foliage);
      cMesh.position.set(tx, 10.3, tz);
      const s = 0.85 + (i % 4) * 0.14;
      cMesh.scale.set(s, s, s);
      this.group.add(cMesh);
    }

    // Distance markers at 10m, 25m, 50m, 100m
    [10, 25, 50, 100].forEach((d) => {
      const z = -d;
      this._addBox(0, 0.015, z, 26, 0.02, 0.28, this.mats.hazardYellow, { castShadow: false, collide: false, raycast: false });
      const signTex = createSignTexture(`${d}m`, 'RANGE');
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const signGeo = new THREE.BoxGeometry(2.6, 1.3, 0.16);
      this.disposables.push(signTex, signMat, signGeo);
      for (const sx of [-13.4, 13.4]) {
        this._addBox(sx, 0, z, 0.22, 3.15, 0.22, this.mats.darkSteel, { collide: false, raycast: false });
        const sign = new THREE.Mesh(signGeo, signMat);
        sign.position.set(sx, 3.85, z);
        this.group.add(sign);
      }
      this._addBox(0, 0, z - 0.9, 16, 0.16, 0.22, this.mats.darkSteel, { collide: false, raycast: false });
    });

    // Live DPS / Accuracy Telemetry Boards positioned cleanly clear of 10m signs & canopy pillars
    for (const bx of [-8.8, 8.8]) {
      const board = createTelemetryBoard();
      this.telemetryBoards.push(board);
      this.disposables.push(board.texture);

      const frameGeo = new THREE.BoxGeometry(4.4, 2.8, 0.22);
      const screenGeo = new THREE.PlaneGeometry(4.06, 2.5);
      const screenMat = new THREE.MeshBasicMaterial({ map: board.texture });
      this.disposables.push(frameGeo, screenGeo, screenMat);

      const boardGroup = new THREE.Group();
      boardGroup.position.set(bx, 3.35, -13.2);
      boardGroup.rotation.y = bx < 0 ? 0.32 : -0.32;
      this.group.add(boardGroup);
      boardGroup.add(new THREE.Mesh(frameGeo, this.mats.darkSteel));
      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.z = 0.16;
      boardGroup.add(screen);

      this._addBox(bx, 0, -10.8, 0.22, 2.15, 0.22, this.mats.darkSteel, { collide: false, raycast: false });
    }

    // Moving & static silhouette targets
    this._addRangeTarget(-4.5, -10, false, 0, 0, '10M-S');
    this._addRangeTarget(3.5, -10, true, 5.5, 2.4, '10M-M');
    this._addRangeTarget(-6, -25, true, 6.5, 3.0, '25M-M');
    this._addRangeTarget(4.5, -25, false, 0, 0, '25M-S');
    this._addRangeTarget(0, -50, true, 7.5, 3.4, '50M-M');
    this._addRangeTarget(-7.5, -50, false, 0, 0, '50M-S');
    this._addRangeTarget(7.5, -50, false, 0, 0, '50M-S');
    this._addRangeTarget(0, -100, true, 8.0, 4.0, '100M-M');

    // Steel Gong Bonus Targets (spark & ring with crisp metallic ding!)
    this._addSteelGong(-9.8, 1.85, -25, 'G25');
    this._addSteelGong(9.8, 2.0, -50, 'G50');
    this._addSteelGong(0, 2.8, -100, 'G100');

    this.spawnPoints.friendly = [{ x: 0, y: 0, z: 4.2, yaw: 0 }];
    this.spawnPoints.enemy = [];
  }

  _addSteelGong(x, y, z, label) {
    const g = new THREE.Group();
    g.position.set(x, 0, z - 0.9);
    this.group.add(g);

    const frameGeo = new THREE.BoxGeometry(0.12, y + 0.5, 0.12);
    const topGeo = new THREE.BoxGeometry(1.2, 0.12, 0.12);
    const discGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.06, 20);
    discGeo.rotateX(Math.PI / 2);
    this.disposables.push(frameGeo, topGeo, discGeo);

    const lPost = new THREE.Mesh(frameGeo, this.mats.targetFrame);
    lPost.position.set(-0.55, (y + 0.5) * 0.5, 0);
    const rPost = new THREE.Mesh(frameGeo, this.mats.targetFrame);
    rPost.position.set(0.55, (y + 0.5) * 0.5, 0);
    const topBar = new THREE.Mesh(topGeo, this.mats.targetFrame);
    topBar.position.set(0, y + 0.5, 0);
    const gong = new THREE.Mesh(discGeo, this.mats.gongSteel.clone());
    gong.position.set(0, y, 0);
    g.add(lPost, rPost, topBar, gong);

    const target = {
      id: `gong_${label}`,
      isGong: true,
      group: g,
      bodyPivot: gong,
      baseX: x,
      moving: false,
      rangeX: 0,
      speed: 0,
      phase: 0,
      hp: 9999,
      maxHp: 9999,
      downTimer: 0,
      flashTimer: 0,
      mats: [gong.material],
    };
    gong.userData = { isTarget: true, isGong: true, target, zone: 'head' };
    this.targetHitboxes.push(gong);
    this.rangeTargets.push(target);
  }

  _addRangeTarget(x, z, moving, rangeX, speed, label) {
    const group = new THREE.Group();
    group.position.set(x, 0, z - 0.9);
    this.group.add(group);

    const baseGeo = new THREE.BoxGeometry(0.9, 0.22, 0.45);
    const poleGeo = new THREE.BoxGeometry(0.08, 1.0, 0.06);
    const torsoGeo = new THREE.BoxGeometry(0.56, 0.72, 0.1);
    const headGeo = new THREE.BoxGeometry(0.28, 0.3, 0.11);
    const limbGeo = new THREE.BoxGeometry(0.16, 0.56, 0.09);
    this.disposables.push(baseGeo, poleGeo, torsoGeo, headGeo, limbGeo);

    const base = new THREE.Mesh(baseGeo, this.mats.targetFrame);
    base.position.y = 0.11;
    group.add(base);

    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.22;
    group.add(bodyPivot);

    // Pole sits cleanly behind silhouette at z = +0.09 (zero z-fighting!)
    const pole = new THREE.Mesh(poleGeo, this.mats.targetFrame);
    pole.position.set(0, 0.5, 0.09);
    bodyPivot.add(pole);

    const torsoMat = this.mats.targetBody.clone();
    const headMat = this.mats.targetHead.clone();
    const limbMat = this.mats.targetBody.clone();
    this.disposables.push(torsoMat, headMat, limbMat);

    const target = {
      id: `target_${label}`,
      isGong: false,
      group,
      bodyPivot,
      baseX: x,
      moving,
      rangeX,
      speed,
      phase: Math.random() * Math.PI * 2,
      hp: 100,
      maxHp: 100,
      downTimer: 0,
      flashTimer: 0,
      mats: [torsoMat, headMat, limbMat],
    };

    const torso = new THREE.Mesh(torsoGeo, torsoMat);
    torso.position.y = 1.06;
    torso.userData = { isTarget: true, target, zone: 'torso' };
    torso.castShadow = !this.isSoftwareGl;
    bodyPivot.add(torso);

    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.62;
    head.userData = { isTarget: true, target, zone: 'head' };
    bodyPivot.add(head);

    const leftArm = new THREE.Mesh(limbGeo, limbMat);
    leftArm.position.set(-0.39, 1.05, 0);
    leftArm.userData = { isTarget: true, target, zone: 'limbs' };
    bodyPivot.add(leftArm);

    const rightArm = new THREE.Mesh(limbGeo, limbMat);
    rightArm.position.set(0.39, 1.05, 0);
    rightArm.userData = { isTarget: true, target, zone: 'limbs' };
    bodyPivot.add(rightArm);

    this.targetHitboxes.push(torso, head, leftArm, rightArm);
    this.rangeTargets.push(target);
  }

  updateTelemetry(stats) {
    for (const b of this.telemetryBoards) b.update(stats);
  }

  resetTargets() {
    for (let i = 0; i < this.rangeTargets.length; i++) {
      const t = this.rangeTargets[i];
      t.hp = t.maxHp;
      t.downTimer = 0;
      t.flashTimer = 0;
      t.flashZone = 'torso';
      if (t.bodyPivot) t.bodyPivot.rotation.x = 0;
      for (const m of t.mats) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
  }

  update(dt, elapsed) {
    if (this.radarDish) {
      this.radarDish.rotation.y += dt * 0.65;
    }
    if (this.dustPoints) {
      this.dustPoints.rotation.y = elapsed * 0.015;
    }
    for (let i = 0; i < this.rangeTargets.length; i++) {
      const t = this.rangeTargets[i];
      if (t.moving && t.downTimer <= 0) {
        t.group.position.x = t.baseX + Math.sin(elapsed * t.speed * 0.4 + t.phase) * t.rangeX;
      }
      if (t.flashTimer > 0) {
        t.flashTimer -= dt;
        const flash = t.flashTimer > 0;
        if (t.isGong) {
          t.mats[0].emissive.setHex(flash ? 0x38bdf8 : 0x000000);
          t.mats[0].emissiveIntensity = flash ? 0.95 : 0;
        } else {
          // Distinct headshot (gold on head only) vs body (bright white) vs limb (amber) feedback
          const isHead = t.flashZone === 'head';
          const isLimb = t.flashZone === 'limbs';
          t.mats[0].emissive.setHex(flash && !isHead ? (isLimb ? 0xf59e0b : 0xffffff) : 0x000000);
          t.mats[0].emissiveIntensity = flash && !isHead ? 0.65 : 0;
          t.mats[1].emissive.setHex(flash && isHead ? 0xfbbf24 : 0x000000);
          t.mats[1].emissiveIntensity = flash && isHead ? 0.95 : 0;
        }
      }
      if (!t.isGong) {
        if (t.downTimer > 0) {
          t.downTimer -= dt;
          t.bodyPivot.rotation.x = THREE.MathUtils.damp(t.bodyPivot.rotation.x, -Math.PI / 2, 14, dt);
          if (t.downTimer <= 0) t.hp = t.maxHp;
        } else {
          t.bodyPivot.rotation.x = THREE.MathUtils.damp(t.bodyPivot.rotation.x, 0, 10, dt);
        }
      } else {
        t.bodyPivot.rotation.x = THREE.MathUtils.damp(t.bodyPivot.rotation.x, 0, 8, dt);
      }
    }
  }

  getGroundHeight(x, z, feetY = 0) {
    let groundY = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (x >= c.minX - 0.15 && x <= c.maxX + 0.15 && z >= c.minZ - 0.15 && z <= c.maxZ + 0.15) {
        if (c.maxY <= feetY + 0.65 && c.maxY > groundY) groundY = c.maxY;
      }
    }
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      const minA = Math.min(r.aStart, r.aEnd);
      const maxA = Math.max(r.aStart, r.aEnd);
      const along = r.axis === 'x' ? x : z;
      const across = r.axis === 'x' ? z : x;
      if (along >= minA - 0.15 && along <= maxA + 0.15 && across >= r.cMin && across <= r.cMax) {
        const t = THREE.MathUtils.clamp((along - r.aStart) / (r.aEnd - r.aStart), 0, 1);
        const ry = r.yStart + (r.yEnd - r.yStart) * t;
        if (ry <= feetY + 0.85 && ry > groundY) groundY = ry;
      }
    }
    return groundY;
  }

  dispose() {
    this.clear();
    Object.values(this.mats).forEach((m) => {
      if (m.map) m.map.dispose();
      if (m.bumpMap) m.bumpMap.dispose();
      m.dispose();
    });
  }
}
