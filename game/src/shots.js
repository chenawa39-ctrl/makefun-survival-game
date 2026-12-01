// The screenshot scenes behind ?shot=cover|day|dusk|dawn. Each one resets the world from a
// fixed seed, then plays the real rules forward: gathering, building and the wolves all go
// through the world's own functions, and the simulation steps a few frames so embers rise and the
// wolves settle — so the frame is what a short game really looks like, and the same seed always
// gives the same frame.
//
// Round 3 staging: cover is the midnight siege (fire, five walls, three torches, wood and stone
// piles, five wolves); day is the forest and river with a chop in progress; dusk is the camp
// under construction at the edge of night with a wolf at the treeline; dawn is the morning
// after — the ring held, the hero hurt and hungry, one wolf still prowling. Props are visual
// staging only — no new buildable types.

import { DAY, DAY_LENGTH } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;

function placeWolf(world, x, y, state = 'stalk') {
  world.state.wolves.push({ id: 900 + world.state.wolves.length, x, y, hp: 3, state, biteCd: 0, fleeT: 0, seed: x * 0.01 + y * 0.013 });
}

function idleStep(world, frames) {
  const input = { moveX: 0, moveY: 0, aimX: undefined, aimY: undefined, swing: false, feed: false, cook: false, eat: null, build: null, cancelBuild: false, mouseX: 640, mouseY: 360 };
  for (let i = 0; i < frames; i += 1) world.step(STEP, input);
}

/** Five walls in a ring around the fire, leaving the south side open for the hero. */
function buildRing(world, cx, cy) {
  world.buildAt('fire', cx, cy);
  const angles = [-160, -110, -60, -10, 40];
  for (const deg of angles) {
    const a = (deg * Math.PI) / 180;
    world.buildAt('wall', cx + Math.cos(a) * 120, cy + Math.sin(a) * 120);
  }
  world.buildAt('torch', cx - 84, cy + 68);
  world.buildAt('torch', cx + 84, cy + 68);
  world.buildAt('torch', cx, cy - 122);
}

/** Decorative camp props: a woodpile, a stonepile and a stump inside the ring. */
function stageProps(world) {
  world.state.props = [
    { kind: 'woodpile', x: 566, y: 496 },
    { kind: 'stonepile', x: 714, y: 496 },
    { kind: 'stump', x: 600, y: 318 },
  ];
}

/** Set `world` to the named scene and return the screen to draw over it and the best to show. */
export function stageShot(name, world) {
  world.reset();
  world.state.noAutoWolves = true;
  const p = world.state.player;
  if (name === 'day') {
    world.state.time = DAY.dawn + 45;
    world.state.inv = { wood: 4, stone: 1, berry: 3, fiber: 2, meal: 0, torch: 0 };
    // Stand by a tree near the river and swing at it, chips flying; the river,
    // the path and the ruins are all in frame. One wolf watches from the treeline.
    const tree = world.state.resources.filter((r) => r.kind === 'tree').sort((a, b) => (a.x - 380) ** 2 + (a.y - 300) ** 2 - ((b.x - 380) ** 2 + (b.y - 300) ** 2))[0];
    p.x = tree.x - 66;
    p.y = tree.y + 32;
    p.face = Math.atan2(tree.y - p.y, tree.x - p.x);
    placeWolf(world, 1150, 210);
    world.swing();
    idleStep(world, 6);
    p.swingT = 0.16;
    world.state.toasts = [];
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'cover') {
    world.state.time = DAY.dawn + DAY.day + DAY.dusk + 35;
    world.state.inv = { wood: 36, stone: 8, berry: 5, fiber: 7, meal: 2, torch: 1 };
    buildRing(world, 640, 380);
    stageProps(world);
    // The hero holds the ring's south-east gap, at the firelight's edge where the
    // crimson cloak still reads against the dark — not in the glow's core, where
    // the light washes it out. He faces the wolf coming up from the south.
    p.x = 700;
    p.y = 490;
    p.hp = 74;
    p.hunger = 58;
    // Four wolves circle the firelight's edge; the siege closes in.
    placeWolf(world, 640 - 168, 352);
    placeWolf(world, 640 + 182, 420);
    placeWolf(world, 640 + 96, 232);
    placeWolf(world, 500, 500);
    p.face = Math.atan2(600 - p.y, 640 - p.x);
    idleStep(world, 60);
    // The fifth wolf lunges from the south, placed after the stepping so it holds
    // its pose — outside the fire pool, against the dark, where its red eyes and
    // the warning "!" read — and the bite it just landed still stings (red vignette).
    placeWolf(world, 640, 600, 'chase');
    p.hurtT = 0.9;
    world.state.toasts = [];
    return { screen: SCREEN_PLAY, best: 2 };
  }
  if (name === 'dusk') {
    world.state.time = DAY.dawn + DAY.day + 10;
    world.state.inv = { wood: 24, stone: 5, berry: 4, fiber: 4, meal: 1, torch: 0 };
    world.buildAt('fire', 640, 380);
    for (const deg of [-160, -110, -60]) {
      const a = (deg * Math.PI) / 180;
      world.buildAt('wall', 640 + Math.cos(a) * 120, 380 + Math.sin(a) * 120);
    }
    world.buildAt('torch', 556, 448);
    stageProps(world);
    world.state.buildMode = 'wall';
    p.x = 640;
    p.y = 462;
    p.face = Math.atan2(359 - p.y, 758 - p.x);
    // One wolf watches from the treeline while the ring is still open.
    placeWolf(world, 1150, 240);
    idleStep(world, 30);
    // The sim follows the mouse for the ghost, so pin it after stepping, not before.
    // The ghost closes the ring's open gap.
    world.state.ghost = { x: 758, y: 359, ok: true };
    world.state.toasts = [];
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'dawn') {
    // The morning after the siege: the ring held, the fire is still lit, the hero
    // is hurt and hungry with a near-empty pack — and one wolf is still out there.
    // Build the ring first with a full pack, then empty it: the camp stands while
    // the hotbar shows what the night cost.
    world.state.time = 10;
    world.state.inv = { wood: 40, stone: 10, berry: 6, fiber: 8, meal: 2, torch: 1 };
    buildRing(world, 640, 380);
    stageProps(world);
    world.state.inv = { wood: 6, stone: 2, berry: 1, fiber: 1, meal: 0, torch: 0 };
    p.x = 640;
    p.y = 462;
    p.hp = 58;
    p.hunger = 41;
    placeWolf(world, 1150, 260);
    p.face = Math.atan2(260 - p.y, 1150 - p.x);
    idleStep(world, 45);
    world.state.toasts = [];
    return { screen: SCREEN_PLAY, best: 1 };
  }
  // Cover: midnight, the camp alive — a full ring of walls and torches around the fire,
  // stocked piles, the hero in crimson at the centre, wolves at the firelight's edge.
  world.state.time = DAY.dawn + DAY.day + 10;
  world.state.inv = { wood: 40, stone: 10, berry: 6, fiber: 8, meal: 2, torch: 1 };
  buildRing(world, 640, 380);
  stageProps(world);
  p.x = 640;
  p.y = 462;
  p.hp = 82;
  p.hunger = 64;
  placeWolf(world, 640 - 176, 348);
  placeWolf(world, 640 + 188, 424);
  p.face = Math.atan2(348 - p.y, (640 - 176) - p.x);
  idleStep(world, 45);
  world.state.toasts = [];
  return { screen: SCREEN_PLAY, best: 1 };
}
