# Frontline — Tactical Browser FPS

A browser First-Person Shooter built with **Three.js**, **React**, **Web Audio API**, and an authoritative **Express + WebSocket** multiplayer server.

## Features
- **Tactical Gunplay & Ballistics**: 4 distinct weapons (`M4A1`, `MP5`, `Intervention`, `Glock-17`) with hitbox zones (head, torso, limbs), distance falloff, spring-driven recoil/sway, Auto/Burst/Semi fire modes, movement-state spread scaling, and frag grenades.
- **3D Gunsmith**: Live turntable weapon inspection with swappable optics (`Red Dot`, `4x ACOG`), muzzle attachments (`Suppressor`, `Compensator`), `Extended Mag`, `Tactical Laser` (trades slight ADS spread for hipfire speed), weapon finishes, and live `+ / -` stat delta readouts.
- **Movement**: `WASD` movement, Sprint (`Shift`), Tactical Sprint (`2× Shift`), Momentum Slide (`C` while sprinting), Leaning (`Q` / `E` with wall-clip checks), and Jump/Mantle (`Space`).
- **Two Playable Maps**:
  - **Cargo Arena**: Symmetrical 3-lane CQB Domination (`A`, `B`, `C`) with elevated catwalks, individual cover colliders, AI combat bots (patrol, strafe, frag grenades, objective contesting, safe spawning), and multiplayer rooms.
  - **Tactical Firing Range**: 10m–100m distance lanes, moving strafe targets, color-coded head/torso/limb hit flashes, live DPS/accuracy telemetry boards, and one-click target reset.
- **Procedural Web Audio**: Synthesized gunshot cracks, suppressed thumps, shell casings, bolt clicks, hitmarkers, and footsteps with concurrent voice caps and cooldown throttling.
- **Multiplayer Rooms**: Create or join room codes (`/?room=CODE`), copy invite links, live room browser (`/api/rooms`), room chat, scoreboard tracking, and synchronized match end/restart.

## Server Architecture & Security
`server.ts` serves both the HTTP API (`/api/health`, `/api/rooms`) and the WebSocket endpoint (`/ws`).
- **Server-authoritative combat**: Hit damage, range falloff, fire cadence, and team-fire checks are validated server-side from weapon specs rather than trusting client damage payloads.
- **Respawn & state validation**: Respawn requests enforce the dead timer and reset player coordinates server-side to valid team spawn points.
- **Rate limits & cleanup**: Position updates are rate-limited (~30 Hz max), heartbeat ping/pong evicts dropped sockets, and empty/inactive rooms expire automatically.

## Controls
| Action | Key |
| --- | --- |
| Move | `WASD` |
| Aim / Fire / ADS | Mouse / `LMB` / `RMB` |
| Sprint / Tactical Sprint | `Shift` / `2× Shift` |
| Crouch / Slide | `C` |
| Lean Left / Right | `Q` / `E` |
| Jump / Mantle | `Space` |
| Switch Weapon | `1–4` or Scroll Wheel |
| Reload / Fire Mode | `R` / `B` |
| Frag Grenade / Inspect | `G` / `F` |
| Scoreboard / Pause / Mute | `Tab` / `Esc` (`P`) / `M` |

Gameplay hotkeys are automatically ignored while typing inside inputs such as room chat.

## Scripts
Requires **Node.js 22+** (runs `server.ts` natively with type stripping in `start`, or via `tsx` in `dev`).

```bash
npm run dev        # Start dev server with Vite middleware & WebSocket server (port 3000)
npm run build      # Build production client bundle to dist/
npm run start      # Run production server (node server.ts)
npm run lint       # Run TypeScript type checks (tsc --noEmit)
npx tsx --test src/engine/core.test.ts   # Run unit tests
```
