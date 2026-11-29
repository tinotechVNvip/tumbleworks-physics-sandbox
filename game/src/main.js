// Tumbleworks main controller: boots the world, runs the fixed-step loop,
// wires input and gravity, drives the car, and owns undo snapshots.

import { World, Body, makeRng, boxVerts, circleVerts, triangleVerts, plankVerts } from './physics.js';
import { loadScene, GROUND_Y } from './scenes.js';
import { Renderer } from './render.js';
import { Particles } from './particles.js';
import { SoundBank } from './audio.js';
import { ToolController } from './tools.js';
import { MissionManager } from './missions.js';
import { collectElements, buildToolbar, markActiveTool, updateStats, updateMissionHud, setPaused, setSlowMo, setSound } from './ui.js';
import { setupShot, isShotMode } from './shots.js';

const GRAVITY_BASE = 980;
const STEP = 1 / 60;

export class Game {
  constructor() {
    this.world = new World();
    this.particles = new Particles();
    this.sound = new SoundBank();
    this.tools = new ToolController(this.world, this.particles, this.sound);
    this.missions = new MissionManager(this.world);
    this.els = collectElements();
    this.renderer = new Renderer(this.els.canvas);
    this.zones = [];
    this.sceneCar = null;
    this.sceneInfo = null;
    this.paused = false;
    this.slowMo = false;
    this.gravityScale = 1;
    this.gravityDir = 'down';
    this.undoStack = [];
    this.keys = new Set();
    this.fps = 60;
    this.frameCount = 0;
    this.lastFpsTime = performance.now();
    this.lastImpactSound = 0;
    this.shotMode = isShotMode();
    this.world.onImpact = (a, b, speed, point) => this.handleImpact(a, b, speed, point);
    this.world.onShatter = (body, point) => this.handleShatter(body, point);
    this.missions.onWin = (m) => {
      this.sound.win();
      this.particles.confetti(640, 300, 110);
    };
  }

  setZones(zones) {
    this.zones = zones;
  }

  applyGravity() {
    const s = GRAVITY_BASE * this.gravityScale;
    const dirs = {
      down: { x: 0, y: s },
      up: { x: 0, y: -s },
      left: { x: -s, y: 0 },
      right: { x: s, y: 0 },
    };
    this.world.gravity = dirs[this.gravityDir];
  }

  gravityLabel() {
    const names = { down: '↓', up: '↑', left: '←', right: '→' };
    return `${this.gravityScale.toFixed(1)} G ${names[this.gravityDir]}`;
  }

  loadSceneById(id) {
    this.pushUndo();
    this.missions.stop();
    this.sceneInfo = loadScene(this.world, id);
    this.sceneCar = this.sceneInfo.car || null;
    const zones = [];
    if (this.sceneInfo.finish) zones.push({ zone: this.sceneInfo.finish, color: 'rgb(46,160,67)', label: 'FINISH' });
    if (this.sceneInfo.goal) zones.push({ zone: this.sceneInfo.goal, color: 'rgb(46,160,67)', label: 'GOAL' });
    this.setZones(zones);
    this.tools.cancelPending();
    this.updateMissionHud();
  }

  startMission(id) {
    this.pushUndo();
    const m = this.missions.start(id);
    this.sceneCar = null;
    const zones = [];
    if (m && m.zone) zones.push({ zone: m.zone, color: 'rgb(46,160,67)', label: m.zone.label });
    this.setZones(zones);
    this.tools.cancelPending();
    this.updateMissionHud();
  }

  updateMissionHud() {
    const m = this.missions.active;
    if (!m) {
      updateMissionHud(this.els, 'Free play — pick a mission or build anything.', 0);
      return;
    }
    updateMissionHud(this.els, this.missions.statusText(), m.progress);
  }

  handleImpact(a, b, speed, point) {
    const now = performance.now();
    if (speed > 140 && now - this.lastImpactSound > 90) {
      this.lastImpactSound = now;
      this.sound.thud(speed);
      if (point) this.particles.dust(point.x, point.y, 4, 40);
    }
  }

