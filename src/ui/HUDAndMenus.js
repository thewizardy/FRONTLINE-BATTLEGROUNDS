import React, { useState, useEffect } from 'react';
import {
  ATTACHMENT_SLOTS,
  ATTACHMENTS,
  WEAPON_LIST,
  WEAPONS,
  FINISH_LIST,
  BOT_DIFFICULTIES,
  DEFAULT_KEYBINDS,
  DEFAULT_SETTINGS,
  KEYBIND_LABELS,
  computeWeaponStats,
  formatKeyCode,
} from '../config/weapons.js';
import { getModesForMap, getModeConfig } from '../config/gamemodes.js';
import { Volume2, VolumeX, Pause, Settings, Crosshair, RotateCcw, X, Check, Users, Copy, Send } from 'lucide-react';

const h = React.createElement;

const CROSSHAIR_COLORS = ['#e6f5ff', '#39ff75', '#f59e0b', '#ff4d42', '#38bdf8', '#fde047'];

function BrandLockup() {
  return h(
    'div',
    { className: 'flex items-center gap-3.5' },
    h(
      'svg',
      {
        width: 44,
        height: 44,
        viewBox: '0 0 44 44',
        fill: 'none',
        className: 'shrink-0',
        'aria-hidden': true,
      },
      h('path', {
        d: 'M6 10 L22 4 L38 10 L38 28 L22 40 L6 28 Z',
        fill: '#141920',
        stroke: '#f59e0b',
        strokeWidth: 2,
      }),
      h('path', {
        d: 'M14 23 L22 14 L30 23',
        stroke: '#eef2f5',
        strokeWidth: 3.2,
        strokeLinecap: 'square',
      }),
      h('path', {
        d: 'M16 29 L22 23 L28 29',
        stroke: '#f59e0b',
        strokeWidth: 2.6,
        strokeLinecap: 'square',
      })
    ),
    h(
      'span',
      {
        className: 'font-display text-5xl md:text-6xl font-bold tracking-[0.06em] text-[#eef2f5] leading-none',
      },
      'FRONTLINE'
    )
  );
}

function StatBar({ label, value, max, displayValue, highlight = false, deltaText = null, deltaTone = 'neutral' }) {
  const pct = Math.max(4, Math.min(100, (value / max) * 100));
  const deltaColor =
    deltaTone === 'good'
      ? 'text-[#4ade80]'
      : deltaTone === 'bad'
        ? 'text-[#f87171]'
        : 'text-[#f59e0b]';
  return h(
    'div',
    { className: 'space-y-1' },
    h(
      'div',
      { className: 'flex items-baseline justify-between gap-2 text-xs' },
      h('span', { className: 'text-[#9aa7b4] uppercase tracking-[0.08em] truncate' }, label),
      h(
        'span',
        { className: 'flex items-baseline gap-1.5 shrink-0 font-mono-tab' },
        deltaText ? h('span', { className: `text-[10px] font-semibold ${deltaColor}` }, deltaText) : null,
        h(
          'span',
          {
            className: `font-semibold ${highlight ? 'text-[#f59e0b]' : 'text-[#eef2f5]'}`,
          },
          displayValue
        )
      )
    ),
    h(
      'div',
      { className: 'h-1.5 w-full bg-white/10 overflow-hidden' },
      h('div', {
        className: `h-full transition-all duration-150 ${highlight ? 'bg-[#f59e0b]' : 'bg-[#dce4ec]'}`,
        style: { width: `${pct}%` },
      })
    )
  );
}

function DynamicCrosshair({ settings, gapPx, adsProgress }) {
  const ch = settings.crosshair;
  const opacity = Math.max(0, 1 - adsProgress * 1.15);
  if (opacity <= 0.02) return null;

  const outlineShadow = ch.outline ? '0 0 0 1px rgba(0,0,0,0.82)' : 'none';
  const len = ch.length;
  const th = ch.thickness;
  const g = gapPx;

  return h(
    'div',
    {
      className: 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20',
      style: { opacity },
      'aria-hidden': true,
    },
    // Top tick
    h('div', {
      style: {
        position: 'absolute',
        left: `${-th / 2}px`,
        top: `${-(g + len)}px`,
        width: `${th}px`,
        height: `${len}px`,
        backgroundColor: ch.color,
        boxShadow: outlineShadow,
      },
    }),
    // Bottom tick
    h('div', {
      style: {
        position: 'absolute',
        left: `${-th / 2}px`,
        top: `${g}px`,
        width: `${th}px`,
        height: `${len}px`,
        backgroundColor: ch.color,
        boxShadow: outlineShadow,
      },
    }),
    // Left tick
    h('div', {
      style: {
        position: 'absolute',
        left: `${-(g + len)}px`,
        top: `${-th / 2}px`,
        width: `${len}px`,
        height: `${th}px`,
        backgroundColor: ch.color,
        boxShadow: outlineShadow,
      },
    }),
    // Right tick
    h('div', {
      style: {
        position: 'absolute',
        left: `${g}px`,
        top: `${-th / 2}px`,
        width: `${len}px`,
        height: `${th}px`,
        backgroundColor: ch.color,
        boxShadow: outlineShadow,
      },
    }),
    // Optional center dot
    ch.centerDot
      ? h('div', {
          style: {
            position: 'absolute',
            left: `${-Math.max(1.5, th * 0.65)}px`,
            top: `${-Math.max(1.5, th * 0.65)}px`,
            width: `${Math.max(3, th * 1.3)}px`,
            height: `${Math.max(3, th * 1.3)}px`,
            borderRadius: '50%',
            backgroundColor: ch.color,
            boxShadow: outlineShadow,
          },
        })
      : null
  );
}

function HitmarkerOverlay({ hitmarker }) {
  if (!hitmarker) return null;
  const color =
    hitmarker.kind === 'kill'
      ? '#ef4444'
      : hitmarker.kind === 'head'
        ? '#fbbf24'
        : '#f8fafc';
  const size = hitmarker.kind === 'kill' ? 38 : hitmarker.kind === 'head' ? 34 : 28;
  const sw = hitmarker.kind === 'kill' ? 3 : 2.2;

  return h(
    'div',
    {
      className: 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-30',
      'aria-hidden': true,
    },
    h(
      'svg',
      { width: size, height: size, viewBox: '0 0 36 36' },
      h('line', { x1: 6, y1: 6, x2: 14, y2: 14, stroke: color, strokeWidth: sw, strokeLinecap: 'square' }),
      h('line', { x1: 30, y1: 6, x2: 22, y2: 14, stroke: color, strokeWidth: sw, strokeLinecap: 'square' }),
      h('line', { x1: 6, y1: 30, x2: 14, y2: 22, stroke: color, strokeWidth: sw, strokeLinecap: 'square' }),
      h('line', { x1: 30, y1: 30, x2: 22, y2: 22, stroke: color, strokeWidth: sw, strokeLinecap: 'square' })
    )
  );
}

function AcogScopeOverlay() {
  return h(
    'div',
    {
      className: 'fixed inset-0 pointer-events-none flex items-center justify-center',
      style: {
        zIndex: 15,
        background: 'radial-gradient(circle at center, transparent 22%, rgba(8,10,14,0.92) 38%, rgba(5,7,10,0.98) 100%)',
      },
      'aria-hidden': true,
    },
    h(
      'svg',
      { width: 360, height: 360, viewBox: '0 0 360 360' },
      h('circle', { cx: 180, cy: 180, r: 170, fill: 'none', stroke: 'rgba(20,25,30,0.95)', strokeWidth: 8 }),
      h('line', { x1: 10, y1: 180, x2: 146, y2: 180, stroke: 'rgba(12,16,20,0.9)', strokeWidth: 2 }),
      h('line', { x1: 214, y1: 180, x2: 350, y2: 180, stroke: 'rgba(12,16,20,0.9)', strokeWidth: 2 }),
      h('line', { x1: 180, y1: 204, x2: 180, y2: 350, stroke: 'rgba(12,16,20,0.9)', strokeWidth: 2 }),
      h('path', { d: 'M164 196 L180 180 L196 196', fill: 'none', stroke: '#ff473a', strokeWidth: 3 }),
      h('line', { x1: 168, y1: 222, x2: 192, y2: 222, stroke: 'rgba(12,16,20,0.85)', strokeWidth: 2 }),
      h('line', { x1: 171, y1: 248, x2: 189, y2: 248, stroke: 'rgba(12,16,20,0.85)', strokeWidth: 2 }),
      h('line', { x1: 174, y1: 274, x2: 186, y2: 274, stroke: 'rgba(12,16,20,0.85)', strokeWidth: 2 })
    )
  );
}

