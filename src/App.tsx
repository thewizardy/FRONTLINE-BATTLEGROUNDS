import { useEffect, useRef, useState } from 'react';
import { GameEngine } from './engine/GameEngine.js';
import { HUDAndMenus } from './ui/HUDAndMenus.js';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  loadLoadout,
  saveLoadout,
  createDefaultLoadout,
} from './config/weapons.js';

const INITIAL_HUD = {
  mode: 'title',
  mapId: 'cargo_arena',
  gameMode: 'domination',
  hotZoneTimer: 22,
  rouletteTimer: 30,
  gauntlet: { active: false, timeLeft: 60, score: 0, streak: 0, bestStreak: 0, multiplier: 1 },
  matchResult: null,
  pointerLocked: false,
  muted: false,
  weaponId: 'm4a1',
  weaponName: 'M4A1',
  weaponRole: 'Assault Rifle',
  ammo: 30,
  magSize: 30,
  reserve: 150,
  fireMode: 'AUTO',
  reloading: false,
  reloadProgress: 0,
  adsProgress: 0,
  showAcogOverlay: false,
  crosshairGapPx: 6,
  stance: 'STAND',
  leanAmount: 0,
  hp: 100,
  maxHp: 100,
  alive: true,
  respawnTimer: 0,
  scores: { friendly: 0, enemy: 0 },
  ticketLimit: 150,
  zones: [],
  killfeed: [],
  scoreboard: null,
  hitmarker: null,
  damageIndicators: [],
  playerStats: { kills: 0, deaths: 0, headshots: 0, captures: 0, shots: 0, hits: 0 },
  difficulty: 'veteran',
  grenades: 2,
  grenadeRecharge: 0,
  radarData: null,
  damageNumbers: [],
  killstreakBanner: null,
  mpStatus: { connected: false, roomCode: null, team: 'friendly', error: null, playerCount: 0, chat: [] },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState(() =>
    typeof window !== 'undefined' ? loadSettings() : DEFAULT_SETTINGS
  );
  const [loadout, setLoadout] = useState(() =>
    typeof window !== 'undefined' ? loadLoadout() : createDefaultLoadout()
  );
  const [hud, setHud] = useState(INITIAL_HUD);

  // Mount isolated WebGL renderer once; HUD state updates never recreate canvas
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const initialSettings = loadSettings();
    const initialLoadout = loadLoadout();
    const engine = new GameEngine(el, initialSettings, initialLoadout, (snapshot: typeof INITIAL_HUD) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    // Support ?autostart=1, ?map=firing_range, and ?room=CODE invite links
    const params = new URLSearchParams(window.location.search);
    const mapParam = params.get('map');
    const roomParam = params.get('room');
    if (mapParam === 'firing_range' || mapParam === 'cargo_arena') {
      engine.selectMap(mapParam);
    }
    if (roomParam) {
      let savedName = 'Operator';
      try {
        savedName = window.localStorage.getItem('frontline_callsign') || 'Operator';
      } catch {
        // ignore
      }
      engine.joinMultiplayerRoom(roomParam, savedName, mapParam === 'firing_range' ? 'firing_range' : 'cargo_arena');
    }
    if (params.get('autostart') === '1') {
      engine.deploy(mapParam === 'firing_range' ? 'firing_range' : 'cargo_arena', false);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Enter / Space quick-start from Title screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hud.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
        e.preventDefault();
        engineRef.current?.deploy(hud.mapId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.mode, hud.mapId]);

  const handleSettingsChange = (next: typeof settings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleLoadoutChange = (next: typeof loadout) => {
    setLoadout(next);
    saveLoadout(next);
    engineRef.current?.updateLoadout(next);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#11161c]">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Semantic HUD & Menu Overlay */}
      <HUDAndMenus
        hud={hud}
        settings={settings}
        loadout={loadout}
        onSettingsChange={handleSettingsChange}
        onLoadoutChange={handleLoadoutChange}
        onSelectMap={(mapId: string) => engineRef.current?.selectMap(mapId)}
        onSelectGameMode={(modeId: string) => engineRef.current?.selectGameMode(modeId)}
        onSelectWeapon={(weaponId: string) => engineRef.current?.selectWeapon(weaponId)}
        onSelectDifficulty={(diffId: string) => engineRef.current?.setDifficulty(diffId)}
        onJoinRoom={(code: string, name: string, mapId: string) => engineRef.current?.joinMultiplayerRoom(code, name, mapId)}
        onLeaveRoom={() => engineRef.current?.leaveMultiplayerRoom()}
        onSendChat={(text: string) => engineRef.current?.sendChat(text)}
        onDeploy={(mapId: string) => engineRef.current?.deploy(mapId)}
        onResume={() => engineRef.current?.resumeGame()}
        onOpenGunsmith={() => engineRef.current?.setMode('gunsmith')}
        onBackToTitle={() => engineRef.current?.setMode('title')}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onPause={() => engineRef.current?.setMode('paused')}
        onResetRangeTelemetry={() => engineRef.current?.resetRangeTelemetry()}
      />
    </div>
  );
}