  handleShatter(body, point) {
    this.sound.glassBreak();
    this.particles.debris(point.x, point.y, '190,225,238', 12);
    const rng = makeRng(body.id * 7919 + 13);
    for (let i = 0; i < 5; i++) {
      const shard = new Body({
        label: 'shard',
        shape: 'triangle',
        material: 'glass',
        verts: triangleVerts(12 + rng() * 8),
        x: point.x + (rng() - 0.5) * 30,
        y: point.y + (rng() - 0.5) * 30,
        angle: rng() * Math.PI * 2,
        friction: 0.2,
        restitution: 0.3,
        density: 0.001,
      });
      shard.vel.x = (rng() - 0.5) * 300;
      shard.vel.y = -rng() * 260;
      shard.angVel = (rng() - 0.5) * 10;
      this.world.addBody(shard);
    }
  }

  driveCar(dt, dir) {
    const car = this.sceneCar;
    if (!car) return;
    for (const wheel of car.wheels) {
      if (!this.world.bodies.includes(wheel)) continue;
      wheel.wake();
      // Strong motor torque: it must beat the friction that scrubs spin.
      wheel.angVel += dir * 400 * dt;
      wheel.angVel = Math.max(-18, Math.min(18, wheel.angVel));
    }
    car.chassis.wake();
  }

  pushUndo() {
    const snap = this.snapshot();
    this.undoStack.push(snap);
    if (this.undoStack.length > 30) this.undoStack.shift();
  }

  snapshot() {
    const bodies = this.world.bodies.map((b) => ({
      label: b.label,
      shape: b.shape,
      material: b.material,
      verts: b.verts,
      x: b.pos.x,
      y: b.pos.y,
      angle: b.angle,
      vx: b.vel.x,
      vy: b.vel.y,
      av: b.angVel,
      friction: b.friction,
      restitution: b.restitution,
      density: b.density,
      isStatic: b.isStatic,
      userData: b.userData,
    }));
    const indexOf = (body) => this.world.bodies.indexOf(body);
    const joints = this.world.joints.map((j) => ({
      kind: j.kind,
      a: indexOf(j.a),
      b: j.b ? indexOf(j.b) : -1,
      localA: j.localA,
      localB: j.localB,
      restLength: j.restLength,
    }));
    return JSON.stringify({ bodies, joints, zones: this.zones });
  }

  restore(json) {
    try {
      const data = JSON.parse(json);
      this.world.clear();
      const bodies = data.bodies.map((s) => {
        const b = new Body({
          label: s.label,
          shape: s.shape,
          material: s.material,
          verts: s.verts,
          x: s.x,
          y: s.y,
          angle: s.angle,
          friction: s.friction,
          restitution: s.restitution,
          density: s.density,
          isStatic: s.isStatic,
          userData: s.userData,
        });
        b.vel.x = s.vx;
        b.vel.y = s.vy;
        b.angVel = s.av;
        this.world.addBody(b);
        return b;
      });
      const { RopeJoint, RodJoint, SpringJoint, PinJoint } = Game.jointClasses;
      for (const js of data.joints) {
        const a = bodies[js.a];
        const b = js.b >= 0 ? bodies[js.b] : null;
        if (!a) continue;
        let joint = null;
        if (js.kind === 'rope') joint = new RopeJoint(a, b, js.localA, js.localB);
        else if (js.kind === 'rod') joint = new RodJoint(a, b, js.localA, js.localB);
        else if (js.kind === 'spring') joint = new SpringJoint(a, b, js.localA, js.localB);
        else if (js.kind === 'pin') joint = new PinJoint(a, b, js.localA, js.localB);
        if (joint) {
          joint.restLength = js.restLength;
          this.world.addJoint(joint);
        }
      }
      this.zones = data.zones || [];
      this.sceneCar = null;
      this.tools.bombs = this.world.bodies.filter((b) => b.userData && b.userData.bomb);
      this.tools.cancelPending();
    } catch (err) {
      console.warn('undo restore failed', err);
    }
  }

  undo() {
    const snap = this.undoStack.pop();
    if (snap) this.restore(snap);
  }