function ScoreboardTable({ rows, scores, mapId }) {
  return h(
    'div',
    {
      className: 'w-full max-w-2xl bg-[#10151c]/95 border border-white/15 p-5 shadow-2xl',
    },
    h(
      'div',
      { className: 'flex items-center justify-between pb-3 mb-3 border-b border-white/10' },
      h('span', { className: 'font-display text-2xl font-bold tracking-[0.06em]' }, mapId === 'cargo_arena' ? 'CARGO ARENA · SCOREBOARD' : 'TACTICAL FIRING RANGE'),
      mapId === 'cargo_arena'
        ? h(
            'div',
            { className: 'font-mono-tab text-sm flex items-center gap-4' },
            h('span', { className: 'text-[#38bdf8]' }, `BLUE ${scores.friendly}`),
            h('span', { className: 'text-white/30' }, '/'),
            h('span', { className: 'text-[#ef4444]' }, `RED ${scores.enemy}`)
          )
        : null
    ),
    h(
      'table',
      { className: 'w-full text-sm' },
      h(
        'thead',
        null,
        h(
          'tr',
          { className: 'text-[11px] uppercase tracking-[0.1em] text-[#8b98a6] border-b border-white/10' },
          h('th', { className: 'text-left py-2 font-medium' }, 'Operator'),
          h('th', { className: 'text-left py-2 font-medium' }, 'Team'),
          h('th', { className: 'text-right py-2 font-medium' }, 'Kills'),
          h('th', { className: 'text-right py-2 font-medium' }, 'Deaths'),
          h('th', { className: 'text-right py-2 font-medium' }, 'Caps')
        )
      ),
      h(
        'tbody',
        null,
        rows.map((row) =>
          h(
            'tr',
            {
              key: row.id,
              className: `border-b border-white/5 ${row.isPlayer ? 'bg-[#f59e0b]/12 text-[#eef2f5]' : 'text-[#cbd5e1]'}`,
            },
            h('td', { className: 'py-2 font-medium' }, row.isPlayer ? `${row.name} (You)` : row.name),
            h(
              'td',
              { className: `py-2 text-xs uppercase tracking-[0.06em] ${row.team === 'friendly' ? 'text-[#38bdf8]' : 'text-[#ef4444]'}` },
              row.team === 'friendly' ? 'Blue' : 'Red'
            ),
            h('td', { className: 'py-2 text-right font-mono-tab' }, row.kills),
            h('td', { className: 'py-2 text-right font-mono-tab' }, row.deaths),
            h('td', { className: 'py-2 text-right font-mono-tab' }, row.captures)
          )
        )
      )
    )
  );
}

function SettingsModal({ settings, onChange, onClose }) {
  const [tab, setTab] = useState('gameplay');
  const [rebindingAction, setRebindingAction] = useState(null);

  useEffect(() => {
    if (!rebindingAction) return;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebindingAction(null);
        return;
      }
      onChange({
        ...settings,
        keybinds: {
          ...settings.keybinds,
          [rebindingAction]: e.code,
        },
      });
      setRebindingAction(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rebindingAction, settings, onChange]);

  const update = (patch) => onChange({ ...settings, ...patch });
  const updateCrosshair = (patch) =>
    onChange({ ...settings, crosshair: { ...settings.crosshair, ...patch } });

  return h(
    'div',
    {
      className: 'fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 pointer-events-auto',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Settings',
    },
    h(
      'div',
      {
        className: 'w-full max-w-2xl max-h-[88vh] flex flex-col bg-[#12171e] border border-white/15 shadow-2xl',
      },
      // Header
      h(
        'div',
        { className: 'flex items-center justify-between px-6 py-4 border-b border-white/10' },
        h('h2', { className: 'font-display text-3xl font-bold tracking-[0.06em]' }, 'Settings'),
        h(
          'button',
          {
            type: 'button',
            onClick: onClose,
            'aria-label': 'Close Settings',
            className: 'p-2 text-[#9aa7b4] hover:text-white transition-colors cursor-pointer',
          },
          h(X, { size: 20 })
        )
      ),
      // Tabs
      h(
        'div',
        { className: 'flex items-center gap-1 px-6 pt-3 border-b border-white/10' },
        [
          ['gameplay', 'Gameplay & Audio'],
          ['crosshair', 'Crosshair'],
          ['keybinds', 'Keybinds'],
        ].map(([id, label]) =>
          h(
            'button',
            {
              key: id,
              type: 'button',
              onClick: () => setTab(id),
              className: `px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                tab === id
                  ? 'border-[#f59e0b] text-[#eef2f5]'
                  : 'border-transparent text-[#8b98a6] hover:text-[#dce4ec]'
              }`,
            },
            label
          )
        )
      ),
      // Body
      h(
        'div',
        { className: 'p-6 overflow-y-auto tac-scroll space-y-5 flex-1' },
        tab === 'gameplay'
          ? h(
              'div',
              { className: 'space-y-5' },
              SliderRow('Field of View', `${settings.fov}°`, settings.fov, 70, 115, 1, (v) => update({ fov: v })),
              SliderRow('Hipfire Sensitivity', settings.hipSensitivity.toFixed(2), settings.hipSensitivity, 0.2, 2.5, 0.05, (v) => update({ hipSensitivity: v })),
              SliderRow('ADS Sensitivity', settings.adsSensitivity.toFixed(2), settings.adsSensitivity, 0.2, 1.5, 0.05, (v) => update({ adsSensitivity: v })),
              h('div', { className: 'pt-2 border-t border-white/10 text-xs uppercase tracking-[0.1em] text-[#8b98a6]' }, 'Viewmodel Position Offset'),
              SliderRow('Offset X', settings.viewmodelOffsetX.toFixed(2), settings.viewmodelOffsetX, -1, 1, 0.05, (v) => update({ viewmodelOffsetX: v })),
              SliderRow('Offset Y', settings.viewmodelOffsetY.toFixed(2), settings.viewmodelOffsetY, -1, 1, 0.05, (v) => update({ viewmodelOffsetY: v })),
              SliderRow('Offset Z', settings.viewmodelOffsetZ.toFixed(2), settings.viewmodelOffsetZ, -1, 1, 0.05, (v) => update({ viewmodelOffsetZ: v })),
              h('div', { className: 'pt-2 border-t border-white/10 text-xs uppercase tracking-[0.1em] text-[#8b98a6]' }, 'Audio'),
              SliderRow('Master Volume', `${Math.round(settings.masterVolume * 100)}%`, settings.masterVolume, 0, 1, 0.05, (v) => update({ masterVolume: v })),
              SliderRow('SFX Volume', `${Math.round(settings.sfxVolume * 100)}%`, settings.sfxVolume, 0, 1, 0.05, (v) => update({ sfxVolume: v }))
            )
          : null,
        tab === 'crosshair'
          ? h(
              'div',
              { className: 'space-y-5' },
              // Live Crosshair Preview
              h(
                'div',
                { className: 'relative h-28 w-full bg-[#1e2630] border border-white/10 flex items-center justify-center overflow-hidden' },
                h(
                  'div',
                  { className: 'relative' },
                  h('div', { style: { position: 'absolute', left: `${-settings.crosshair.thickness / 2}px`, top: `${-(settings.crosshair.gap + settings.crosshair.length)}px`, width: `${settings.crosshair.thickness}px`, height: `${settings.crosshair.length}px`, background: settings.crosshair.color, boxShadow: settings.crosshair.outline ? '0 0 0 1px #000' : 'none' } }),
                  h('div', { style: { position: 'absolute', left: `${-settings.crosshair.thickness / 2}px`, top: `${settings.crosshair.gap}px`, width: `${settings.crosshair.thickness}px`, height: `${settings.crosshair.length}px`, background: settings.crosshair.color, boxShadow: settings.crosshair.outline ? '0 0 0 1px #000' : 'none' } }),
                  h('div', { style: { position: 'absolute', left: `${-(settings.crosshair.gap + settings.crosshair.length)}px`, top: `${-settings.crosshair.thickness / 2}px`, width: `${settings.crosshair.length}px`, height: `${settings.crosshair.thickness}px`, background: settings.crosshair.color, boxShadow: settings.crosshair.outline ? '0 0 0 1px #000' : 'none' } }),
                  h('div', { style: { position: 'absolute', left: `${settings.crosshair.gap}px`, top: `${-settings.crosshair.thickness / 2}px`, width: `${settings.crosshair.length}px`, height: `${settings.crosshair.thickness}px`, background: settings.crosshair.color, boxShadow: settings.crosshair.outline ? '0 0 0 1px #000' : 'none' } }),
                  settings.crosshair.centerDot
                    ? h('div', { style: { position: 'absolute', left: -2, top: -2, width: 4, height: 4, borderRadius: '50%', background: settings.crosshair.color, boxShadow: settings.crosshair.outline ? '0 0 0 1px #000' : 'none' } })
                    : null
                ),
                h('span', { className: 'absolute bottom-2 right-3 text-[11px] uppercase tracking-[0.08em] text-[#8b98a6]' }, 'Live Preview')
              ),
              h(
                'div',
                { className: 'space-y-2' },
                h('label', { className: 'text-sm text-[#cbd5e1]' }, 'Crosshair Color'),
                h(
                  'div',
                  { className: 'flex items-center gap-2.5' },
                  CROSSHAIR_COLORS.map((hex) =>
                    h('button', {
                      key: hex,
                      type: 'button',
                      'aria-label': `Set crosshair color ${hex}`,
                      onClick: () => updateCrosshair({ color: hex }),
                      className: `w-8 h-8 cursor-pointer border-2 transition-transform ${
                        settings.crosshair.color === hex ? 'border-white scale-110' : 'border-transparent'
                      }`,
                      style: { backgroundColor: hex },
                    })
                  )
                )
              ),
              SliderRow('Length', `${settings.crosshair.length}px`, settings.crosshair.length, 3, 20, 1, (v) => updateCrosshair({ length: v })),
              SliderRow('Thickness', `${settings.crosshair.thickness}px`, settings.crosshair.thickness, 1, 6, 1, (v) => updateCrosshair({ thickness: v })),
              SliderRow('Gap', `${settings.crosshair.gap}px`, settings.crosshair.gap, 0, 18, 1, (v) => updateCrosshair({ gap: v })),
              h(
                'div',
                { className: 'flex items-center gap-6 pt-1' },
                h(
                  'label',
                  { className: 'flex items-center gap-2.5 text-sm text-[#dce4ec] cursor-pointer' },
                  h('input', {
                    type: 'checkbox',
                    checked: settings.crosshair.centerDot,
                    onChange: (e) => updateCrosshair({ centerDot: e.target.checked }),
                    className: 'accent-[#f59e0b] w-4 h-4',
                  }),
                  'Center Dot'
                ),
                h(
                  'label',
                  { className: 'flex items-center gap-2.5 text-sm text-[#dce4ec] cursor-pointer' },
                  h('input', {
                    type: 'checkbox',
                    checked: settings.crosshair.outline,
                    onChange: (e) => updateCrosshair({ outline: e.target.checked }),
                    className: 'accent-[#f59e0b] w-4 h-4',
                  }),
                  'Dark Outline'
                )
              )
            )
          : null,
        tab === 'keybinds'
          ? h(
              'div',
              { className: 'space-y-1.5' },
              h(
                'p',
                { className: 'text-xs text-[#9aa7b4] mb-3' },
                'Click any binding below, then press the key you want to assign. Press Esc to cancel.'
              ),
              Object.keys(DEFAULT_KEYBINDS).map((action) =>
                h(
                  'div',
                  {
                    key: action,
                    className: 'flex items-center justify-between py-2 border-b border-white/5',
                  },
                  h('span', { className: 'text-sm text-[#dce4ec]' }, KEYBIND_LABELS[action] || action),
                  h(
                    'button',
                    {
                      type: 'button',
                      onClick: () => setRebindingAction(action),
                      className: `px-3.5 py-1.5 font-mono-tab text-xs min-w-[100px] border transition-colors cursor-pointer ${
                        rebindingAction === action
                          ? 'border-[#f59e0b] bg-[#f59e0b]/20 text-[#f59e0b]'
                          : 'border-white/15 bg-white/5 text-[#eef2f5] hover:border-white/35'
                      }`,
                    },
                    rebindingAction === action ? 'PRESS KEY…' : formatKeyCode(settings.keybinds[action])
                  )
                )
              )
            )
          : null
      ),
      // Footer
      h(
        'div',
        { className: 'flex items-center justify-between px-6 py-4 border-t border-white/10' },
        h(
          'button',
          {
            type: 'button',
            onClick: () => onChange(structuredClone(DEFAULT_SETTINGS)),
            className: 'px-3 py-2 text-xs font-medium text-[#9aa7b4] hover:text-white transition-colors cursor-pointer',
          },
          'Reset Defaults'
        ),
        h(
          'button',
          {
            type: 'button',
            onClick: onClose,
            className: 'px-5 py-2 text-sm font-semibold bg-[#f59e0b] text-[#0d1116] hover:bg-[#fbbf24] transition-colors cursor-pointer flex items-center gap-2',
          },
          h(Check, { size: 16 }),
          'Done'
        )
      )
    )
  );
}

