// Tumbleworks preset scenes: seven one-click worlds, each built from the
// same body factory so the tools can keep editing them after they load.

import { Body, boxVerts, circleVerts, triangleVerts, plankVerts } from './physics.js';
import { materialOf } from './materials.js';
import { makePin, makeLink } from './joints.js';

export const WORLD_W = 1280;
export const WORLD_H = 800;
export const GROUND_Y = 740;

export function part(world, shape, material, x, y, size, angle = 0, extra = {}) {
  const m = materialOf(material);
  let verts;
  if (shape === 'ball') verts = circleVerts(size.r || 24);
  else if (shape === 'triangle') verts = triangleVerts(size.r || 30);
  else if (shape === 'plank') verts = plankVerts(size.w || 120, size.h || 14);
  else verts = boxVerts(size.w || 50, size.h || 50);
  const body = new Body({
    label: extra.label || shape,
    shape,
    material,
    verts,
    x,
    y,
    angle,
    friction: m.friction,
    restitution: m.restitution,
    density: m.density,
    isStatic: !!extra.isStatic,
    userData: extra.userData || null,
    group: extra.group || 0,
  });
  world.addBody(body);
  return body;
}

export function groundAndWalls(world) {
  part(world, 'box', 'stone', WORLD_W / 2, GROUND_Y + 30, { w: WORLD_W + 400, h: 60 }, 0, {
    isStatic: true,
    label: 'ground',
  });
  part(world, 'box', 'stone', -30, WORLD_H / 2, { w: 60, h: WORLD_H }, 0, { isStatic: true, label: 'wall' });
  part(world, 'box', 'stone', WORLD_W + 30, WORLD_H / 2, { w: 60, h: WORLD_H }, 0, { isStatic: true, label: 'wall' });
}

function stackCrates(world, cx, baseY, rows, w = 54, h = 54) {
  const crates = [];
  for (let r = 0; r < rows; r++) {
    const count = rows - r;
    for (let i = 0; i < count; i++) {
      const x = cx + (i - (count - 1) / 2) * (w + 2);
      const y = baseY - h / 2 - r * (h + 1);
      crates.push(part(world, 'box', r % 2 ? 'wood' : 'stone', x, y, { w, h }, 0, { label: 'crate' }));
    }
  }
  return crates;
}

let buildCarGroup = 100;

export function buildCar(world, x, y) {
  const group = ++buildCarGroup;
  const chassis = part(world, 'box', 'steel', x, y, { w: 150, h: 30 }, 0, { label: 'car-body', group });
  const cabin = part(world, 'box', 'glass', x - 8, y - 34, { w: 72, h: 42 }, 0, { label: 'car-cabin', group });
  const wheelL = part(world, 'ball', 'rubber', x - 52, y + 22, { r: 26 }, 0, { label: 'wheel', group });
  const wheelR = part(world, 'ball', 'rubber', x + 52, y + 22, { r: 26 }, 0, { label: 'wheel', group });
  world.addJoint(makePin(chassis, wheelL, { x: x - 52, y: y + 22 }, { x: x - 52, y: y + 22 }));
  world.addJoint(makePin(chassis, wheelR, { x: x + 52, y: y + 22 }, { x: x + 52, y: y + 22 }));
  world.addJoint(makePin(chassis, cabin, { x: x - 30, y: y - 14 }, { x: x - 30, y: y - 14 }));
  world.addJoint(makePin(chassis, cabin, { x: x + 14, y: y - 14 }, { x: x + 14, y: y - 14 }));
  return { chassis, cabin, wheels: [wheelL, wheelR] };
}

