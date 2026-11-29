// Tumbleworks missions: three goals with a live progress bar and a win or
// lose verdict, so the sandbox has something to aim at beyond free play.

import { loadScene, part, groundAndWalls, GROUND_Y } from './scenes.js';

export const MISSIONS = [
  { id: 'topple', title: 'Topple the Tower', desc: 'Knock down at least 7 of 10 crates.' },
  { id: 'delivery', title: 'Special Delivery', desc: 'Keep the gold ball inside FINISH for 1.2 s.' },
  { id: 'bridge', title: 'Bridge the Chasm', desc: 'Bridge the gap with planks and roll the gold ball into GOAL.' },
];

function insideZone(p, z) {
  return p.x > z.x - z.w / 2 && p.x < z.x + z.w / 2 && p.y > z.y - z.h / 2 && p.y < z.y + z.h / 2;
}

export class MissionManager {
  constructor(world) {
    this.world = world;
    this.active = null;
    this.onWin = null;
    this.onLose = null;
  }

  start(id) {
    const def = MISSIONS.find((m) => m.id === id);
    if (!def) return null;
    if (id === 'topple') {
      const info = loadScene(this.world, 'tower');
      // Rebuild as exactly ten crates in two columns of five.
      this.world.clear();
      groundAndWalls(this.world);
      const crates = [];
      for (let c = 0; c < 2; c++) {
        for (let r = 0; r < 5; r++) {
          crates.push(
            part(this.world, 'box', r % 2 ? 'wood' : 'stone', 600 + c * 58, GROUND_Y - 27 - r * 54, { w: 54, h: 52 }, 0, { label: 'crate' })
          );
        }
      }
      part(this.world, 'ball', 'steel', 300, 500, { r: 34 }, 0, { label: 'wrecker' });
      this.active = {
        ...def,
        state: 'active',
        progress: 0,
        holdTime: 0,
        crates: crates.map((b) => ({ body: b, x0: b.pos.x, y0: b.pos.y })),
      };
    } else if (id === 'delivery') {
      this.world.clear();
      groundAndWalls(this.world);
      part(this.world, 'box', 'wood', 260, 660, { w: 220, h: 20 }, -0.25, { isStatic: true, label: 'ramp' });
      const ball = part(this.world, 'ball', 'rubber', 180, 560, { r: 28 }, 0, {
        label: 'gold-ball',
        userData: { gold: true },
      });
      this.active = {
        ...def,
        state: 'active',
        progress: 0,
        holdTime: 0,
        ball,
        zone: { x: 1100, y: GROUND_Y - 80, w: 130, h: 160, label: 'FINISH' },
      };
    } else {
      const info = loadScene(this.world, 'bridge');
      this.active = {
        ...def,
        state: 'active',
        progress: 0,
        holdTime: 0,
        ball: info.goldBall,
        zone: { ...info.goal, label: 'GOAL' },
      };
    }
    return this.active;
  }

  stop() {
    this.active = null;
  }

  update(dt) {
    const m = this.active;
    if (!m || m.state !== 'active') return;
    if (m.id === 'topple') {
      let down = 0;
      for (const c of m.crates) {
        const tipped = Math.abs(c.body.angle) > 0.55;
        const moved = Math.abs(c.body.pos.x - c.x0) > 55 || c.body.pos.y > c.y0 + 60;
        if (tipped || moved) down++;
      }
      m.progress = down / 10;
      if (down >= 7) this.win(m);
    } else if (m.id === 'delivery') {
      if (insideZone(m.ball.pos, m.zone)) {
        m.holdTime += dt;
        m.progress = Math.min(1, m.holdTime / 1.2);
        if (m.holdTime >= 1.2) this.win(m);
      } else {
        m.holdTime = 0;
        m.progress = 0;
      }
    } else if (m.id === 'bridge') {
      if (insideZone(m.ball.pos, m.zone)) {
        m.progress = 1;
        this.win(m);
      } else {
        // Partial credit: how far across the chasm the ball has rolled.
        m.progress = Math.max(0, Math.min(0.9, (m.ball.pos.x - 150) / 950));
      }
    }
  }

  win(m) {
    m.state = 'won';
    if (this.onWin) this.onWin(m);
  }

  lose(m) {
    m.state = 'lost';
    if (this.onLose) this.onLose(m);
  }

  statusText() {
    const m = this.active;
    if (!m) return '';
    if (m.state === 'won') return `🏆 ${m.title} — COMPLETE!`;
    if (m.state === 'lost') return `💥 ${m.title} — failed. Try again!`;
    if (m.id === 'topple') return `🎯 ${m.title} — ${Math.round(m.progress * 10)}/10 crates down`;
    if (m.id === 'delivery') return `🎯 ${m.title} — hold ${m.holdTime.toFixed(1)}s / 1.2s in FINISH`;
    return `🎯 ${m.title} — ${Math.round(m.progress * 100)}% to GOAL`;
  }
}