function SliderRow(label, displayValue, value, min, max, step, onChange) {
  return h(
    'div',
    { className: 'space-y-1.5' },
    h(
      'div',
      { className: 'flex items-center justify-between text-sm' },
      h('span', { className: 'text-[#dce4ec]' }, label),
      h('span', { className: 'font-mono-tab text-xs text-[#f59e0b]' }, displayValue)
    ),
    h('input', {
      type: 'range',
      min,
      max,
      step,
      value,
      onChange: (e) => onChange(Number(e.target.value)),
      className: 'tac-slider',
      'aria-label': label,
    })
  );
}

function TacticalRadar({ radarData }) {
  if (!radarData) return null;
  const W = 136;
  const H = 102;
  const toX = (wx) => ((wx + 36) / 72) * W;
  const toY = (wz) => ((wz + 27) / 54) * H;
  const px = toX(radarData.px);
  const py = toY(radarData.pz);
  const deg = (-radarData.yaw * 180) / Math.PI;

  return h(
    'div',
    { className: 'fixed top-4 left-4 bg-[#10151c]/88 border border-white/15 p-1.5 pointer-events-none' },
    h(
      'svg',
      { width: W, height: H, viewBox: `0 0 ${W} ${H}`, className: 'block bg-[#171f29]' },
      // Subtle lane grid lines
      h('line', { x1: 0, y1: H / 3, x2: W, y2: H / 3, stroke: 'rgba(255,255,255,0.06)', strokeWidth: 1 }),
      h('line', { x1: 0, y1: (H * 2) / 3, x2: W, y2: (H * 2) / 3, stroke: 'rgba(255,255,255,0.06)', strokeWidth: 1 }),
      h('line', { x1: W / 2, y1: 0, x2: W / 2, y2: H, stroke: 'rgba(255,255,255,0.08)', strokeWidth: 1 }),
      // Domination Zones
      radarData.zones.map((z) => {
        const isInactive = z.active === false;
        const fill = isInactive ? 'rgba(255,255,255,0.03)' : z.owner === 'friendly' ? 'rgba(56,189,248,0.28)' : z.owner === 'enemy' ? 'rgba(239,68,68,0.28)' : 'rgba(255,255,255,0.12)';
        const stroke = isInactive ? 'rgba(148,163,184,0.25)' : z.owner === 'friendly' ? '#38bdf8' : z.owner === 'enemy' ? '#ef4444' : '#cbd5e1';
        return h(
          'g',
          { key: z.id, opacity: isInactive ? 0.45 : 1 },
          h('circle', { cx: toX(z.x), cy: toY(z.z), r: 8, fill, stroke, strokeWidth: 1 }),
          h('text', { x: toX(z.x), y: toY(z.z) + 3, fontSize: 8, fill: '#eef2f5', textAnchor: 'middle', fontFamily: 'monospace' }, z.id)
        );
      }),
      // Actors (bots + remote human players)
      radarData.actors.map((a, idx) =>
        h('circle', {
          key: idx,
          cx: toX(a.x),
          cy: toY(a.z),
          r: a.isHuman ? 3.5 : 2.6,
          fill: a.friendly ? (a.isHuman ? '#4ade80' : '#38bdf8') : '#ef4444',
        })
      ),
      // Player direction arrow
      h(
        'g',
        { transform: `translate(${px}, ${py}) rotate(${deg})` },
        h('polygon', { points: '0,-5 4,4 0,2 -4,4', fill: '#f59e0b' })
      )
    )
  );
}

