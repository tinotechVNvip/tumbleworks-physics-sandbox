// Tumbleworks tools: eight build-and-play tools driven by mouse and keys.
// Drag & throw, spawn, sky beam, draw-a-block, link, pin, bomb, erase.

import { Body, boxVerts, circleVerts, triangleVerts, plankVerts, sub, add, scale, length } from './physics.js';
import { materialOf } from './materials.js';
import { makeLink, makePin, toLocal } from './joints.js';
import { part } from './scenes.js';

export const TOOLS = [
  { id: 'drag', title: 'Drag & Throw', hint: 'Grab a part, fling it.' },
  { id: 'spawn', title: 'Spawn Part', hint: 'Click to drop the chosen shape.' },
  { id: 'beam', title: 'Sky Beam', hint: 'Click to pin a beam in the air.' },
  { id: 'block', title: 'Draw Block', hint: 'Drag a rectangle to draw a box.' },
  { id: 'link', title: 'Link', hint: 'Click two parts to join them.' },
  { id: 'pin', title: 'Pin Joint', hint: 'Click a part, then a second part or empty sky.' },
  { id: 'bomb', title: 'Bomb', hint: 'Click to plant a bomb. It blows in 3 s.' },
  { id: 'erase', title: 'Erase', hint: 'Click a part to delete it.' },
];

function pointInBody(p, body) {
  const vs = body.worldVerts;
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const a = vs[i];
    const b = vs[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

export class ToolController {
  constructor(world, particles, sound) {
    this.world = world;
    this.particles = particles;
    this.sound = sound;
    this.tool = 'drag';
    this.shape = 'box';
    this.material = 'wood';
    this.linkKind = 'rope';
    this.grabbed = null;
    this.grabOffset = { x: 0, y: 0 };
    this.cursor = { x: 0, y: 0 };
    this.cursorDown = false;
    this.blockStart = null;
    this.linkFirst = null;
    this.pinFirst = null;
    this.bombs = [];
    this.onSpawn = null;
    this.onErase = null;
  }

  bodyAt(p) {
    for (let i = this.world.bodies.length - 1; i >= 0; i--) {
      const b = this.world.bodies[i];
      if (b.isStatic && b.label !== 'ground' && b.label !== 'wall') {
        // Static beams and ramps are still grabbable for erase/pin.
      }
      if (b.label === 'ground' || b.label === 'wall') continue;
      if (pointInBody(p, b)) return b;
    }
    return null;
  }

  pointerDown(p) {
    this.cursor = p;
    this.cursorDown = true;
    const body = this.bodyAt(p);
    if (this.tool === 'drag') {
      if (body && !body.isStatic) {
        this.grabbed = body;
        this.grabOffset = sub(p, body.pos);
        body.wake();
      }
    } else if (this.tool === 'spawn') {
      this.spawnAt(p);
    } else if (this.tool === 'beam') {
      part(this.world, 'plank', 'steel', p.x, p.y, { w: 180, h: 16 }, 0, { isStatic: true, label: 'sky-beam' });
      this.sound.pop();
    } else if (this.tool === 'block') {
      this.blockStart = p;
    } else if (this.tool === 'link') {
      if (!body) return;
      if (!this.linkFirst) {
        this.linkFirst = { body, point: p };
      } else {
        if (this.linkFirst.body !== body) {
          this.world.addJoint(makeLink(this.linkKind, this.linkFirst.body, body, this.linkFirst.point, p));
          this.sound.click();
        }
        this.linkFirst = null;
      }
    } else if (this.tool === 'pin') {
      if (!body) {
        if (this.pinFirst) this.pinFirst = null;
        return;
      }
      if (!this.pinFirst) {
        this.pinFirst = { body, point: p };
      } else {
        const first = this.pinFirst;
        this.world.addJoint(makePin(first.body, body, first.point, p));
        this.sound.click();
        this.pinFirst = null;
      }
    } else if (this.tool === 'bomb') {
      this.plantBomb(p);
    } else if (this.tool === 'erase') {
      if (body) {
        this.particles.debris(body.pos.x, body.pos.y, '150,150,160', 8);
        this.world.removeBody(body);
        if (this.onErase) this.onErase(body);
        this.sound.pop();
      }
    }
  }

  pointerMove(p) {
    this.cursor = p;
  }

  pointerUp(p) {
    this.cursor = p;
    this.cursorDown = false;
    if (this.tool === 'drag' && this.grabbed) {
      // Throw: keep the velocity the drag built up.
      this.grabbed = null;
    }
    if (this.tool === 'block' && this.blockStart) {
      const w = Math.abs(p.x - this.blockStart.x);
      const h = Math.abs(p.y - this.blockStart.y);
      if (w > 14 && h > 14) {
        const cx = (p.x + this.blockStart.x) / 2;
        const cy = (p.y + this.blockStart.y) / 2;
        part(this.world, 'box', this.material, cx, cy, { w: Math.min(w, 320), h: Math.min(h, 320) }, 0, { label: 'drawn-block' });
        this.sound.pop();
      }
      this.blockStart = null;
    }
  }

  spawnAt(p) {
    let size = { w: 54, h: 54 };
    if (this.shape === 'ball') size = { r: 28 };
    if (this.shape === 'triangle') size = { r: 34 };
    if (this.shape === 'plank') size = { w: 140, h: 14 };
    part(this.world, this.shape, this.material, p.x, p.y, size, 0, { label: 'spawned' });
    this.particles.dust(p.x, p.y, 5);
    this.sound.pop();
    if (this.onSpawn) this.onSpawn();
  }

  plantBomb(p) {
    const m = materialOf('steel');
    const body = new Body({
      label: 'bomb',
      shape: 'ball',
      material: 'steel',
      verts: circleVerts(22),
      x: p.x,
      y: p.y,
      friction: m.friction,
      restitution: 0.2,
      density: 0.001,
      userData: { bomb: true, timer: 3 },
    });
    this.world.addBody(body);
    this.bombs.push(body);
    this.sound.click();
  }

  tickBombs(dt) {
    for (const b of [...this.bombs]) {
      if (!this.world.bodies.includes(b)) {
        this.bombs = this.bombs.filter((x) => x !== b);
        continue;
      }
      b.userData.timer -= dt;
      if (b.userData.timer <= 0) {
        this.world.explode(b.pos.x, b.pos.y, 260, 2600);
        this.particles.shockwave(b.pos.x, b.pos.y);
        this.particles.debris(b.pos.x, b.pos.y, '255,170,60', 18);
        this.particles.dust(b.pos.x, b.pos.y, 14, 120);
        this.sound.explosion();
        this.world.removeBody(b);
        this.bombs = this.bombs.filter((x) => x !== b);
      }
    }
  }

  updateDrag(dt) {
    const g = this.grabbed;
    if (!g || !this.world.bodies.includes(g)) {
      this.grabbed = null;
      return;
    }
    // Spring the grabbed point toward the cursor, with damping: this is what
    // makes throwing feel weighty instead of teleporting.
    const anchor = add(g.pos, this.grabOffset);
    const target = this.cursor;
    const err = sub(target, anchor);
    const desired = scale(err, 14);
    const spring = sub(desired, g.vel);
    g.vel.x += spring.x * Math.min(1, dt * 10);
    g.vel.y += spring.y * Math.min(1, dt * 10);
    g.angVel *= 0.9;
    g.wake();
  }

  cancelPending() {
    this.linkFirst = null;
    this.pinFirst = null;
    this.blockStart = null;
    this.grabbed = null;
  }
}