  canvasPoint(evt) {
    const rect = this.els.canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * 1280,
      y: ((evt.clientY - rect.top) / rect.height) * 800,
    };
  }

  wireInput() {
    const canvas = this.els.canvas;
    canvas.addEventListener('pointerdown', (evt) => {
      this.sound.ensure();
      canvas.setPointerCapture(evt.pointerId);
      this.tools.pointerDown(this.canvasPoint(evt));
    });
    canvas.addEventListener('pointermove', (evt) => {
      this.tools.pointerMove(this.canvasPoint(evt));
    });
    canvas.addEventListener('pointerup', (evt) => {
      this.tools.pointerUp(this.canvasPoint(evt));
    });
    window.addEventListener('keydown', (evt) => {
      if (evt.key === ' ' && evt.target === document.body) {
        evt.preventDefault();
        this.togglePause();
      }
      if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === 'z') {
        evt.preventDefault();
        this.undo();
      }
      this.keys.add(evt.key.toLowerCase());
    });
    window.addEventListener('keyup', (evt) => {
      this.keys.delete(evt.key.toLowerCase());
    });
  }

  togglePause() {
    this.paused = !this.paused;
    setPaused(this.els, this.paused);
  }

  wireUi() {
    buildToolbar(this.els, {
      onTool: (id) => {
        this.tools.tool = id;
        this.tools.cancelPending();
        markActiveTool(this.els, id);
      },
      onShape: (s) => {
        this.tools.shape = s;
      },
      onMaterial: (m) => {
        this.tools.material = m;
      },
      onLinkKind: (k) => {
        this.tools.linkKind = k;
      },
      onScene: (id) => this.loadSceneById(id),
      onMission: (id) => this.startMission(id),
      onGravityDir: (dir) => {
        this.gravityDir = dir;
      },
      onGravityScale: (v) => {
        this.gravityScale = v;
      },
      onPreset: (p) => {
        const presets = { earth: 1, moon: 0.165, jupiter: 2.5, space: 0 };
        this.gravityScale = presets[p];
        this.gravityDir = 'down';
        this.els.gravitySlider.value = String(this.gravityScale);
      },
      onPause: () => this.togglePause(),
      onSlowMo: () => {
        this.slowMo = !this.slowMo;
        setSlowMo(this.els, this.slowMo);
      },
      onUndo: () => this.undo(),
      onSound: () => {
        this.sound.enabled = !this.sound.enabled;
        setSound(this.els, this.sound.enabled);
      },
      onClear: () => {
        this.pushUndo();
        this.missions.stop();
        loadScene(this.world, 'playground');
        this.sceneCar = null;
        this.setZones([]);
        this.updateMissionHud();
      },
    });
    markActiveTool(this.els, 'drag');
    setSound(this.els, true);
  }

  tick(dt) {
    if (!this.paused) {
      const scale = this.slowMo ? 0.35 : 1;
      const simDt = dt * scale;
      // Drive the car while the player holds the keys.
      let dir = 0;
      if (this.keys.has('arrowright') || this.keys.has('d')) dir += 1;
      if (this.keys.has('arrowleft') || this.keys.has('a')) dir -= 1;
      if (dir !== 0) this.driveCar(simDt, dir);
      this.tools.updateDrag(simDt);
      this.world.step(Math.min(simDt, STEP * 2));
      this.tools.tickBombs(simDt);
      this.missions.update(simDt);
      this.particles.update(simDt);
    }
    this.renderer.draw(this.world, this.particles, this.zones, this.tools);
    this.updateMissionHud();
    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsTime >= 500) {
      this.fps = Math.round((this.frameCount * 1000) / (now - this.lastFpsTime));
      this.frameCount = 0;
      this.lastFpsTime = now;
      updateStats(this.els, this.world.bodies.length, this.fps, this.gravityLabel());
    }
  }

  run() {
    this.wireUi();
    this.wireInput();
    this.applyGravity();
    // Gravity changes are read every frame so presets apply instantly.
    const loop = () => {
      this.applyGravity();
      this.tick(STEP);
      requestAnimationFrame(loop);
    };
    if (this.shotMode) {
      // Deterministic capture: run the staged scene, render once, stop.
      document.body.classList.add('shot-mode');
      this.sound.enabled = false;
      setupShot(this, this.shotMode);
      this.renderer.draw(this.world, this.particles, this.zones, this.tools);
      this.updateMissionHud();
      updateStats(this.els, this.world.bodies.length, 60, this.gravityLabel());
      window.__shotReady = true;
      window.__tumbleworks = { bodies: this.world.bodies.length, shot: this.shotMode };
      return;
    }
    this.loadSceneById('playground');
    window.__tumbleworks = { bodies: this.world.bodies.length, shot: 0 };
    setInterval(() => {
      window.__tumbleworks = { bodies: this.world.bodies.length, fps: this.fps };
    }, 500);
    requestAnimationFrame(loop);
  }
}

// Joint classes are imported lazily here to keep the top imports tidy.
import { RopeJoint, RodJoint, SpringJoint, PinJoint } from './joints.js';
Game.jointClasses = { RopeJoint, RodJoint, SpringJoint, PinJoint };

const game = new Game();
game.run();
