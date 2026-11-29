# Tumbleworks — Physics Sandbox

![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)
![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/tinotechVNvip/tumbleworks-physics-sandbox/rank.svg)
![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/reward.svg)

An original 2D physics sandbox game built for the [make.fun bounty "Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300). Play with the referral code `cberhs11` on [make.fun](https://make.fun/r/cberhs11).

## What it is

**Tumbleworks** is a complete physics sandbox that runs offline in a desktop browser from static files — no network, no external libraries, no build step. Its engine is written from scratch: convex-polygon rigid bodies, SAT collision, sequential impulses with warm starting, sleeping bodies, fast-body substeps, explosions with shockwaves, and glass that shatters on hard impact.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and visit http://localhost:8080).

- **8 tools**: Drag & throw, Spawn part, Sky beam, Draw block, Link (rope / rod / spring), Pin joint, Bomb (3 s fuse), Erase.
- **5 shapes** × **6 materials**: wood, ice, steel, rubber, glass, stone — each with its own friction, bounce and canvas-painted texture.
- **Gravity**: four directions, a 0–2.5 G slider, and Earth / Moon / Jupiter / Space presets. Slow motion, pause, undo (Ctrl+Z), live part and FPS counters.
- **Drive the car**: in the Car Jump scene, hold ← → or A D to drive the pin-jointed car with its glass cabin off the ramp.
- **7 one-click scenes**: Playground, Tall Tower, Castle Siege (crane + wrecking ball), Car Jump, Domino Run, Pyramid, Bridge Chasm.
- **3 missions** with progress bars: topple 7 of 10 crates, keep the gold ball in FINISH for 1.2 s, and bridge the chasm with planks to roll the gold ball into GOAL.
- Synthesised WebAudio sounds (impacts, explosions, shattering glass, win fanfare) and particles (dust, debris, shockwaves, confetti).

## Layout

```
main.ts            entrypoint: copies game/ + screenshots/ to /output, writes dossier.json
serve.ts           tiny static server for local play
vendor/            make.fun's dossier library, unchanged from the kit
game/
  index.html       page + toolbar
  style.css        workshop styling
  src/
    physics.js     rigid bodies, SAT, impulses, sleeping, explosions
    joints.js      rope, rod, spring, pin joints
    materials.js   six materials + canvas textures
    render.js      canvas drawing: world, joints, zones, particles
    particles.js   dust, debris, shockwaves, confetti
    audio.js       synthesised WebAudio effects
    scenes.js      seven preset scenes + car builder
    missions.js    three missions with progress HUD
    tools.js       eight build tools + bombs
    ui.js          toolbar, gravity controls, stats
    shots.js       deterministic staged scenes for screenshots
    main.js        game controller, loop, undo, car driving
screenshots/      four real renders of the game (see shots.json)
shots.json         what each screenshot shows
```

## Build notes

- `main.ts` uses only the Node standard library and is deterministic: two runs write byte-identical `dossier.json`.
- The game was play-tested headless (8 physics checks: stacking, bouncing, ropes, driving, rolling, explosions, springs, bridge crossing) and in Chromium headless for its screenshots.
