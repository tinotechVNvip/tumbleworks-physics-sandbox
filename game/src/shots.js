// Tumbleworks shot scenes: deterministic staged moments for the four
// screenshots. Each one loads a scene, applies a fixed scripted push, then
// steps the world a fixed number of frames so the capture is repeatable.

import { loadScene, part } from './scenes.js';
import { makePin } from './joints.js';

const STEP = 1 / 60;

function stepWorld(game, frames, perStep) {
  for (let i = 0; i < frames; i++) {
    if (perStep) perStep(i);
    game.world.step(STEP);
    game.particles.update(STEP);
    game.tools.tickBombs(STEP);
    game.missions.update(STEP);
  }
}

export function setupShot(game, n) {
  const world = game.world;
  if (n === 1) {
    // Cover: castle siege, crane ball swinging into the stone wall.
    const info = loadScene(world, 'castle');
    game.setZones([]);
    const ball = info.craneBall;
    ball.vel.x = 420;
    ball.vel.y = -60;
    ball.wake();
    stepWorld(game, 45);
    return { title: 'Castle siege — crane ball smashing the wall' };
  }
  if (n === 2) {
    // Tower mid-collapse in the middle of an explosion.
    loadScene(world, 'tower');
    game.setZones([]);
    world.explode(640, 700, 300, 2600);
    game.particles.shockwave(640, 700);
    game.particles.debris(640, 700, '255,170,60', 20);
    stepWorld(game, 55);
    return { title: 'Tower collapsing in an explosion' };
  }
  if (n === 3) {
    // The car, driven hard, just off the end of the ramp, airborne.
    const info = loadScene(world, 'car');
    game.setZones([{ zone: info.finish, color: 'rgb(46,160,67)', label: 'FINISH' }]);
    game.sceneCar = info.car;
    stepWorld(game, 78, () => game.driveCar(STEP, 1));
    return { title: 'Car jumping the ramp toward FINISH' };
  }
  // Bridge mission: planks laid across the chasm, gold ball rolling over.
  // missions.start loads the bridge scene itself, so use its ball.
  game.missions.start('bridge');
  const mission = game.missions.active;
  game.setZones([{ zone: mission.zone, color: 'rgb(46,160,67)', label: 'GOAL' }]);
  const worldRef = game.world;
  // One plank spanning the gap, resting on both cliffs; the other planks
  // stay loose on the left cliff for the player to build with.
  part(worldRef, 'plank', 'wood', 640, 734, { w: 260, h: 14 }, 0, { label: 'bridge-plank' });
  // Gentle approach ramp up to the bridge deck, so the ball rolls on
  // smoothly instead of slamming into the plank's edge.
  part(worldRef, 'plank', 'wood', 460, 736, { w: 100, h: 12 }, -0.13, { label: 'bridge-ramp' });
  const ball = mission.ball;
  // Start the ball past the loose planks, already on the ground so the
  // landing scrub does not eat its speed, and give it a firm roll.
  ball.pos.x = 420;
  ball.pos.y = 712;
  ball.updateWorldVerts();
  ball.vel.x = 460;
  ball.wake();
  stepWorld(game, 260);
  return { title: 'Bridge mission — gold ball rolling to GOAL' };
}

export function isShotMode() {
  const params = new URLSearchParams(window.location.search);
  const n = parseInt(params.get('shot') || '', 10);
  return n >= 1 && n <= 4 ? n : 0;
}
