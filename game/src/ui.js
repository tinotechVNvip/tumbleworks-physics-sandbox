// Tumbleworks interface: wires the toolbar, scene and mission buttons,
// gravity controls and the stats readout to the game controller.

import { TOOLS } from './tools.js';
import { SCENE_LIST } from './scenes.js';
import { MISSIONS } from './missions.js';
import { MATERIALS } from './materials.js';

export function collectElements() {
  const $ = (id) => document.getElementById(id);
  return {
    canvas: $('game-canvas'),
    toolBar: $('tool-bar'),
    shapeSelect: $('shape-select'),
    materialSelect: $('material-select'),
    linkSelect: $('link-select'),
    sceneBar: $('scene-bar'),
    missionBar: $('mission-bar'),
    missionStatus: $('mission-status'),
    missionFill: $('mission-fill'),
    gravitySlider: $('gravity-slider'),
    gravityLabel: $('gravity-label'),
    bodiesStat: $('stat-bodies'),
    fpsStat: $('stat-fps'),
    toolHint: $('tool-hint'),
    pauseBtn: $('pause-btn'),
    slowBtn: $('slow-btn'),
    undoBtn: $('undo-btn'),
    soundBtn: $('sound-btn'),
    clearBtn: $('clear-btn'),
  };
}

export function buildToolbar(els, handlers) {
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn';
    btn.dataset.tool = t.id;
    btn.textContent = t.title;
    btn.title = t.hint;
    btn.addEventListener('click', () => handlers.onTool(t.id));
    els.toolBar.appendChild(btn);
  }
  const shapes = [
    ['box', 'Box'],
    ['ball', 'Ball'],
    ['triangle', 'Triangle'],
    ['plank', 'Plank'],
  ];
  for (const [value, label] of shapes) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    els.shapeSelect.appendChild(opt);
  }
  for (const [key, m] of Object.entries(MATERIALS)) {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = m.name;
    els.materialSelect.appendChild(opt);
  }
  for (const [value, label] of [['rope', 'Rope'], ['rod', 'Rod'], ['spring', 'Spring']]) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    els.linkSelect.appendChild(opt);
  }
  for (const s of SCENE_LIST) {
    const btn = document.createElement('button');
    btn.className = 'scene-btn';
    btn.textContent = s.title;
    btn.addEventListener('click', () => handlers.onScene(s.id));
    els.sceneBar.appendChild(btn);
  }
  for (const m of MISSIONS) {
    const btn = document.createElement('button');
    btn.className = 'mission-btn';
    btn.textContent = m.title;
    btn.title = m.desc;
    btn.addEventListener('click', () => handlers.onMission(m.id));
    els.missionBar.appendChild(btn);
  }
  els.shapeSelect.addEventListener('change', () => handlers.onShape(els.shapeSelect.value));
  els.materialSelect.addEventListener('change', () => handlers.onMaterial(els.materialSelect.value));
  els.linkSelect.addEventListener('change', () => handlers.onLinkKind(els.linkSelect.value));
  els.gravitySlider.addEventListener('input', () => {
    handlers.onGravityScale(parseFloat(els.gravitySlider.value));
  });
  for (const dir of ['down', 'up', 'left', 'right']) {
    const btn = document.getElementById(`grav-${dir}`);
    if (btn) btn.addEventListener('click', () => handlers.onGravityDir(dir));
  }
  for (const preset of ['earth', 'moon', 'jupiter', 'space']) {
    const btn = document.getElementById(`preset-${preset}`);
    if (btn) btn.addEventListener('click', () => handlers.onPreset(preset));
  }
  els.pauseBtn.addEventListener('click', () => handlers.onPause());
  els.slowBtn.addEventListener('click', () => handlers.onSlowMo());
  els.undoBtn.addEventListener('click', () => handlers.onUndo());
  els.soundBtn.addEventListener('click', () => handlers.onSound());
  els.clearBtn.addEventListener('click', () => handlers.onClear());
}

export function markActiveTool(els, toolId) {
  for (const btn of els.toolBar.querySelectorAll('.tool-btn')) {
    btn.classList.toggle('active', btn.dataset.tool === toolId);
  }
  const t = TOOLS.find((x) => x.id === toolId);
  els.toolHint.textContent = t ? `${t.title} — ${t.hint}` : '';
}

export function updateStats(els, bodyCount, fps, gravityLabel) {
  els.bodiesStat.textContent = `Parts: ${bodyCount}`;
  els.fpsStat.textContent = `FPS: ${fps}`;
  els.gravityLabel.textContent = gravityLabel;
}

export function updateMissionHud(els, text, progress) {
  els.missionStatus.textContent = text;
  els.missionFill.style.width = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`;
  els.missionFill.classList.toggle('done', progress >= 1);
}

export function setPaused(els, paused) {
  els.pauseBtn.textContent = paused ? '▶ Resume' : '⏸ Pause';
  els.pauseBtn.classList.toggle('active', paused);
}

export function setSlowMo(els, slow) {
  els.slowBtn.classList.toggle('active', slow);
}

export function setSound(els, enabled) {
  els.soundBtn.textContent = enabled ? '🔊 Sound' : '🔇 Muted';
}
