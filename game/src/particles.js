// Tumbleworks particles: dust puffs, wooden shards, shockwave rings and
// celebration confetti, all drawn on the same canvas as the world.

import { makeRng } from './physics.js';

export class Particles {
  constructor() {
    this.list = [];
    this.rings = [];
    this.rng = makeRng(20261129);
  }

  dust(x, y, n = 8, spread = 60) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 20 + this.rng() * spread;
      this.list.push({
        kind: 'dust',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: 0.5 + this.rng() * 0.4,
        age: 0,
        size: 3 + this.rng() * 5,
        color: '190,170,140',
      });
    }
  }

  debris(x, y, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 60 + this.rng() * 220;
      this.list.push({
        kind: 'debris',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 80,
        life: 0.6 + this.rng() * 0.5,
        age: 0,
        size: 2 + this.rng() * 4,
        color,
        rot: this.rng() * Math.PI * 2,
        vr: (this.rng() - 0.5) * 12,
      });
    }
  }

  shockwave(x, y) {
    this.rings.push({ x, y, r: 12, maxR: 260, age: 0, life: 0.45 });
  }

  confetti(x, y, n = 90) {
    const palette = ['255,90,90', '90,200,255', '120,230,130', '255,220,90', '200,120,255'];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (this.rng() - 0.5) * 1.8;
      const sp = 200 + this.rng() * 320;
      this.list.push({
        kind: 'confetti',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1.4 + this.rng() * 0.8,
        age: 0,
        size: 4 + this.rng() * 4,
        color: palette[Math.floor(this.rng() * palette.length)],
        rot: this.rng() * Math.PI * 2,
        vr: (this.rng() - 0.5) * 16,
      });
    }
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'confetti') {
        p.vy += 420 * dt;
        p.vx *= 0.99;
        p.rot += p.vr * dt;
      } else if (p.kind === 'debris') {
        p.vy += 500 * dt;
        p.rot += p.vr * dt;
      } else {
        p.vy -= 20 * dt;
        p.vx *= 0.98;
      }
    }
    this.list = this.list.filter((p) => p.age < p.life);
    for (const r of this.rings) {
      r.age += dt;
      r.r = 12 + (r.maxR - 12) * (r.age / r.life);
    }
    this.rings = this.rings.filter((r) => r.age < r.life);
  }

  draw(ctx) {
    for (const p of this.list) {
      const t = 1 - p.age / p.life;
      if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(${p.color},${(t * 0.5).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + p.age), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = `rgba(${p.color},${t.toFixed(3)})`;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = `rgba(${p.color},${t.toFixed(3)})`;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size / 2);
        ctx.restore();
      }
    }
    for (const r of this.rings) {
      const t = 1 - r.age / r.life;
      ctx.strokeStyle = `rgba(255,180,80,${(t * 0.9).toFixed(3)})`;
      ctx.lineWidth = 4 * t + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${(t * 0.5).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
