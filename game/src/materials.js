// Tumbleworks materials: six materials with friction, bounce, density and a
// canvas texture painter each, so every material reads differently at a glance.

export const MATERIALS = {
  wood: {
    name: 'Wood',
    friction: 0.55,
    restitution: 0.15,
    density: 0.0011,
    fill: '#b07a3e',
    edge: '#7d5222',
    detail: '#8f5f2c',
  },
  ice: {
    name: 'Ice',
    friction: 0.04,
    restitution: 0.25,
    density: 0.0009,
    fill: '#bfe8f2',
    edge: '#7fb8cc',
    detail: '#e8f7fb',
  },
  steel: {
    name: 'Steel',
    friction: 0.35,
    restitution: 0.3,
    density: 0.0032,
    fill: '#9aa4ad',
    edge: '#5d686f',
    detail: '#c9d2d8',
  },
  rubber: {
    name: 'Rubber',
    friction: 0.9,
    restitution: 0.82,
    density: 0.0013,
    fill: '#c94f43',
    edge: '#8f2f26',
    detail: '#e07a6e',
  },
  glass: {
    name: 'Glass',
    friction: 0.2,
    restitution: 0.35,
    density: 0.001,
    fill: 'rgba(178, 224, 238, 0.55)',
    edge: '#5f9db0',
    detail: 'rgba(255,255,255,0.75)',
  },
  stone: {
    name: 'Stone',
    friction: 0.7,
    restitution: 0.05,
    density: 0.0026,
    fill: '#8d8d94',
    edge: '#5a5a61',
    detail: '#a9a9b0',
  },
};

export function materialOf(name) {
  return MATERIALS[name] || MATERIALS.wood;
}

// Paint a body with its material texture. ctx is already translated to the
// body centre and rotated; path is the body's polygon in local space.
export function paintMaterial(ctx, body, path) {
  const m = materialOf(body.material);
  ctx.beginPath();
  path.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.fillStyle = m.fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = m.edge;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = m.detail;
  ctx.fillStyle = m.detail;
  if (body.material === 'wood') {
    ctx.lineWidth = 1.5;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(-60, k * 9);
      ctx.bezierCurveTo(-20, k * 9 + 4, 20, k * 9 - 4, 60, k * 9);
      ctx.stroke();
    }
  } else if (body.material === 'ice') {
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(-30, -30);
    ctx.lineTo(30, 30);
    ctx.moveTo(30, -30);
    ctx.lineTo(-30, 30);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (body.material === 'steel') {
    ctx.globalAlpha = 0.5;
    ctx.fillRect(-60, -3, 120, 6);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.material === 'rubber') {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.material === 'glass') {
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-34, -20);
    ctx.lineTo(10, 22);
    ctx.moveTo(-6, -26);
    ctx.lineTo(34, 12);
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (body.material === 'stone') {
    ctx.globalAlpha = 0.6;
    for (const [sx, sy, sr] of [[-18, -10, 5], [14, 6, 7], [4, -16, 4], [-6, 14, 6]]) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