function MultiplayerModal({ mpStatus, mapId, onJoinRoom, onLeaveRoom, onClose }) {
  const [callsign, setCallsign] = useState(() => {
    try {
      return window.localStorage.getItem('frontline_callsign') || 'Operator';
    } catch {
      return 'Operator';
    }
  });
  const [roomCode, setRoomCode] = useState(() => {
    try {
      const urlCode = new URLSearchParams(window.location.search).get('room');
      return (urlCode || 'ALPHA').toUpperCase().slice(0, 8);
    } catch {
      return 'ALPHA';
    }
  });
  const [rooms, setRooms] = useState([]);
  const [roomsError, setRoomsError] = useState(false);
  const [copied, setCopied] = useState(false);

  const fetchRooms = () => {
    fetch('/api/rooms')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        setRoomsError(false);
        setRooms(Array.isArray(d.rooms) ? d.rooms : []);
      })
      .catch(() => {
        setRoomsError(true);
        setRooms([]);
      });
  };

  useEffect(() => {
    fetchRooms();
    const id = window.setInterval(fetchRooms, 4000);
    return () => window.clearInterval(id);
  }, []);

  const handleJoin = (targetCode) => {
    const code = String(targetCode || roomCode || 'ALPHA').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'ALPHA';
    const name = String(callsign || 'Operator').trim().slice(0, 16) || 'Operator';
    try {
      window.localStorage.setItem('frontline_callsign', name);
    } catch {
      // ignore
    }
    setRoomCode(code);
    onJoinRoom(code, name, mapId);
  };

  const handleCopyInvite = () => {
    const code = mpStatus.roomCode || roomCode || 'ALPHA';
    const inviteUrl = new URL(window.location.href);
    inviteUrl.searchParams.set('room', code);
    navigator.clipboard?.writeText(inviteUrl.toString()).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return h(
    'div',
    {
      className: 'fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4 pointer-events-auto',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-label': 'Multiplayer Lobby',
    },
    h(
      'div',
      { className: 'w-full max-w-lg bg-[#12171e] border border-white/15 shadow-2xl flex flex-col' },
      h(
        'div',
        { className: 'flex items-center justify-between px-6 py-4 border-b border-white/10' },
        h('div', { className: 'flex items-center gap-2.5' }, h(Users, { size: 20, className: 'text-[#f59e0b]' }), h('h2', { className: 'font-display text-3xl font-bold tracking-[0.06em]' }, 'Multiplayer')),
        h('button', { type: 'button', onClick: onClose, 'aria-label': 'Close Multiplayer', className: 'p-2 text-[#9aa7b4] hover:text-white cursor-pointer' }, h(X, { size: 20 }))
      ),
      h(
        'div',
        { className: 'p-6 space-y-5' },
        h(
          'div',
          { className: 'grid grid-cols-2 gap-3' },
          h(
            'div',
            { className: 'space-y-1.5' },
            h('label', { className: 'text-xs uppercase tracking-[0.08em] text-[#9aa7b4]' }, 'Callsign'),
            h('input', {
              type: 'text',
              value: callsign,
              maxLength: 16,
              onChange: (e) => setCallsign(e.target.value),
              className: 'w-full px-3 py-2 bg-[#0d1116] border border-white/15 text-sm text-[#eef2f5] focus:border-[#f59e0b] focus:outline-none',
            })
          ),
          h(
            'div',
            { className: 'space-y-1.5' },
            h('label', { className: 'text-xs uppercase tracking-[0.08em] text-[#9aa7b4]' }, 'Room Code'),
            h('input', {
              type: 'text',
              value: roomCode,
              maxLength: 8,
              onChange: (e) => setRoomCode(e.target.value.toUpperCase()),
              className: 'w-full px-3 py-2 bg-[#0d1116] border border-white/15 text-sm font-mono-tab uppercase text-[#eef2f5] focus:border-[#f59e0b] focus:outline-none',
            })
          )
        ),
        mpStatus.connected
          ? h(
              'div',
              { className: 'flex items-center justify-between bg-[#15251d] border border-[#4ade80]/40 px-4 py-3 text-sm' },
              h(
                'div',
                null,
                h('div', { className: 'text-[#4ade80] font-semibold' }, `Connected · Room ${mpStatus.roomCode}`),
                h('div', { className: 'text-xs text-[#cbd5e1] font-mono-tab' }, `${mpStatus.playerCount || 1} player(s) · Team ${mpStatus.team === 'friendly' ? 'Blue' : 'Red'}`)
              ),
              h(
                'div',
                { className: 'flex items-center gap-2' },
                h(
                  'button',
                  { type: 'button', onClick: handleCopyInvite, className: 'px-3 py-1.5 bg-white/10 hover:bg-white/20 text-xs text-[#eef2f5] cursor-pointer flex items-center gap-1.5' },
                  h(Copy, { size: 13 }),
                  copied ? 'Copied' : 'Invite'
                ),
                h(
                  'button',
                  { type: 'button', onClick: onLeaveRoom, className: 'px-3 py-1.5 bg-[#ef4444]/20 hover:bg-[#ef4444]/35 border border-[#ef4444]/50 text-xs text-[#fecaca] cursor-pointer' },
                  'Leave'
                )
              )
            )
          : h(
              'div',
              { className: 'flex items-center gap-2.5' },
              h(
                'button',
                { type: 'button', onClick: () => handleJoin(roomCode), className: 'flex-1 py-2.5 bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0d1116] font-display text-xl font-bold tracking-[0.06em] uppercase cursor-pointer' },
                'Join / Create Room'
              ),
              h(
                'button',
                { type: 'button', onClick: handleCopyInvite, className: 'px-4 py-2.5 bg-white/8 hover:bg-white/15 border border-white/15 text-xs text-[#dce4ec] cursor-pointer flex items-center gap-1.5' },
                h(Copy, { size: 14 }),
                copied ? 'Copied' : 'Copy Link'
              )
            ),
        mpStatus.error ? h('div', { className: 'text-xs text-[#f87171]' }, mpStatus.error) : null,
        h(
          'div',
          { className: 'space-y-2 pt-2 border-t border-white/10' },
          h(
            'div',
            { className: 'flex items-center justify-between text-xs uppercase tracking-[0.08em] text-[#9aa7b4]' },
            h('span', null, 'Active Rooms'),
            h('button', { type: 'button', onClick: fetchRooms, className: 'text-[#f59e0b] hover:underline cursor-pointer normal-case' }, 'Refresh')
          ),
          roomsError
            ? h('div', { className: 'text-xs text-[#f59e0b] py-3' }, 'Room server is currently unreachable. Start the server or refresh to retry.')
            : rooms.length === 0
              ? h('div', { className: 'text-xs text-[#8b98a6] py-3' }, 'No public rooms yet. Enter a code above to start one and share the invite link.')
              : h(
                'div',
                { className: 'space-y-1.5 max-h-36 overflow-y-auto' },
                rooms.map((r) =>
                  h(
                    'div',
                    { key: r.code, className: 'flex items-center justify-between bg-[#0d1116] border border-white/10 px-3 py-2 text-xs' },
                    h('span', { className: 'font-mono-tab font-semibold text-[#eef2f5]' }, r.code),
                    h('span', { className: 'text-[#9aa7b4]' }, r.mapId === 'firing_range' ? 'Range' : 'Cargo Arena'),
                    h('span', { className: 'font-mono-tab text-[#38bdf8]' }, `${r.players}/${r.maxPlayers}`),
                    h(
                      'button',
                      { type: 'button', onClick: () => handleJoin(r.code), className: 'px-2.5 py-1 bg-[#f59e0b]/20 border border-[#f59e0b]/60 text-[#f59e0b] hover:bg-[#f59e0b]/30 cursor-pointer' },
                      'Join'
                    )
                  )
                )
              )
        )
      )
    )
  );
}

