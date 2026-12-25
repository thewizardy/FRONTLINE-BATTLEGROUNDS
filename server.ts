import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

interface PlayerState {
  id: string;
  name: string;
  team: 'friendly' | 'enemy';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  weaponId: string;
  stance: string;
  hp: number;
  alive: boolean;
  diedAt: number;
  lastHitAt: number;
  lastMoveAt: number;
  kills: number;
  deaths: number;
  captures: number;
}

interface ManagedSocket extends WebSocket {
  isAlive?: boolean;
}

interface RoomState {
  code: string;
  mapId: string;
  clients: Map<ManagedSocket, string>;
  players: Map<string, PlayerState>;
  scores: { friendly: number; enemy: number };
  matchEnded: boolean;
  updatedAt: number;
}

interface WeaponServerSpec {
  name: string;
  damage: { head: number; torso: number; limbs: number };
  falloffStart: number;
  falloffEnd: number;
  minMult: number;
  minIntervalMs: number;
  maxRange: number;
}

// Authoritative server-side weapon damage & cadence table (never trusts client dmg)
const WEAPON_SPECS: Record<string, WeaponServerSpec> = {
  m4a1: {
    name: 'M4A1',
    damage: { head: 54, torso: 28, limbs: 21 },
    falloffStart: 34,
    falloffEnd: 88,
    minMult: 0.72,
    minIntervalMs: 70,
    maxRange: 140,
  },
  mp5: {
    name: 'MP5',
    damage: { head: 42, torso: 22, limbs: 17 },
    falloffStart: 14,
    falloffEnd: 28,
    minMult: 0.45,
    minIntervalMs: 58,
    maxRange: 95,
  },
  intervention: {
    name: 'Intervention',
    damage: { head: 180, torso: 105, limbs: 74 },
    falloffStart: 80,
    falloffEnd: 180,
    minMult: 0.88,
    minIntervalMs: 950,
    maxRange: 220,
  },
  glock17: {
    name: 'Glock-17',
    damage: { head: 48, torso: 24, limbs: 18 },
    falloffStart: 15,
    falloffEnd: 42,
    minMult: 0.55,
    minIntervalMs: 110,
    maxRange: 85,
  },
};

const VALID_ZONES = new Set(['head', 'torso', 'limbs']);
const TICKET_LIMIT = 150;
const MOVE_MIN_INTERVAL_MS = 33; // ~30Hz server cap
const HEARTBEAT_INTERVAL_MS = 15000;
const STALE_ROOM_MS = 10 * 60 * 1000;

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json());

const rooms = new Map<string, RoomState>();

function sanitizeCode(raw: unknown): string {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return s || 'ALPHA';
}

function sanitizeName(raw: unknown): string {
  const s = String(raw || '').replace(/[^\w\s-]/g, '').trim().slice(0, 16);
  return s || 'Operator';
}

function getTeamSpawn(team: 'friendly' | 'enemy', mapId: string): { x: number; y: number; z: number; yaw: number } {
  if (mapId === 'firing_range') {
    return { x: (Math.random() - 0.5) * 8, y: 0, z: 3.8, yaw: 0 };
  }
  const spawnX = team === 'friendly' ? -30 : 30;
  return {
    x: spawnX,
    y: 0,
    z: (Math.random() - 0.5) * 14,
    yaw: team === 'friendly' ? -Math.PI / 2 : Math.PI / 2,
  };
}

function toPublicPlayer(p: PlayerState) {
  return {
    id: p.id,
    name: p.name,
    team: p.team,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    weaponId: p.weaponId,
    stance: p.stance,
    hp: p.hp,
    alive: p.alive,
    kills: p.kills,
    deaths: p.deaths,
    captures: p.captures,
  };
}

function computeAuthoritativeDamage(spec: WeaponServerSpec, zone: string, dist: number): number {
  const baseDmg = zone === 'head' ? spec.damage.head : zone === 'limbs' ? spec.damage.limbs : spec.damage.torso;
  if (dist <= spec.falloffStart) return baseDmg;
  if (dist >= spec.falloffEnd) return Math.max(1, Math.round(baseDmg * spec.minMult));
  const t = (dist - spec.falloffStart) / Math.max(0.001, spec.falloffEnd - spec.falloffStart);
  return Math.max(1, Math.round(baseDmg * (1 + (spec.minMult - 1) * t)));
}

function getOrCreateRoom(code: string, mapId = 'cargo_arena'): RoomState {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      mapId: mapId === 'firing_range' ? 'firing_range' : 'cargo_arena',
      clients: new Map(),
      players: new Map(),
      scores: { friendly: 0, enemy: 0 },
      matchEnded: false,
      updatedAt: Date.now(),
    };
    rooms.set(code, room);
  }
  return room;
}

