// Tumbleworks renderer: draws the world on one canvas — sky, ground,
// bodies with material textures, joints, zones, bombs and particles.

import { paintMaterial, materialOf } from './materials.js';
import { WORLD_W, WORLD_H, GROUND_Y } from './scenes.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.showJoints = true;
  }

  drawSky() {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, '#7ec3ee');
    grad.addColorStop(0.6, '#bfe3f5');
    grad.addColorStop(1, '#e8f3df');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    // Sun and soft clouds.
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath();
    ctx.arc(1120, 90, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [cx, cy, s] of [[220, 110, 1], [520, 70, 0.8], [820, 150, 1.1]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 26 * s, 0, Math.PI * 2);
      ctx.arc(cx + 28 * s, cy + 6, 20 * s, 0, Math.PI * 2);
      ctx.arc(cx - 28 * s, cy + 8, 18 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills.
    ctx.fillStyle = '#9ecf8e';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(320, GROUND_Y - 130, 640, GROUND_Y);
    ctx.quadraticCurveTo(960, GROUND_Y - 110, WORLD_W, GROUND_Y);
    ctx.lineTo(WORLD_W, GROUND_Y + 40);
    ctx.lineTo(0, GROUND_Y + 40);
    ctx.closePath();
    ctx.fill();
  }

  drawZone(zone, color, label) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color.replace(')', ',0.12)').replace('rgb', 'rgba');
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.fillRect(zone.x - zone.w / 2, zone.y - zone.h / 2, zone.w, zone.h);
    ctx.strokeRect(zone.x - zone.w / 2, zone.y - zone.h / 2, zone.w, zone.h);
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, zone.x, zone.y - zone.h / 2 - 10);
    ctx.restore();
  }

  drawBody(body) {
    const ctx = this.ctx;
    if (body.label === 'ground' || body.label === 'wall') {
      ctx.save();
      ctx.translate(body.pos.x, body.pos.y);
      ctx.rotate(body.angle);
      paintMaterial(ctx, body, body.verts);
      ctx.restore();
      return;
    }
    ctx.save();
    ctx.translate(body.pos.x, body.pos.y);
    ctx.rotate(body.angle);
    paintMaterial(ctx, body, body.verts);
    // Gold ball glints; bombs tick.
    if (body.userData && body.userData.gold) {
      ctx.fillStyle = '#ffd94a';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(-8, -8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (body.userData && body.userData.bomb) {
      ctx.fillStyle = '#22242a';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff5a3c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
      const t = Math.max(0, body.userData.timer);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(Math.ceil(t).toString(), 0, 1);
    }
    if (body.sleeping && !body.isStatic) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('z', 0, -30);
    }
    ctx.restore();
  }

  drawJoint(joint) {
    const ctx = this.ctx;
    if (!this.showJoints) return;
    const a = joint.worldA();
    const b = joint.worldB();
    ctx.save();
    if (joint.kind === 'rope') {
      ctx.strokeStyle = '#6b4a1f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      // Slight sag so ropes read as rope, not steel.
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 8 };
      ctx.quadraticCurveTo(mid.x, mid.y, b.x, b.y);
      ctx.stroke();
    } else if (joint.kind === 'rod') {
      ctx.strokeStyle = '#4a4a52';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = '#c9d2d8';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 5, 0, Math.PI * 2);
      ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (joint.kind === 'spring') {
      ctx.strokeStyle = '#3f7fbf';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const segs = 8;
      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t + (i % 2 === 0 ? 7 : -7);
        ctx.lineTo(px, py);
      }
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (joint.kind === 'pin') {
      ctx.fillStyle = '#ffd94a';
      ctx.strokeStyle = '#8a6d00';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8a6d00';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  draw(world, particles, zones, tools) {
    const ctx = this.ctx;
    this.drawSky();
    for (const z of zones) this.drawZone(z.zone, z.color, z.label);
    for (const b of world.bodies) this.drawBody(b);
    for (const j of world.joints) this.drawJoint(j);
    // Tool previews: block drag rectangle and pending link/pin picks.
    if (tools.tool === 'block' && tools.blockStart) {
      ctx.save();
      ctx.strokeStyle = '#fff';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.strokeRect(
        tools.blockStart.x,
        tools.blockStart.y,
        tools.cursor.x - tools.blockStart.x,
        tools.cursor.y - tools.blockStart.y
      );
      ctx.restore();
    }
    if (tools.linkFirst) {
      ctx.save();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tools.linkFirst.point.x, tools.linkFirst.point.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tools.linkFirst.point.x, tools.linkFirst.point.y);
      ctx.lineTo(tools.cursor.x, tools.cursor.y);
      ctx.stroke();
      ctx.restore();
    }
    if (tools.pinFirst) {
      ctx.save();
      ctx.strokeStyle = '#ffd94a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tools.pinFirst.point.x, tools.pinFirst.point.y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    particles.draw(ctx);
  }
}