export function HUDAndMenus({
  hud,
  settings,
  loadout,
  onSettingsChange,
  onLoadoutChange,
  onSelectMap,
  onSelectGameMode,
  onSelectWeapon,
  onSelectDifficulty,
  onJoinRoom,
  onLeaveRoom,
  onSendChat,
  onDeploy,
  onResume,
  onOpenGunsmith,
  onBackToTitle,
  onToggleMute,
  onPause,
  onResetRangeTelemetry,
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mpOpen, setMpOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState('optic');
  const [chatInput, setChatInput] = useState('');

  const currentWeaponConfig = WEAPONS[hud.weaponId] || WEAPONS.m4a1;
  const currentWeaponAtts = loadout[hud.weaponId] || {};
  const computedStats = computeWeaponStats(hud.weaponId, currentWeaponAtts, settings.fov);
  const baseStats = computeWeaponStats(hud.weaponId, {}, settings.fov);

  const equipAttachment = (slot, attId) => {
    const next = {
      ...loadout,
      [hud.weaponId]: {
        ...currentWeaponAtts,
        [slot]: attId,
      },
    };
    onLoadoutChange(next);
  };

  // --- MAIN MENU (TITLE) ---
  if (hud.mode === 'title') {
    return h(
      'div',
      { className: 'fixed inset-0 z-20 pointer-events-none flex flex-col justify-between' },
      // Measured left-side scrim so title text stays razor crisp while 3D arena gleams on the right
      h('div', {
        className: 'fixed inset-0 pointer-events-none',
        style: {
          background: 'linear-gradient(90deg, rgba(11,15,20,0.92) 0%, rgba(11,15,20,0.68) 38%, rgba(11,15,20,0.12) 72%, rgba(11,15,20,0.22) 100%)',
        },
      }),
      h(
        'div',
        { className: 'relative z-10 p-8 md:p-14 max-w-xl flex flex-col justify-center flex-1 gap-8 pointer-events-auto' },
        BrandLockup(),
        // Map selector
        h(
          'div',
          { className: 'space-y-2.5' },
          h('div', { className: 'text-xs uppercase tracking-[0.12em] text-[#9aa7b4]' }, 'Select Arena'),
          h(
            'div',
            { className: 'grid grid-cols-2 gap-2.5' },
            [
              ['cargo_arena', 'Cargo Arena', '3-Lane Domination · AI Bots'],
              ['firing_range', 'Firing Range', '10m–100m · Live DPS Board'],
            ].map(([id, title, sub]) =>
              h(
                'button',
                {
                  key: id,
                  type: 'button',
                  onClick: () => onSelectMap(id),
                  className: `text-left p-3.5 border transition-colors cursor-pointer ${
                    hud.mapId === id
                      ? 'bg-[#f59e0b]/18 border-[#f59e0b] text-[#eef2f5]'
                      : 'bg-[#12171e]/85 border-white/15 text-[#cbd5e1] hover:border-white/40'
                  }`,
                },
                h('div', { className: 'font-display text-xl font-bold tracking-[0.04em] leading-tight' }, title),
                h('div', { className: 'text-xs text-[#9aa7b4] mt-0.5' }, sub)
              )
            )
          )
        ),
        // Game Mode selector (filtered for selected arena)
        h(
          'div',
          { className: 'space-y-2' },
          h('div', { className: 'text-xs uppercase tracking-[0.12em] text-[#9aa7b4]' }, 'Game Mode'),
          h(
            'div',
            { className: 'flex flex-wrap gap-1.5' },
            getModesForMap(hud.mapId).map((m) =>
              h(
                'button',
                {
                  key: m.id,
                  type: 'button',
                  onClick: () => onSelectGameMode(m.id),
                  className: `px-3 py-1.5 text-xs font-mono-tab uppercase tracking-[0.06em] border transition-colors cursor-pointer whitespace-nowrap ${
                    hud.gameMode === m.id
                      ? 'bg-[#f59e0b]/20 border-[#f59e0b] text-[#f59e0b]'
                      : 'bg-[#12171e]/85 border-white/15 text-[#9aa7b4] hover:text-white'
                  }`,
                },
                m.name
              )
            )
          ),
          h('div', { className: 'text-xs text-[#b8c4d0] leading-snug' }, getModeConfig(hud.gameMode, hud.mapId).description)
        ),
        // Bot Difficulty selector
        h(
          'div',
          { className: 'space-y-2' },
          h('div', { className: 'text-xs uppercase tracking-[0.12em] text-[#9aa7b4]' }, 'Bot Difficulty'),
          h(
            'div',
            { className: 'grid grid-cols-3 gap-2' },
            Object.values(BOT_DIFFICULTIES).map((d) =>
              h(
                'button',
                {
                  key: d.id,
                  type: 'button',
                  onClick: () => onSelectDifficulty(d.id),
                  className: `py-2 text-xs font-mono-tab uppercase tracking-[0.06em] border transition-colors cursor-pointer ${
                    hud.difficulty === d.id
                      ? 'bg-[#f59e0b]/20 border-[#f59e0b] text-[#f59e0b]'
                      : 'bg-[#12171e]/85 border-white/15 text-[#9aa7b4] hover:text-white'
                  }`,
                },
                d.label
              )
            )
          )
        ),
        // Primary Actions
        h(
          'div',
          { className: 'flex flex-wrap items-center gap-2.5' },
          h(
            'button',
            {
              type: 'button',
              'data-start': 'true',
              onClick: () => onDeploy(hud.mapId),
              className: 'px-8 py-3.5 bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0d1116] font-display text-2xl font-bold tracking-[0.08em] uppercase transition-colors cursor-pointer whitespace-nowrap',
            },
            'Deploy'
          ),
          h(
            'button',
            {
              type: 'button',
              onClick: () => setMpOpen(true),
              className: `px-5 py-3.5 border font-display text-xl font-semibold tracking-[0.06em] uppercase transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                hud.mpStatus?.connected
                  ? 'bg-[#15251d] border-[#4ade80] text-[#4ade80]'
                  : 'bg-[#161c24]/92 hover:bg-[#1f2833] border-white/20 text-[#eef2f5]'
              }`,
            },
            h(Users, { size: 17 }),
            hud.mpStatus?.connected ? hud.mpStatus.roomCode : 'Multiplayer'
          ),
          h(
            'button',
            {
              type: 'button',
              onClick: onOpenGunsmith,
              className: 'px-5 py-3.5 bg-[#161c24]/92 hover:bg-[#1f2833] border border-white/20 text-[#eef2f5] font-display text-xl font-semibold tracking-[0.06em] uppercase transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2',
            },
            h(Crosshair, { size: 17 }),
            'Gunsmith'
          ),
          h(
            'button',
            {
              type: 'button',
              onClick: () => setSettingsOpen(true),
              className: 'px-4 py-3.5 bg-[#161c24]/92 hover:bg-[#1f2833] border border-white/20 text-[#cbd5e1] font-display text-xl font-semibold tracking-[0.06em] uppercase transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2',
            },
            h(Settings, { size: 17 }),
            'Settings'
          )
        )
      ),
      // Clean flat bottom control hint
      h(
        'div',
        { className: 'relative z-10 px-8 md:px-14 pb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#b8c4d0] font-mono-tab' },
        h('span', null, 'WASD Move'),
        h('span', { className: 'text-white/30' }, '·'),
        h('span', null, '2× Shift Tac Sprint'),
        h('span', { className: 'text-white/30' }, '·'),
        h('span', null, 'C Slide'),
        h('span', { className: 'text-white/30' }, '·'),
        h('span', null, 'Q / E Lean'),
        h('span', { className: 'text-white/30' }, '·'),
        h('span', null, 'G Grenade'),
        h('span', { className: 'text-white/30' }, '·'),
        h('span', null, 'F Inspect'),
        h('span', { className: 'text-white/30' }, '·'),
        h('span', null, 'B Fire Mode'),
        h('span', { className: 'text-white/30' }, '·'),
        h('span', null, 'Tab Scoreboard')
      ),
      settingsOpen
        ? h(SettingsModal, {
            settings,
            onChange: onSettingsChange,
            onClose: () => setSettingsOpen(false),
          })
        : null,
      mpOpen
        ? h(MultiplayerModal, {
            mpStatus: hud.mpStatus || {},
            mapId: hud.mapId,
            onJoinRoom,
            onLeaveRoom,
            onClose: () => setMpOpen(false),
          })
        : null
    );
  }

  // --- GUNSMITH 3D LOADOUT CUSTOMIZER ---
  if (hud.mode === 'gunsmith') {
    const compat = currentWeaponConfig.compatibleAttachments[activeSlot] || [];
    return h(
      'div',
      { className: 'fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6' },
      // Top Bar
      h(
        'div',
        { className: 'flex items-center justify-between pointer-events-auto' },
        h(
          'div',
          { className: 'flex items-center gap-4' },
          h(
            'button',
            {
              type: 'button',
              onClick: onBackToTitle,
              className: 'px-4 py-2 bg-[#12171e]/92 border border-white/15 text-sm text-[#dce4ec] hover:border-white/40 cursor-pointer',
            },
            'Back'
          ),
          h(
            'div',
            null,
            h('h1', { className: 'font-display text-3xl font-bold tracking-[0.06em] leading-none' }, currentWeaponConfig.name),
            h('div', { className: 'text-xs text-[#9aa7b4] font-mono-tab' }, `${currentWeaponConfig.role} · ${currentWeaponConfig.caliber}`)
          )
        ),
        h(
          'button',
          {
            type: 'button',
            'data-start': 'true',
            onClick: () => onDeploy(hud.mapId),
            className: 'px-7 py-2.5 bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0d1116] font-display text-xl font-bold tracking-[0.08em] uppercase cursor-pointer',
          },
          'Deploy'
        )
      ),
      // Middle Perimeter Flanks (3D turntable center stays 100% open & draggable!)
      h(
        'div',
        { className: 'flex items-center justify-between gap-4 flex-1 py-6' },
        // Left Attachment Slot Picker
        h(
          'div',
          { className: 'w-56 lg:w-72 max-h-[68vh] overflow-y-auto tac-scroll bg-[#10151c]/90 border border-white/12 p-3.5 lg:p-4 space-y-4 pointer-events-auto' },
          h(
            'div',
            { className: 'grid grid-cols-2 gap-1.5' },
            ATTACHMENT_SLOTS.map((slot) =>
              h(
                'button',
                {
                  key: slot,
                  type: 'button',
                  onClick: () => setActiveSlot(slot),
                  className: `px-2.5 py-2 text-xs uppercase tracking-[0.08em] font-medium border cursor-pointer transition-colors ${
                    activeSlot === slot
                      ? 'bg-[#f59e0b]/20 border-[#f59e0b] text-[#f59e0b]'
                      : 'bg-white/5 border-white/10 text-[#9aa7b4] hover:text-white'
                  }`,
                },
                slot
              )
            )
          ),
          h(
            'div',
            { className: 'space-y-2' },
            compat.map((attId) => {
              const att = ATTACHMENTS[attId];
              if (!att) return null;
              const equipped = currentWeaponAtts[activeSlot] === attId;
              return h(
                'button',
                {
                  key: attId,
                  type: 'button',
                  onClick: () => equipAttachment(activeSlot, attId),
                  className: `w-full text-left p-3 border transition-colors cursor-pointer ${
                    equipped
                      ? 'bg-[#f59e0b]/15 border-[#f59e0b] text-[#eef2f5]'
                      : 'bg-[#161c24] border-white/10 text-[#cbd5e1] hover:border-white/30'
                  }`,
                },
                h(
                  'div',
                  { className: 'flex items-center justify-between' },
                  h('span', { className: 'text-sm font-semibold' }, att.name),
                  equipped ? h('span', { className: 'text-[10px] font-mono-tab uppercase text-[#f59e0b]' }, 'Equipped') : null
                ),
                h('p', { className: 'text-xs text-[#9aa7b4] mt-1 leading-snug' }, att.description)
              );
            })
          ),
          // Weapon Finish swatches
          h(
            'div',
            { className: 'pt-3 border-t border-white/10 space-y-2' },
            h('div', { className: 'text-[11px] uppercase tracking-[0.1em] text-[#9aa7b4]' }, 'Weapon Finish'),
            h(
              'div',
              { className: 'grid grid-cols-4 gap-2' },
              FINISH_LIST.map((f) => {
                const active = (currentWeaponAtts.finish || 'factory') === f.id;
                return h(
                  'button',
                  {
                    key: f.id,
                    type: 'button',
                    title: f.name,
                    'aria-label': `Finish ${f.name}`,
                    onClick: () => equipAttachment('finish', f.id),
                    className: `h-8 border-2 transition-transform cursor-pointer ${active ? 'border-[#f59e0b] scale-105' : 'border-white/15 hover:border-white/40'}`,
                    style: { backgroundColor: f.swatch },
                  }
                );
              })
            )
          )
        ),
        // Right Weapon Stats Readout
        h(
          'div',
          { className: 'w-52 lg:w-64 max-h-[68vh] overflow-y-auto tac-scroll bg-[#10151c]/90 border border-white/12 p-3.5 lg:p-4 space-y-3.5 pointer-events-auto' },
          h('div', { className: 'text-xs uppercase tracking-[0.1em] text-[#9aa7b4] border-b border-white/10 pb-2' }, 'Weapon Specs'),
          h(StatBar, {
            label: 'Head / Torso / Limb',
            value: computedStats.damage.torso,
            max: 110,
            displayValue: `${computedStats.damage.head}/${computedStats.damage.torso}/${computedStats.damage.limbs}`,
            highlight: computedStats.damage.torso !== baseStats.damage.torso,
            deltaText:
              computedStats.damage.torso !== baseStats.damage.torso
                ? `${computedStats.damage.torso > baseStats.damage.torso ? '+' : ''}${computedStats.damage.torso - baseStats.damage.torso}`
                : null,
            deltaTone: computedStats.damage.torso > baseStats.damage.torso ? 'good' : 'bad',
          }),
          h(StatBar, {
            label: 'Fire Rate',
            value: computedStats.rpm,
            max: 1000,
            displayValue: `${computedStats.rpm} RPM`,
          }),
          h(StatBar, {
            label: 'Muzzle Velocity',
            value: computedStats.muzzleVelocity,
            max: 1200,
            displayValue: `${computedStats.muzzleVelocity} m/s`,
            highlight: computedStats.muzzleVelocity !== baseStats.muzzleVelocity,
            deltaText:
              computedStats.muzzleVelocity !== baseStats.muzzleVelocity
                ? `${computedStats.muzzleVelocity > baseStats.muzzleVelocity ? '+' : ''}${computedStats.muzzleVelocity - baseStats.muzzleVelocity}`
                : null,
            deltaTone: computedStats.muzzleVelocity > baseStats.muzzleVelocity ? 'good' : 'bad',
          }),
          h(StatBar, {
            label: 'Magazine',
            value: computedStats.magSize,
            max: 60,
            displayValue: `${computedStats.magSize} rds`,
            highlight: computedStats.magSize !== baseStats.magSize,
            deltaText:
              computedStats.magSize !== baseStats.magSize
                ? `${computedStats.magSize > baseStats.magSize ? '+' : ''}${computedStats.magSize - baseStats.magSize}`
                : null,
            deltaTone: computedStats.magSize > baseStats.magSize ? 'good' : 'bad',
          }),
          h(StatBar, {
            label: 'ADS Speed',
            value: Math.max(0.1, 0.55 - computedStats.adsTime),
            max: 0.48,
            displayValue: `${Math.round(computedStats.adsTime * 1000)} ms`,
            highlight: computedStats.adsTime !== baseStats.adsTime,
            deltaText:
              Math.round((computedStats.adsTime - baseStats.adsTime) * 1000) !== 0
                ? `${computedStats.adsTime > baseStats.adsTime ? '+' : ''}${Math.round((computedStats.adsTime - baseStats.adsTime) * 1000)}ms`
                : null,
            deltaTone: computedStats.adsTime < baseStats.adsTime ? 'good' : 'bad',
          }),
          h(StatBar, {
            label: 'Reload Time',
            value: Math.max(0.2, 4.0 - computedStats.reloadTime),
            max: 3.0,
            displayValue: `${computedStats.reloadTime}s`,
            highlight: computedStats.reloadTime !== baseStats.reloadTime,
            deltaText:
              Math.abs(computedStats.reloadTime - baseStats.reloadTime) >= 0.01
                ? `${computedStats.reloadTime > baseStats.reloadTime ? '+' : ''}${(computedStats.reloadTime - baseStats.reloadTime).toFixed(2)}s`
                : null,
            deltaTone: computedStats.reloadTime < baseStats.reloadTime ? 'good' : 'bad',
          }),
          h(
            'div',
            { className: 'pt-2 border-t border-white/10 text-[11px] font-mono-tab text-[#9aa7b4] flex flex-wrap gap-2' },
            computedStats.suppressed ? h('span', { className: 'text-[#38bdf8]' }, 'SUPPRESSED') : null,
            computedStats.laser ? h('span', { className: 'text-[#4ade80]' }, 'LASER ACTIVE') : null,
            !computedStats.suppressed && !computedStats.laser ? h('span', null, 'DRAG CENTER TO INSPECT') : null
          )
        )
      ),
      // Bottom Weapon Selector Strip
      h(
        'div',
        { className: 'flex items-center justify-center gap-2 pointer-events-auto' },
        WEAPON_LIST.map((w) =>
          h(
            'button',
            {
              key: w.id,
              type: 'button',
              onClick: () => onSelectWeapon(w.id),
              className: `px-5 py-2.5 border transition-colors cursor-pointer flex items-baseline gap-2.5 ${
                hud.weaponId === w.id
                  ? 'bg-[#f59e0b]/20 border-[#f59e0b] text-[#eef2f5]'
                  : 'bg-[#10151c]/90 border-white/12 text-[#9aa7b4] hover:text-white'
              }`,
            },
            h('span', { className: 'font-mono-tab text-[11px] text-[#f59e0b]' }, w.slotIndex),
            h('span', { className: 'font-display text-xl font-bold tracking-[0.05em]' }, w.name)
          )
        )
      )
    );
  }

  // --- PLAYING / PAUSED / GAME OVER HUD ---
  return h(
    'div',
    { className: 'fixed inset-0 z-20 pointer-events-none select-none' },
    // Critical low HP vignette
    hud.hp < 40 && hud.alive && hud.mode === 'playing'
      ? h('div', {
          className: 'fixed inset-0 pointer-events-none',
          style: {
            background: `radial-gradient(circle at center, transparent 48%, rgba(220,38,38,${0.48 * (1 - hud.hp / 40)}) 100%)`,
          },
        })
      : null,

    // Directional damage arc indicators
    hud.damageIndicators.map((ind) =>
      h(
        'div',
        {
          key: ind.id,
          className: 'fixed left-1/2 top-1/2 pointer-events-none z-25',
          style: {
            width: 0,
            height: 0,
            transform: `rotate(${ind.angle}rad)`,
            opacity: Math.min(1, ind.timer * 1.4),
          },
        },
        h('div', {
          style: {
            position: 'absolute',
            left: '-24px',
            top: '-105px',
            width: '48px',
            height: '8px',
            borderRadius: '4px',
            background: 'rgba(239,68,68,0.9)',
            boxShadow: '0 0 12px rgba(239,68,68,0.75)',
          },
        })
      )
    ),

    // Top-Left Tactical Radar & compact Multiplayer Chat
    hud.mode === 'playing' && hud.radarData
      ? h(TacticalRadar, { radarData: hud.radarData })
      : null,
    hud.mode === 'playing' && hud.mpStatus?.connected
      ? h(
          'div',
          { className: 'fixed left-4 top-[134px] w-[196px] bg-[#10151c]/82 border border-white/12 p-2 space-y-1.5 pointer-events-auto' },
          h('div', { className: 'text-[10px] font-mono-tab uppercase text-[#4ade80] flex items-center justify-between' },
            h('span', null, `MP · ${hud.mpStatus.roomCode}`),
            h('span', null, `${hud.mpStatus.playerCount || 1} online`)
          ),
          h(
            'div',
            { className: 'max-h-20 overflow-y-auto space-y-0.5 text-[11px] font-mono-tab' },
            (hud.mpStatus.chat || []).slice(-4).map((m) =>
              h(
                'div',
                { key: m.id, className: m.system ? 'text-[#94a3b8] italic' : 'text-[#eef2f5]' },
                m.system ? m.text : `${m.name}: ${m.text}`
              )
            )
          ),
          h(
            'form',
            {
              className: 'flex items-center gap-1',
              onSubmit: (e) => {
                e.preventDefault();
                if (chatInput.trim()) {
                  onSendChat(chatInput);
                  setChatInput('');
                }
              },
            },
            h('input', {
              type: 'text',
              value: chatInput,
              onChange: (e) => setChatInput(e.target.value),
              placeholder: 'Chat…',
              className: 'flex-1 min-w-0 px-1.5 py-0.5 bg-[#0b0f14] border border-white/15 text-[11px] text-[#eef2f5] focus:outline-none focus:border-[#f59e0b]',
            }),
            h('button', { type: 'submit', className: 'p-1 bg-[#f59e0b] text-[#0d1116] cursor-pointer', 'aria-label': 'Send chat' }, h(Send, { size: 11 }))
          )
        )
      : null,

    // Floating Damage Numbers (world-projected)
    hud.mode === 'playing' && Array.isArray(hud.damageNumbers)
      ? hud.damageNumbers.map((dn) =>
          h(
            'div',
            {
              key: dn.id,
              className: 'fixed pointer-events-none font-mono-tab font-bold text-sm -translate-x-1/2 -translate-y-1/2 z-28',
              style: {
                left: `${dn.x}%`,
                top: `${dn.y}%`,
                color: dn.color,
                opacity: dn.alpha,
                textShadow: '0 1px 4px rgba(0,0,0,0.9)',
              },
            },
            dn.text
          )
        )
      : null,

    // Killstreak Banner
    hud.mode === 'playing' && hud.killstreakBanner
      ? h(
          'div',
          { className: 'fixed top-28 left-1/2 -translate-x-1/2 pointer-events-none z-30 text-center' },
          h(
            'div',
            { className: 'font-display text-4xl font-bold tracking-[0.12em] text-[#f59e0b]', style: { textShadow: '0 2px 12px rgba(0,0,0,0.85)' } },
            hud.killstreakBanner.label
          )
        )
      : null,

    // Top-Center Domination Status Bar or Firing Range Control Bar
    hud.mapId === 'cargo_arena'
      ? h(
          'div',
          { className: 'fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2' },
          h(
            'div',
            { className: 'flex items-center gap-4 bg-[#10151c]/88 border border-white/12 px-4 py-2' },
            // Friendly Score
            h(
              'div',
              { className: 'flex items-center gap-2.5' },
              h('span', { className: 'font-mono-tab text-xl font-bold text-[#38bdf8] min-w-[34px] text-right' }, hud.scores.friendly),
              h(
                'div',
                { className: 'w-24 h-2 bg-white/10 overflow-hidden' },
                h('div', {
                  className: 'h-full bg-[#38bdf8] transition-all duration-200',
                  style: { width: `${(hud.scores.friendly / hud.ticketLimit) * 100}%` },
                })
              )
            ),
            // Zone Indicators A B C
            h(
              'div',
              { className: 'flex items-center gap-2 px-1' },
              hud.zones.map((z) => {
                const inactive = z.active === false;
                const bg = inactive
                  ? 'border-white/10 text-white/25 bg-white/[0.02]'
                  : z.contested
                    ? 'border-[#f59e0b] text-[#f59e0b] bg-[#f59e0b]/20'
                    : z.owner === 'friendly'
                      ? 'border-[#38bdf8] text-[#38bdf8] bg-[#38bdf8]/20'
                      : z.owner === 'enemy'
                        ? 'border-[#ef4444] text-[#ef4444] bg-[#ef4444]/20'
                        : 'border-white/25 text-[#cbd5e1] bg-white/5';
                return h(
                  'div',
                  {
                    key: z.id,
                    className: `w-8 h-8 flex items-center justify-center border font-display text-lg font-bold ${bg}`,
                  },
                  z.id
                );
              })
            ),
            // Enemy Score
            h(
              'div',
              { className: 'flex items-center gap-2.5' },
              h(
                'div',
                { className: 'w-24 h-2 bg-white/10 overflow-hidden' },
                h('div', {
                  className: 'h-full bg-[#ef4444] transition-all duration-200 ml-auto',
                  style: { width: `${(hud.scores.enemy / Math.max(1, hud.ticketLimit)) * 100}%` },
                })
              ),
              h('span', { className: 'font-mono-tab text-xl font-bold text-[#ef4444] min-w-[34px]' }, hud.scores.enemy)
            )
          ),
          hud.gameMode && hud.gameMode !== 'domination'
            ? h(
                'div',
                { className: 'bg-[#10151c]/88 border border-[#f59e0b]/45 px-3 py-0.5 text-[11px] font-mono-tab uppercase tracking-[0.08em] text-[#f59e0b]' },
                hud.gameMode === 'hotzone'
                  ? `HOT ZONE · SHIFT ${hud.hotZoneTimer ?? 0}s`
                  : hud.gameMode === 'roulette'
                    ? `ROULETTE · SWAP ${hud.rouletteTimer ?? 0}s`
                    : hud.gameMode === 'ricochet'
                      ? 'SLIDE & RICOCHET · +45% BOUNCE DMG'
                      : 'ONE IN CHAMBER · HIT REFUNDS AMMO'
              )
            : null
        )
      : hud.gameMode === 'gauntlet' && hud.gauntlet
        ? h(
            'div',
            { className: 'fixed top-4 left-1/2 -translate-x-1/2 flex items-center gap-3.5 bg-[#10151c]/90 border border-[#f59e0b]/60 px-4 py-2 pointer-events-auto' },
            h('span', { className: 'font-display text-lg font-bold tracking-[0.06em] text-[#f59e0b]' }, 'GAUNTLET'),
            h('span', { className: 'font-mono-tab text-sm font-bold text-[#eef2f5]' }, `${Math.ceil(hud.gauntlet.timeLeft)}s`),
            h('span', { className: 'text-white/25' }, '·'),
            h('span', { className: 'font-mono-tab text-xs text-[#38bdf8]' }, `x${hud.gauntlet.multiplier}`),
            h('span', { className: 'font-mono-tab text-sm font-bold text-[#4ade80]' }, `${hud.gauntlet.score.toLocaleString()} PTS`),
            h(
              'button',
              {
                type: 'button',
                tabIndex: -1,
                onClick: (e) => {
                  e.currentTarget.blur();
                  onResetRangeTelemetry();
                },
                className: 'ml-1 px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/20 text-[#eef2f5] cursor-pointer flex items-center gap-1',
              },
              h(RotateCcw, { size: 12 }),
              'Reset'
            )
          )
        : h(
            'div',
            { className: 'fixed top-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-[#10151c]/88 border border-white/12 px-4 py-2 pointer-events-auto' },
            h('span', { className: 'font-display text-lg font-bold tracking-[0.06em]' }, 'FIRING RANGE'),
            h('span', { className: 'text-white/25' }, '·'),
            h(
              'span',
              { className: 'font-mono-tab text-xs text-[#cbd5e1]' },
              `HITS ${hud.playerStats.hits}/${hud.playerStats.shots}`
            ),
            h(
              'button',
              {
                type: 'button',
                tabIndex: -1,
                onClick: (e) => {
                  e.currentTarget.blur();
                  onResetRangeTelemetry();
                },
                className: 'ml-2 px-2.5 py-1 text-xs font-medium bg-white/10 hover:bg-white/20 text-[#eef2f5] cursor-pointer flex items-center gap-1',
              },
              h(RotateCcw, { size: 12 }),
              'Reset'
            )
          ),

    // Top-Right Utility Icons + Killfeed
    h(
      'div',
      { className: 'fixed top-4 right-4 flex flex-col items-end gap-2.5' },
      h(
        'div',
        { className: 'flex items-center gap-1.5 pointer-events-auto' },
        h(
          'button',
          {
            type: 'button',
            tabIndex: -1,
            'aria-label': hud.muted ? 'Unmute Audio' : 'Mute Audio',
            onClick: (e) => {
              e.currentTarget.blur();
              onToggleMute();
            },
            className: 'w-9 h-9 bg-[#10151c]/88 border border-white/12 hover:border-white/35 flex items-center justify-center text-[#dce4ec] cursor-pointer',
          },
          hud.muted ? h(VolumeX, { size: 16 }) : h(Volume2, { size: 16 })
        ),
        h(
          'button',
          {
            type: 'button',
            tabIndex: -1,
            'aria-label': 'Pause Game',
            onClick: (e) => {
              e.currentTarget.blur();
              onPause();
            },
            className: 'w-9 h-9 bg-[#10151c]/88 border border-white/12 hover:border-white/35 flex items-center justify-center text-[#dce4ec] cursor-pointer',
          },
          h(Pause, { size: 16 })
        )
      ),
      // Killfeed
      h(
        'div',
        { className: 'flex flex-col items-end gap-1' },
        hud.killfeed.map((item) =>
          h(
            'div',
            {
              key: item.id,
              className: 'bg-[#10151c]/85 border border-white/10 px-2.5 py-1 text-xs font-mono-tab flex items-center gap-2',
            },
            h('span', { className: item.isPlayerKiller ? 'text-[#f59e0b] font-semibold' : 'text-[#38bdf8]' }, item.killer),
            h('span', { className: 'text-[#8b98a6]' }, `[${item.weapon}${item.headshot ? ' HS' : ''}]`),
            h('span', { className: 'text-[#ef4444]' }, item.victim)
          )
        )
      )
    ),

    // Center Crosshair, ACOG Scope & Hitmarker
    hud.mode === 'playing' && hud.alive
      ? hud.showAcogOverlay
        ? h(AcogScopeOverlay)
        : h(DynamicCrosshair, { settings, gapPx: hud.crosshairGapPx, adsProgress: hud.adsProgress })
      : null,
    hud.mode === 'playing' ? h(HitmarkerOverlay, { hitmarker: hud.hitmarker }) : null,

    // Click to Deploy / Pointer Lock resume notice (anchored cleanly below top bar, keeping center reticle open)
    hud.mode === 'playing' && !hud.pointerLocked
      ? h(
          'div',
          { className: 'fixed top-20 left-1/2 -translate-x-1/2 pointer-events-none z-25' },
          h(
            'div',
            { className: 'bg-[#0e1319]/92 border border-[#f59e0b]/70 px-6 py-2.5 text-center shadow-2xl whitespace-nowrap' },
            h('div', { className: 'font-display text-2xl font-bold tracking-[0.06em] text-[#eef2f5]' }, 'Click Canvas to Lock Aim'),
            h('div', { className: 'text-[11px] font-mono-tab text-[#9aa7b4]' }, 'Esc pauses · WASD moves')
          )
        )
      : null,

    // Respawn Timer Overlay
    hud.mode === 'playing' && !hud.alive
      ? h(
          'div',
          { className: 'fixed inset-0 flex items-center justify-center bg-black/45 pointer-events-none z-25' },
          h(
            'div',
            { className: 'text-center' },
            h('div', { className: 'font-display text-4xl font-bold text-[#ef4444] tracking-[0.08em]' }, 'ELIMINATED'),
            h('div', { className: 'font-mono-tab text-sm text-[#eef2f5] mt-1' }, `Respawning in ${hud.respawnTimer}s`)
          )
        )
      : null,

    // Bottom-Left Health & Tactical Stance
    h(
      'div',
      { className: 'fixed bottom-5 left-5 bg-[#10151c]/88 border border-white/12 px-4 py-3 min-w-[210px]' },
      h(
        'div',
        { className: 'flex items-baseline justify-between mb-1.5' },
        h('span', { className: 'text-[11px] uppercase tracking-[0.1em] text-[#8b98a6]' }, 'Vitality'),
        h(
          'span',
          { className: `font-mono-tab text-3xl font-bold leading-none ${hud.hp < 35 ? 'text-[#ef4444]' : 'text-[#eef2f5]'}` },
          hud.hp
        )
      ),
      h(
        'div',
        { className: 'h-2 w-full bg-white/12 overflow-hidden' },
        h('div', {
          className: `h-full transition-all duration-150 ${hud.hp < 35 ? 'bg-[#ef4444]' : 'bg-[#eef2f5]'}`,
          style: { width: `${(hud.hp / hud.maxHp) * 100}%` },
        })
      ),
      h(
        'div',
        { className: 'flex items-center justify-between mt-2 text-[11px] font-mono-tab text-[#9aa7b4]' },
        h('span', { className: hud.stance === 'SLIDE' || hud.stance === 'TAC SPRINT' ? 'text-[#f59e0b]' : '' }, hud.stance),
        h(
          'span',
          null,
          hud.leanAmount < -0.2 ? 'LEAN L' : hud.leanAmount > 0.2 ? 'LEAN R' : 'LEVEL'
        )
      )
    ),

    // Bottom-Right Weapon Ammo & Fire Mode
    h(
      'div',
      { className: 'fixed bottom-5 right-5 bg-[#10151c]/88 border border-white/12 px-4 py-3 min-w-[228px] text-right' },
      h(
        'div',
        { className: 'flex items-baseline justify-end gap-2' },
        h(
          'span',
          { className: `font-mono-tab text-4xl font-bold leading-none ${hud.ammo <= 5 ? 'text-[#f59e0b]' : 'text-[#eef2f5]'}` },
          hud.ammo
        ),
        h('span', { className: 'font-mono-tab text-base text-[#8b98a6]' }, `/ ${hud.reserve}`)
      ),
      hud.reloading
        ? h(
            'div',
            { className: 'h-1 w-full bg-white/15 mt-2 overflow-hidden' },
            h('div', {
              className: 'h-full bg-[#f59e0b]',
              style: { width: `${Math.min(100, hud.reloadProgress * 100)}%` },
            })
          )
        : null,
      h(
        'div',
        { className: 'flex items-center justify-between mt-2 pt-1.5 border-t border-white/10 text-xs font-mono-tab' },
        h('span', { className: 'text-[#f59e0b] font-semibold' }, hud.fireMode),
        h(
          'span',
          { className: hud.grenades > 0 ? 'text-[#4ade80]' : 'text-[#8b98a6]' },
          `G:${hud.grenades ?? 2}`
        ),
        h('span', { className: 'font-display text-lg font-bold tracking-[0.04em] text-[#eef2f5] leading-none' }, hud.weaponName)
      ),
      h(
        'div',
        { className: 'flex items-center justify-end gap-2 mt-1.5 text-[10px] font-mono-tab text-[#8b98a6]' },
        WEAPON_LIST.map((w) =>
          h(
            'span',
            {
              key: w.id,
              className: hud.weaponId === w.id ? 'text-[#eef2f5] underline underline-offset-2' : 'opacity-60',
            },
            `${w.slotIndex}:${w.name}`
          )
        )
      )
    ),

    // Tab Scoreboard during gameplay
    hud.mode === 'playing' && hud.scoreboard
      ? h(
          'div',
          { className: 'fixed inset-0 z-35 flex items-center justify-center bg-black/50 p-4' },
          h(ScoreboardTable, { rows: hud.scoreboard, scores: hud.scores, mapId: hud.mapId })
        )
      : null,

    // Pause Modal
    hud.mode === 'paused'
      ? h(
          'div',
          { className: 'fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4 pointer-events-auto' },
          h(
            'div',
            { className: 'w-full max-w-sm bg-[#12171e] border border-white/15 p-6 space-y-5 shadow-2xl' },
            h('h2', { className: 'font-display text-4xl font-bold tracking-[0.06em] text-center' }, 'PAUSED'),
            h(
              'div',
              { className: 'flex flex-col gap-2.5' },
              h(
                'button',
                {
                  type: 'button',
                  onClick: onResume,
                  className: 'w-full py-3 bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0d1116] font-display text-xl font-bold tracking-[0.08em] uppercase cursor-pointer',
                },
                'Resume'
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: () => setSettingsOpen(true),
                  className: 'w-full py-2.5 bg-white/8 hover:bg-white/15 border border-white/12 text-sm font-medium text-[#eef2f5] cursor-pointer',
                },
                'Settings'
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: onOpenGunsmith,
                  className: 'w-full py-2.5 bg-white/8 hover:bg-white/15 border border-white/12 text-sm font-medium text-[#eef2f5] cursor-pointer',
                },
                'Loadout Gunsmith'
              ),
              h(
                'button',
                {
                  type: 'button',
                  onClick: onBackToTitle,
                  className: 'w-full py-2.5 bg-transparent hover:bg-white/8 border border-white/12 text-sm font-medium text-[#9aa7b4] hover:text-white cursor-pointer',
                },
                'Main Menu'
              )
            )
          )
        )
      : null,

    // Match End (Victory / Defeat) Modal
    hud.mode === 'gameover'
      ? h(
          'div',
          { className: 'fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-black/75 p-4 pointer-events-auto' },
          h(
            'div',
            { className: 'text-center' },
            h(
              'h2',
              {
                className: `font-display text-6xl font-bold tracking-[0.08em] ${
                  hud.gameMode === 'gauntlet'
                    ? 'text-[#f59e0b]'
                    : hud.matchResult === 'victory'
                      ? 'text-[#38bdf8]'
                      : 'text-[#ef4444]'
                }`,
              },
              hud.gameMode === 'gauntlet'
                ? 'RUN COMPLETE'
                : hud.matchResult === 'victory'
                  ? 'VICTORY'
                  : 'DEFEAT'
            ),
            h(
              'div',
              { className: 'font-mono-tab text-sm text-[#cbd5e1] mt-1' },
              hud.gameMode === 'gauntlet' && hud.gauntlet
                ? `Score ${hud.gauntlet.score.toLocaleString()} · Best Streak ${hud.gauntlet.bestStreak} · Headshots ${hud.playerStats.headshots} · Acc ${hud.playerStats.shots ? Math.round((hud.playerStats.hits / hud.playerStats.shots) * 100) : 0}%`
                : `K/D ${hud.playerStats.kills}/${hud.playerStats.deaths} · Captures ${hud.playerStats.captures} · Headshots ${hud.playerStats.headshots}`
            )
          ),
          hud.gameMode !== 'gauntlet' && hud.scoreboard
            ? h(ScoreboardTable, { rows: hud.scoreboard, scores: hud.scores, mapId: hud.mapId })
            : null,
          h(
            'div',
            { className: 'flex items-center gap-3' },
            h(
              'button',
              {
                type: 'button',
                'data-start': 'true',
                onClick: () => onDeploy(hud.mapId),
                className: 'px-8 py-3 bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0d1116] font-display text-2xl font-bold tracking-[0.08em] uppercase cursor-pointer',
              },
              'Play Again'
            ),
            h(
              'button',
              {
                type: 'button',
                onClick: onBackToTitle,
                className: 'px-6 py-3 bg-[#161c24] hover:bg-[#1f2833] border border-white/20 font-display text-xl font-semibold tracking-[0.06em] uppercase cursor-pointer',
              },
              'Main Menu'
            )
          )
        )
      : null,

    settingsOpen
      ? h(SettingsModal, {
          settings,
          onChange: onSettingsChange,
          onClose: () => setSettingsOpen(false),
        })
      : null
  );
}