const SCENES = {
  playground(world) {
    groundAndWalls(world);
    part(world, 'box', 'wood', 300, 660, { w: 120, h: 20 }, -0.35, { isStatic: true, label: 'ramp' });
    part(world, 'ball', 'rubber', 220, 600, { r: 30 }, 0, { label: 'ball' });
    part(world, 'ball', 'glass', 420, 620, { r: 26 }, 0, { label: 'ball' });
    part(world, 'box', 'wood', 640, 690, { w: 60, h: 60 }, 0, { label: 'crate' });
    part(world, 'box', 'wood', 640, 630, { w: 60, h: 60 }, 0, { label: 'crate' });
    part(world, 'box', 'stone', 640, 570, { w: 60, h: 60 }, 0, { label: 'crate' });
    part(world, 'triangle', 'steel', 820, 680, { r: 40 }, 0, { label: 'wedge' });
    part(world, 'plank', 'wood', 980, 640, { w: 220, h: 16 }, 0.12, { label: 'seesaw' });
    part(world, 'ball', 'ice', 1080, 560, { r: 28 }, 0, { label: 'ball' });
    part(world, 'box', 'ice', 180, 700, { w: 70, h: 40 }, 0, { label: 'ice-block' });
    return { name: 'Playground' };
  },

  tower(world) {
    groundAndWalls(world);
    const crates = stackCrates(world, 640, GROUND_Y, 7);
    part(world, 'ball', 'steel', 300, 500, { r: 34 }, 0, { label: 'wrecker' });
    part(world, 'plank', 'wood', 300, 640, { w: 160, h: 14 }, -0.3, { label: 'plank' });
    return { name: 'Tall Tower', crates };
  },

  castle(world) {
    groundAndWalls(world);
    // Stone castle: two towers and a curtain wall of blocks.
    for (let r = 0; r < 5; r++) {
      for (let i = 0; i < 8; i++) {
        const x = 760 + i * 56;
        const y = GROUND_Y - 27 - r * 54;
        part(world, 'box', 'stone', x, y, { w: 54, h: 52 }, 0, { label: 'castle-block' });
      }
    }
    part(world, 'box', 'stone', 760, GROUND_Y - 27 - 5 * 54, { w: 54, h: 52 }, 0, { label: 'castle-block' });
    part(world, 'box', 'stone', 1160, GROUND_Y - 27 - 5 * 54, { w: 54, h: 52 }, 0, { label: 'castle-block' });
    // Crane: mast + jib (static beams) and a steel wrecking ball on a rope.
    part(world, 'box', 'steel', 250, 420, { w: 26, h: 640 }, 0, { isStatic: true, label: 'crane-mast' });
    part(world, 'box', 'steel', 440, 110, { w: 420, h: 22 }, 0, { isStatic: true, label: 'crane-jib' });
    const ball = part(world, 'ball', 'steel', 640, 480, { r: 36 }, 0, { label: 'wrecker' });
    const anchor = part(world, 'box', 'steel', 640, 122, { w: 8, h: 8 }, 0, { isStatic: true, label: 'crane-hook' });
    world.addJoint(makeLink('rope', anchor, ball, { x: 640, y: 122 }, { x: 640, y: 480 }));
    // A wooden ball perched on the wall top: a target for the wrecking ball.
    part(world, 'ball', 'wood', 900, 447, { r: 24 }, 0, { label: 'ball' });
    return { name: 'Castle Siege', craneBall: ball };
  },

  car(world) {
    groundAndWalls(world);
    // Launch ramp on the left, flat run-out, finish flag zone on the right.
    part(world, 'box', 'wood', 240, 690, { w: 420, h: 24 }, -0.28, { isStatic: true, label: 'ramp' });
    part(world, 'box', 'wood', 60, 720, { w: 120, h: 20 }, 0, { isStatic: true, label: 'ramp-base' });
    const carObj = buildCar(world, 300, 560);
    part(world, 'box', 'wood', 980, 700, { w: 60, h: 40 }, 0, { label: 'crate' });
    part(world, 'box', 'glass', 1060, 700, { w: 60, h: 40 }, 0, { label: 'crate' });
    return { name: 'Car Jump', car: carObj, finish: { x: 1120, y: GROUND_Y - 90, w: 90, h: 180 } };
  },

  domino(world) {
    groundAndWalls(world);
    for (let i = 0; i < 16; i++) {
      const x = 180 + i * 58;
      part(world, 'box', i % 3 === 0 ? 'rubber' : 'wood', x, GROUND_Y - 45, { w: 16, h: 90 }, 0, { label: 'domino' });
    }
    part(world, 'ball', 'steel', 120, 620, { r: 30 }, 0, { label: 'pusher' });
    part(world, 'box', 'glass', 1140, GROUND_Y - 30, { w: 60, h: 60 }, 0, { label: 'target' });
    return { name: 'Domino Run' };
  },

  pyramid(world) {
    groundAndWalls(world);
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const count = rows - r;
      for (let i = 0; i < count; i++) {
        const x = 640 + (i - (count - 1) / 2) * 62;
        const y = GROUND_Y - 31 - r * 62;
        const mat = ['stone', 'wood', 'steel'][(r + i) % 3];
        part(world, 'box', mat, x, y, { w: 60, h: 60 }, 0, { label: 'pyramid-block' });
      }
    }
    part(world, 'ball', 'steel', 280, 500, { r: 36 }, 0, { label: 'wrecker' });
    part(world, 'ball', 'rubber', 1000, 500, { r: 30 }, 0, { label: 'ball' });
    return { name: 'Pyramid' };
  },

  bridge(world) {
    // Two cliffs with a chasm between them; the player bridges the gap.
    part(world, 'box', 'stone', 280, GROUND_Y + 30, { w: 560, h: 60 }, 0, { isStatic: true, label: 'cliff-left' });
    part(world, 'box', 'stone', 1000, GROUND_Y + 30, { w: 560, h: 60 }, 0, { isStatic: true, label: 'cliff-right' });
    part(world, 'box', 'stone', -30, WORLD_H / 2, { w: 60, h: WORLD_H }, 0, { isStatic: true, label: 'wall' });
    part(world, 'box', 'stone', WORLD_W + 30, WORLD_H / 2, { w: 60, h: WORLD_H }, 0, { isStatic: true, label: 'wall' });
    // Loose planks and posts on the left cliff, ready to build with.
    for (let i = 0; i < 4; i++) {
      part(world, 'plank', 'wood', 180 + i * 30, 660 - i * 4, { w: 150, h: 14 }, 0.05 * i, { label: 'bridge-plank' });
    }
    // Spare posts, stacked out of the ball's path on the far left.
    part(world, 'box', 'wood', 90, 690, { w: 26, h: 100 }, 0, { label: 'bridge-post' });
    part(world, 'box', 'wood', 130, 690, { w: 26, h: 100 }, 0, { label: 'bridge-post' });
    const ball = part(world, 'ball', 'rubber', 150, 640, { r: 28 }, 0, { label: 'gold-ball', userData: { gold: true } });
    return {
      name: 'Bridge Chasm',
      goldBall: ball,
      goal: { x: 1080, y: GROUND_Y - 80, w: 110, h: 160 },
      chasm: { x0: 560, x1: 720 },
    };
  },
};

export const SCENE_LIST = [
  { id: 'playground', title: 'Playground' },
  { id: 'tower', title: 'Tall Tower' },
  { id: 'castle', title: 'Castle Siege' },
  { id: 'car', title: 'Car Jump' },
  { id: 'domino', title: 'Domino Run' },
  { id: 'pyramid', title: 'Pyramid' },
  { id: 'bridge', title: 'Bridge Chasm' },
];

export function loadScene(world, id) {
  world.clear();
  const fn = SCENES[id] || SCENES.playground;
  return fn(world);
}