function broadcast(room: RoomState, msg: Record<string, unknown>, exclude?: WebSocket) {
  const raw = JSON.stringify(msg);
  for (const ws of room.clients.keys()) {
    if (ws !== exclude && ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function removePlayerFromRoom(room: RoomState, ws: ManagedSocket, playerId: string) {
  room.clients.delete(ws);
  room.players.delete(playerId);
  room.updatedAt = Date.now();
  broadcast(room, { type: 'player:left', payload: { id: playerId } });
  if (room.clients.size === 0) {
    rooms.delete(room.code);
  }
}

// REST endpoint listing live active multiplayer rooms
app.get('/api/rooms', (_req, res) => {
  const list = Array.from(rooms.values())
    .filter((r) => r.clients.size > 0 && r.players.size > 0)
    .map((r) => ({
      code: r.code,
      mapId: r.mapId,
      players: r.players.size,
      maxPlayers: 12,
      matchEnded: r.matchEnded,
      updatedAt: r.updatedAt,
    }))
    .sort((a, b) => b.players - a.players);
  res.json({ rooms: list });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Heartbeat to evict dead sockets and stale empty rooms
  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const client of wss.clients) {
      const sock = client as ManagedSocket;
      if (sock.isAlive === false) {
        sock.terminate();
        continue;
      }
      sock.isAlive = false;
      sock.ping();
    }
    for (const [code, room] of rooms.entries()) {
      if (room.clients.size === 0 || now - room.updatedAt > STALE_ROOM_MS) {
        rooms.delete(code);
      }
    }
  }, HEARTBEAT_INTERVAL_MS);

  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (rawWs) => {
    const ws = rawWs as ManagedSocket;
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    let currentRoom: RoomState | null = null;
    let playerId: string | null = null;

    ws.on('message', (data) => {
      let msg: any;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      const now = Date.now();

      if (msg.type === 'join') {
        if (currentRoom && playerId) {
          removePlayerFromRoom(currentRoom, ws, playerId);
        }

        const code = sanitizeCode(msg.payload?.roomCode);
        const name = sanitizeName(msg.payload?.name);
        const mapId = msg.payload?.mapId === 'firing_range' ? 'firing_range' : 'cargo_arena';
        currentRoom = getOrCreateRoom(code, mapId);
        currentRoom.updatedAt = now;

        playerId = `p_${crypto.randomUUID().slice(0, 8)}`;

        // Auto-balance team assignment
        let fCount = 0;
        let eCount = 0;
        for (const p of currentRoom.players.values()) {
          if (p.team === 'friendly') fCount++;
          else eCount++;
        }
        const team: 'friendly' | 'enemy' = fCount <= eCount ? 'friendly' : 'enemy';
        const sp = getTeamSpawn(team, currentRoom.mapId);

        const player: PlayerState = {
          id: playerId,
          name,
          team,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          yaw: sp.yaw,
          pitch: 0,
          weaponId: 'm4a1',
          stance: 'STAND',
          hp: 100,
          alive: true,
          diedAt: 0,
          lastHitAt: 0,
          lastMoveAt: 0,
          kills: 0,
          deaths: 0,
          captures: 0,
        };

        currentRoom.clients.set(ws, playerId);
        currentRoom.players.set(playerId, player);

        ws.send(
          JSON.stringify({
            type: 'room:joined',
            payload: {
              selfId: playerId,
              roomCode: currentRoom.code,
              mapId: currentRoom.mapId,
              team,
              scores: currentRoom.scores,
              matchEnded: currentRoom.matchEnded,
              players: Array.from(currentRoom.players.values()).map(toPublicPlayer),
            },
          })
        );

        broadcast(currentRoom, { type: 'player:joined', payload: toPublicPlayer(player) }, ws);
        return;
      }

      if (!currentRoom || !playerId) return;
      const self = currentRoom.players.get(playerId);
      if (!self) return;

      if (msg.type === 'move') {
        if (now - self.lastMoveAt < MOVE_MIN_INTERVAL_MS) return;
        self.lastMoveAt = now;
        const p = msg.payload || {};
        if (self.alive) {
          if (Number.isFinite(p.x)) self.x = Math.max(-40, Math.min(40, p.x));
          if (Number.isFinite(p.y)) self.y = Math.max(-2, Math.min(20, p.y));
          if (Number.isFinite(p.z)) self.z = Math.max(-120, Math.min(40, p.z));
        }
        if (Number.isFinite(p.yaw)) self.yaw = p.yaw;
        if (Number.isFinite(p.pitch)) self.pitch = Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, p.pitch));
        if (typeof p.weaponId === 'string' && WEAPON_SPECS[p.weaponId]) self.weaponId = p.weaponId;
        if (typeof p.stance === 'string') self.stance = p.stance.slice(0, 16);
        currentRoom.updatedAt = now;
        broadcast(currentRoom, { type: 'player:move', payload: toPublicPlayer(self) }, ws);
      } else if (msg.type === 'shoot') {
        if (!self.alive || currentRoom.matchEnded) return;
        const wId = typeof msg.payload?.weaponId === 'string' && WEAPON_SPECS[msg.payload.weaponId]
          ? msg.payload.weaponId
          : self.weaponId;
        broadcast(
          currentRoom,
          {
            type: 'player:shoot',
            payload: {
              id: playerId,
              weaponId: wId,
              start: msg.payload?.start,
              end: msg.payload?.end,
              suppressed: Boolean(msg.payload?.suppressed),
            },
          },
          ws
        );
      } else if (msg.type === 'hit') {
        // Server-authoritative hit validation: ignore client dmg, verify team, alive, range, and cadence
        if (!self.alive || currentRoom.matchEnded) return;
        const targetId = String(msg.payload?.targetId || '');
        const zone = VALID_ZONES.has(msg.payload?.zone) ? String(msg.payload.zone) : 'torso';
        const weaponId = typeof msg.payload?.weaponId === 'string' && WEAPON_SPECS[msg.payload.weaponId]
          ? msg.payload.weaponId
          : self.weaponId;
        const spec = WEAPON_SPECS[weaponId] || WEAPON_SPECS.m4a1;
        const target = currentRoom.players.get(targetId);
        if (!target || !target.alive || target.team === self.team) return;

        // Enforce minimum weapon fire interval
        if (now - self.lastHitAt < spec.minIntervalMs * 0.75) return;
        self.lastHitAt = now;

        // Distance sanity check between authoritative player positions
        const dx = target.x - self.x;
        const dy = target.y - self.y;
        const dz = target.z - self.z;
        const dist = Math.hypot(dx, dy, dz);
        if (!Number.isFinite(dist) || dist > spec.maxRange) return;

        const dmg = computeAuthoritativeDamage(spec, zone, dist);
        target.hp = Math.max(0, target.hp - dmg);
        currentRoom.updatedAt = now;

        broadcast(currentRoom, {
          type: 'player:damaged',
          payload: {
            targetId,
            attackerId: playerId,
            attackerName: self.name,
            dmg,
            hp: target.hp,
            zone,
            weaponName: spec.name,
          },
        });

        if (target.hp <= 0) {
          target.alive = false;
          target.diedAt = now;
          target.deaths += 1;
          self.kills += 1;
          currentRoom.scores[self.team] = Math.min(TICKET_LIMIT, currentRoom.scores[self.team] + 3);
          broadcast(currentRoom, {
            type: 'player:kill',
            payload: {
              killerId: playerId,
              killerName: self.name,
              victimId: targetId,
              victimName: target.name,
              weaponName: spec.name,
              headshot: zone === 'head',
              scores: currentRoom.scores,
            },
          });

          if (currentRoom.scores[self.team] >= TICKET_LIMIT && !currentRoom.matchEnded) {
            currentRoom.matchEnded = true;
            broadcast(currentRoom, {
              type: 'match:end',
              payload: {
                winnerTeam: self.team,
                scores: currentRoom.scores,
              },
            });
          }
        }
      } else if (msg.type === 'respawn') {
        if (self.alive) return;
        if (self.diedAt > 0 && now - self.diedAt < 1800) return;
        const sp = getTeamSpawn(self.team, currentRoom.mapId);
        self.hp = 100;
        self.alive = true;
        self.x = sp.x;
        self.y = sp.y;
        self.z = sp.z;
        self.yaw = sp.yaw;
        self.pitch = 0;
        currentRoom.updatedAt = now;
        broadcast(currentRoom, { type: 'player:move', payload: toPublicPlayer(self) });
      } else if (msg.type === 'match:restart') {
        currentRoom.matchEnded = false;
        currentRoom.scores = { friendly: 0, enemy: 0 };
        currentRoom.updatedAt = now;
        for (const p of currentRoom.players.values()) {
          const sp = getTeamSpawn(p.team, currentRoom.mapId);
          p.hp = 100;
          p.alive = true;
          p.kills = 0;
          p.deaths = 0;
          p.captures = 0;
          p.x = sp.x;
          p.y = sp.y;
          p.z = sp.z;
          p.yaw = sp.yaw;
          p.pitch = 0;
        }
        broadcast(currentRoom, {
          type: 'match:restart',
          payload: {
            scores: currentRoom.scores,
            players: Array.from(currentRoom.players.values()).map(toPublicPlayer),
          },
        });
      } else if (msg.type === 'chat') {
        const text = String(msg.payload?.text || '').trim().slice(0, 120);
        if (!text) return;
        broadcast(currentRoom, {
          type: 'chat:msg',
          payload: { id: crypto.randomUUID(), name: self.name, team: self.team, text },
        });
      }
    });

    ws.on('close', () => {
      if (currentRoom && playerId) {
        removePlayerFromRoom(currentRoom, ws, playerId);
      }
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Frontline server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
