// Emberwild's world: one state object and the fixed-step simulation that moves it. Gathering
// feeds crafting, crafting answers the night, and the night brings the wolves.

import { DAY, DAY_LENGTH, FIRE, FIELD, PLAYER, RECIPES, RESOURCE, VITALS, WOLF, WORLD } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_PICKUP = 4;
export const EVENT_BUILD = 8;
export const EVENT_WOLF = 16;
export const EVENT_COOK = 32;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function phaseOf(time) {
  if (time < DAY.dawn) return 'dawn';
  if (time < DAY.dawn + DAY.day) return 'day';
  if (time < DAY.dawn + DAY.day + DAY.dusk) return 'dusk';
  return 'night';
}

/** Ambient light, 1 at noon, 0 in the deep night. */
export function lightOf(time) {
  const phase = phaseOf(time);
  if (phase === 'day') return 1;
  if (phase === 'dawn') return 0.45 + 0.55 * (time / DAY.dawn);
  if (phase === 'dusk') {
    const t = (time - DAY.dawn - DAY.day) / DAY.dusk;
    return 1 - 0.75 * t;
  }
  const t = (time - DAY.dawn - DAY.day - DAY.dusk) / DAY.night;
  return 0.25 - 0.15 * Math.sin(Math.min(t, 1) * Math.PI);
}

export function createWorld(random) {
  const state = {
    time: DAY.dawn + 12,
    day: 1,
    player: { x: 640, y: 430, face: -Math.PI / 2, hp: 100, hunger: 100, swingT: 0, swingCd: 0, hurtT: 0, moving: false },
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meal: 0, torch: 0 },
    resources: [],
    structures: [],
    wolves: [],
    particles: [],
    /** Fixed terrain, grown once per reset from the world's seed: a river down the
     * left edge, a cliff ridge across the top, dirt paths, a ruined stone circle,
     * and ground texture zones. Visual only — nothing here blocks or feeds rules. */
    terrain: null,
    /** Decorative camp props (woodpile, stonepile, stump): staged by screenshots,
     * drawn by the renderer, no rules attached. */
    props: [],
    weather: { kind: 'clear', t: 0, duration: 40 },
    score: { wolvesDriven: 0, gathered: 0, built: 0 },
    toasts: [],
    buildMode: null,
    ghost: { x: 0, y: 0, ok: false },
    /** Staged screenshot scenes set this so dusk does not auto-spawn extra wolves. */
    noAutoWolves: false,
    over: false,
    cause: '',
    elapsed: 0,
  };
  let nextId = 1;
  let wolvesSpawnedToday = false;

  function toast(text) {
    state.toasts.push({ text, t: 0 });
    if (state.toasts.length > 4) state.toasts.shift();
  }

  function burst(x, y, kind, count, spread = 60) {
    for (let i = 0; i < count; i += 1) {
      const a = random.next() * TAU;
      const speed = random.range(20, spread);
      state.particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 30, life: 0, maxLife: random.range(0.35, 0.8), kind, size: random.range(2, 5) });
    }
  }

  function scatter(kind, count, margin) {
    const placed = [];
    // Trees grow in groves, not on a grid: pick grove centres first, then
    // cluster each tree around one. Other resources stay evenly scattered.
    let groves = null;
    if (kind === 'tree') {
      groves = [];
      for (let g = 0; g < 5; g += 1) {
        let gx = 0;
        let gy = 0;
        let ok = false;
        for (let tries = 0; tries < 20 && !ok; tries += 1) {
          gx = random.range(120, FIELD.width - 120);
          gy = random.range(170, FIELD.height - 80);
          ok = dist(gx, gy, 640, 430) > 170 && dist(gx, gy, 1040, 185) > 150 && Math.abs(gx - riverXAtPts(state.terrain.river, gy)) > 130;
        }
        groves.push({ x: gx, y: gy });
      }
    }
    for (let i = 0; i < count; i += 1) {
      let x = 0;
      let y = 0;
      let ok = false;
      for (let tries = 0; tries < 24 && !ok; tries += 1) {
        if (groves) {
          const g = groves[i % groves.length];
          x = g.x + (random.next() + random.next() - 1) * 95;
          y = g.y + (random.next() + random.next() - 1) * 75;
        } else {
          x = random.range(margin, FIELD.width - margin);
          y = random.range(margin + 60, FIELD.height - margin);
        }
        ok = placed.every((p) => dist(x, y, p.x, p.y) > 58) && dist(x, y, 640, 430) > 120 && !inExclusion(x, y);
      }
      const def = RESOURCE[kind];
      // Visual variety only: which sprite variant, flipped or not, and how big.
      // The same seed always grows the same forest, so screenshots stay deterministic.
      const variants = { tree: 7, rock: 3, bush: 3, grass: 2 }[kind] ?? 1;
      placed.push({ id: nextId++, kind, x, y, hp: def.hits, maxHp: def.hits, radius: def.radius, seed: random.next() * TAU, variant: Math.floor(random.next() * variants), flip: random.next() < 0.5, scale: 0.8 + random.next() * 0.5 });
    }
    return placed;
  }

  /** River centreline x at a given y, interpolated from the terrain points. */
  function riverXAtPts(pts, y) {
    if (y <= pts[0].y) return pts[0].x;
    for (let i = 1; i < pts.length; i += 1) {
      if (y <= pts[i].y) {
        const f = (y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y);
        return pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f;
      }
    }
    return pts[pts.length - 1].x;
  }

  /** River half-width at a given y, interpolated the same way. */
  function riverWAtPts(pts, y) {
    if (y <= pts[0].y) return pts[0].w;
    for (let i = 1; i < pts.length; i += 1) {
      if (y <= pts[i].y) {
        const f = (y - pts[i - 1].y) / (pts[i].y - pts[i - 1].y);
        return pts[i - 1].w + (pts[i].w - pts[i - 1].w) * f;
      }
    }
    return pts[pts.length - 1].w;
  }

  function riverXAt(y) {
    return riverXAtPts(state.terrain.river, y);
  }

  function riverWAt(y) {
    return riverWAtPts(state.terrain.river, y);
  }

  /** Keep resources off the river, out of the cliff band and clear of the ruins. */
  function inExclusion(x, y) {
    if (Math.abs(x - riverXAt(y)) < riverWAt(y) + 30) return true;
    if (y < 118) return true;
    if (dist(x, y, 1040, 185) < 116) return true;
    return false;
  }

  /** Grow the fixed terrain from the world's seed: river, cliffs, paths, ruins, zones. */
  function genTerrain() {
    const phase = random.next() * TAU;
    // The river: a wandering centreline with a different half-width at every
    // point, so it narrows, pools and bends like water instead of a road.
    const river = [];
    let rx = 118;
    for (let y = 20; y <= FIELD.height + 20; y += 40) {
      rx = Math.max(72, Math.min(208, rx + random.range(-24, 24) + Math.sin(y * 0.008 + phase) * 14));
      river.push({ x: rx, y, w: random.range(30, 54) });
    }
    // Reeds, pebbles and tufts along the banks, offset by each point's width.
    const bankDeco = [];
    for (const p of river) {
      for (const side of [-1, 1]) {
        if (random.next() < 0.62) {
          bankDeco.push({
            kind: random.next() < 0.4 ? 'reed' : random.next() < 0.55 ? 'pebble' : 'tuft',
            x: p.x + side * (p.w + random.range(8, 22)),
            y: p.y + random.range(-14, 14),
            seed: random.next() * TAU,
          });
        }
      }
    }
    const cliffs = [];
    // Irregular rock clusters: each segment has its own height, width and jag,
    // with a second row of low boulders at the base for depth.
    for (const start of [230, 620, 1010]) {
      const n = 2 + Math.floor(random.next() * 2);
      for (let i = 0; i < n; i += 1) {
        cliffs.push({ x: start + i * 108 + random.range(-16, 16), y: 74 + random.range(-16, 14), w: random.range(64, 150), h: random.range(20, 48), scale: 0.85 + random.next() * 0.35, flip: random.next() < 0.5, jag: random.next() * TAU });
      }
      cliffs.push({ x: start + random.range(40, 180), y: 108 + random.range(-6, 8), w: random.range(40, 70), h: random.range(12, 22), scale: 0.8 + random.next() * 0.3, flip: random.next() < 0.5, jag: random.next() * TAU, low: true });
    }
    function path(x0, y0, x1, y1) {
      const pts = [];
      const steps = 9;
      for (let i = 0; i <= steps; i += 1) {
        const f = i / steps;
        pts.push({ x: x0 + (x1 - x0) * f + random.range(-16, 16), y: y0 + (y1 - y0) * f + random.range(-12, 12) });
      }
      return pts;
    }
    const ruins = {
      x: 1040, y: 185,
      pillars: [[-52, -6, 0], [-16, -34, 1], [22, -18, 0], [52, 12, 1], [-38, 30, 0]],
      slabs: [[-8, 34, 0.5], [30, 44, -0.4]],
      // A broken ancient wall: two standing stubs and one fallen pillar lying flat.
      walls: [[-64, 16, 0.1], [58, -30, -0.15]],
      fallen: { dx: 18, dy: 46, rot: 0.5 },
    };
    const zones = [];
    const zoneKinds = ['grass', 'mud', 'grass', 'sand', 'mud', 'grass'];
    for (let i = 0; i < zoneKinds.length; i += 1) {
      let x = 0;
      let y = 0;
      let ok = false;
      for (let tries = 0; tries < 20 && !ok; tries += 1) {
        x = random.range(240, FIELD.width - 120);
        y = random.range(160, FIELD.height - 80);
        ok = dist(x, y, 640, 430) > 190 && dist(x, y, 1040, 185) > 150 && Math.abs(x - riverXAtPts(river, y)) > 130;
      }
      zones.push({ x, y, rx: random.range(70, 150), ry: random.range(36, 70), kind: zoneKinds[i] });
    }
    // Small ground dressing: mushrooms, wildflowers, fallen leaves, pebbles.
    // Visual only — nothing here blocks or feeds rules.
    const deco = [];
    const decoKinds = ['mushroom', 'flower', 'leaf', 'pebble'];
    for (let i = 0; i < 46; i += 1) {
      const x = random.range(40, FIELD.width - 40);
      const y = random.range(130, FIELD.height - 30);
      if (dist(x, y, 640, 430) < 130) continue;
      if (Math.abs(x - riverXAtPts(river, y)) < riverWAtPts(river, y) + 16) continue;
      if (dist(x, y, 1040, 185) < 120) continue;
      deco.push({ kind: decoKinds[Math.floor(random.next() * decoKinds.length)], x, y, seed: random.next() * TAU });
    }
    return { river, bankDeco, cliffs, pathRiver: path(640, 470, 190, 560), pathRuin: path(700, 400, 1010, 230), ruins, zones, deco };
  }

  /** Each dawn the clearing grows back, so a second day still has something to gather. */
  function regrow() {
    const topUps = { tree: 4, rock: 2, bush: 5, grass: 15 };
    let grew = 0;
    for (const [kind, add] of Object.entries(topUps)) {
      const def = RESOURCE[kind];
      const current = state.resources.filter((r) => r.kind === kind).length;
      const want = Math.min(add, WORLD[kind === 'tree' ? 'trees' : kind === 'rock' ? 'rocks' : kind === 'bush' ? 'bushes' : 'grass'] - current);
      for (let i = 0; i < want; i += 1) {
        let x = 0;
        let y = 0;
        let ok = false;
        for (let tries = 0; tries < 24 && !ok; tries += 1) {
          x = random.range(50, FIELD.width - 50);
          y = random.range(110, FIELD.height - 50);
          ok = state.resources.every((p) => dist(x, y, p.x, p.y) > 74) && dist(x, y, 640, 430) > 120 && !inExclusion(x, y);
        }
        if (ok) {
          const variants = { tree: 7, rock: 3, bush: 3, grass: 2 }[kind] ?? 1;
          state.resources.push({ id: nextId++, kind, x, y, hp: def.hits, maxHp: def.hits, radius: def.radius, seed: random.next() * TAU, variant: Math.floor(random.next() * variants), flip: random.next() < 0.5, scale: 0.8 + random.next() * 0.5 });
          grew += 1;
        }
      }
    }
    if (grew > 0) toast('New growth sprouts in the clearing.');
  }

  function reset() {
    nextId = 1;
    wolvesSpawnedToday = false;
    state.time = DAY.dawn + 12;
    state.day = 1;
    state.player = { x: 640, y: 430, face: -Math.PI / 2, hp: 100, hunger: 100, swingT: 0, swingCd: 0, hurtT: 0, moving: false };
    state.inv = { wood: 0, stone: 0, berry: 0, fiber: 0, meal: 0, torch: 0 };
    state.terrain = genTerrain();
    state.resources = [
      ...scatter('tree', WORLD.trees, 50),
      ...scatter('rock', WORLD.rocks, 50),
      ...scatter('bush', WORLD.bushes, 50),
      ...scatter('grass', WORLD.grass, 40),
    ];
    state.structures = [];
    state.props = [];
    state.wolves = [];
    state.particles = [];
    state.weather = { kind: 'clear', t: 0, duration: 40 };
    state.score = { wolvesDriven: 0, gathered: 0, built: 0 };
    state.toasts = [];
    state.buildMode = null;
    state.over = false;
    state.cause = '';
    state.elapsed = 0;
  }

  function nearestResource(x, y, range) {
    let best = null;
    let bestD = range;
    for (const r of state.resources) {
      const d = dist(x, y, r.x, r.y) - RESOURCE[r.kind].radius;
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  function nearestFire(x, y, range) {
    let best = null;
    let bestD = range;
    for (const s of state.structures) {
      if (s.kind !== 'fire') continue;
      const d = dist(x, y, s.x, s.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  function canAfford(recipe) {
    return Object.entries(recipe.cost).every(([item, n]) => state.inv[item] >= n);
  }

  function pay(cost) {
    for (const [item, n] of Object.entries(cost)) state.inv[item] -= n;
  }

  /** Place a structure the way the player builds it (cost already checked by the caller). */
  function buildAt(kind, x, y) {
    const recipe = RECIPES[kind];
    if (!canAfford(recipe)) return false;
    pay(recipe.cost);
    if (kind === 'fire') state.structures.push({ id: nextId++, kind, x, y, hp: 1, fuel: FIRE.maxFuel, lit: true });
    else if (kind === 'wall') state.structures.push({ id: nextId++, kind, x, y, hp: 3, fuel: 0, lit: false });
    else state.structures.push({ id: nextId++, kind, x, y, hp: 1, fuel: 0, lit: true });
    state.score.built += 1;
    burst(x, y, 'build', 10, 50);
    toast(`Built a ${recipe.label.toLowerCase()}.`);
    return true;
  }

  function swing() {
    const p = state.player;
    if (p.swingCd > 0 || state.over) return 0;
    p.swingCd = PLAYER.swingCooldown;
    p.swingT = PLAYER.swingTime;
    let events = 0;
    const px = p.x + Math.cos(p.face) * 44;
    const py = p.y + Math.sin(p.face) * 44;
    // A wolf in the arc takes the hit first: defence before harvest.
    let wolf = null;
    let wolfD = PLAYER.swingRange + WOLF.radius;
    for (const w of state.wolves) {
      const d = dist(px, py, w.x, w.y);
      if (d < wolfD) {
        wolfD = d;
        wolf = w;
      }
    }
    if (wolf) {
      wolf.hp -= 1;
      wolf.state = 'flee';
      wolf.fleeT = 1.6;
      burst(wolf.x, wolf.y, 'hit', 8, 90);
      if (wolf.hp <= 0) {
        state.wolves = state.wolves.filter((w) => w !== wolf);
        state.score.wolvesDriven += 1;
        state.inv.fiber += 2;
        burst(wolf.x, wolf.y, 'hide', 10, 70);
        toast('Wolf driven off! +2 hide (fiber).');
        events |= EVENT_WOLF;
      }
      return events | EVENT_HIT;
    }
    const target = nearestResource(px, py, PLAYER.swingRange);
    if (target) {
      target.hp -= 1;
      const kind = target.kind === 'tree' ? 'wood' : target.kind === 'rock' ? 'stone' : target.kind === 'bush' ? 'leaf' : 'fiber';
      burst(target.x, target.y, kind, 7, 80);
      if (target.hp <= 0) {
        const gain = RESOURCE[target.kind].yield;
        for (const [item, n] of Object.entries(gain)) state.inv[item] += n;
        state.score.gathered += 1;
        const label = Object.entries(gain).map(([item, n]) => `+${n} ${item}`).join(', ');
        toast(label);
        state.resources = state.resources.filter((r) => r !== target);
        burst(target.x, target.y, 'poof', 12, 60);
        events |= EVENT_PICKUP;
      }
      return events | EVENT_HIT;
    }
    return events;
  }

  function feedFire() {
    const fire = nearestFire(state.player.x, state.player.y, 130);
    if (!fire) {
      toast('No campfire near enough to stoke.');
      return;
    }
    if (state.inv.wood < 1) {
      toast('Need wood to feed the fire.');
      return;
    }
    state.inv.wood -= 1;
    if (!fire.lit) {
      fire.lit = true;
      fire.fuel = FIRE.woodFuel;
      toast('The campfire catches again.');
    } else {
      fire.fuel = Math.min(FIRE.maxFuel, fire.fuel + FIRE.woodFuel);
      toast('Fed the fire. It burns brighter.');
    }
    burst(fire.x, fire.y, 'ember', 8, 40);
  }

  function cookMeal() {
    const fire = nearestFire(state.player.x, state.player.y, 150);
    if (!fire || !fire.lit) {
      toast('Cook at a lit campfire.');
      return 0;
    }
    if (state.inv.berry < 2) {
      toast('Need 2 berries to cook a meal.');
      return 0;
    }
    state.inv.berry -= 2;
    state.inv.meal += 1;
    burst(fire.x, fire.y, 'ember', 10, 50);
    toast('Cooked a hearty meal. (+1 meal)');
    return EVENT_COOK;
  }

  function eat(kind) {
    if (kind === 'berry' && state.inv.berry > 0) {
      state.inv.berry -= 1;
      state.player.hunger = Math.min(VITALS.maxHunger, state.player.hunger + 14);
      toast('Ate berries. Hunger +14.');
    } else if (kind === 'meal' && state.inv.meal > 0) {
      state.inv.meal -= 1;
      state.player.hunger = Math.min(VITALS.maxHunger, state.player.hunger + 42);
      state.player.hp = Math.min(VITALS.maxHealth, state.player.hp + 8);
      toast('Ate a cooked meal. Hunger +42, health +8.');
    }
  }

  function spawnWolf() {
    const edge = Math.floor(random.next() * 4);
    const m = 30;
    let x = 0;
    let y = 0;
    if (edge === 0) { x = random.range(m, FIELD.width - m); y = m; }
    else if (edge === 1) { x = random.range(m, FIELD.width - m); y = FIELD.height - m; }
    else if (edge === 2) { x = m; y = random.range(m, FIELD.height - m); }
    else { x = FIELD.width - m; y = random.range(m, FIELD.height - m); }
    state.wolves.push({ id: nextId++, x, y, hp: WOLF.hp, state: 'stalk', biteCd: 0, fleeT: 0, seed: random.next() * TAU });
  }

  function spawnNightWolves() {
    const count = Math.min(2 + state.day - 1, 5);
    for (let i = 0; i < count; i += 1) spawnWolf();
    toast(`Night falls. ${count} wolves prowl the treeline…`);
  }

  function stepWolves(dt) {
    const p = state.player;
    for (const w of state.wolves) {
      if (w.biteCd > 0) w.biteCd -= dt;
      if (w.fleeT > 0) {
        w.fleeT -= dt;
        const a = Math.atan2(w.y - p.y, w.x - p.x);
        w.x += Math.cos(a) * WOLF.speed * 1.15 * dt;
        w.y += Math.sin(a) * WOLF.speed * 1.15 * dt;
        continue;
      }
      const d = dist(w.x, w.y, p.x, p.y);
      const fire = nearestFire(w.x, w.y, FIRE.wolfKeepOut);
      const chased = d < WOLF.chaseRange && !fire;
      if (chased) {
        w.state = 'chase';
        const a = Math.atan2(p.y - w.y, p.x - w.x);
        w.x += Math.cos(a) * WOLF.speed * dt;
        w.y += Math.sin(a) * WOLF.speed * dt;
        if (d < WOLF.radius + PLAYER.radius + 4 && w.biteCd <= 0) {
          w.biteCd = WOLF.biteCooldown;
          p.hp -= WOLF.biteDamage;
          p.hurtT = PLAYER.invulnerable;
          const ka = Math.atan2(p.y - w.y, p.x - w.x);
          p.x = Math.min(FIELD.width - 20, Math.max(20, p.x + Math.cos(ka) * 26));
          p.y = Math.min(FIELD.height - 20, Math.max(80, p.y + Math.sin(ka) * 26));
          burst(p.x, p.y, 'hit', 10, 90);
          toast('A wolf bites you! (-12 health)');
        }
      } else if (fire) {
        w.state = 'stalk';
        // Circle the firelight's edge, waiting for the fire to die.
        const a = Math.atan2(w.y - fire.y, w.x - fire.x) + dt * 0.35;
        const r = FIRE.wolfKeepOut + 12;
        w.x = fire.x + Math.cos(a) * r;
        w.y = fire.y + Math.sin(a) * r;
      } else {
        w.state = 'stalk';
        const a = Math.atan2(p.y - w.y, p.x - w.x);
        w.x += Math.cos(a) * WOLF.speed * 0.45 * dt;
        w.y += Math.sin(a) * WOLF.speed * 0.45 * dt;
      }
      // Walls stop wolves cold.
      for (const s of state.structures) {
        if (s.kind !== 'wall') continue;
        const dd = dist(w.x, w.y, s.x, s.y);
        if (dd < 34 + WOLF.radius) {
          const a = Math.atan2(w.y - s.y, w.x - s.x);
          w.x = s.x + Math.cos(a) * (34 + WOLF.radius);
          w.y = s.y + Math.sin(a) * (34 + WOLF.radius);
        }
      }
      w.x = Math.min(FIELD.width - 14, Math.max(14, w.x));
      w.y = Math.min(FIELD.height - 14, Math.max(66, w.y));
    }
  }

  function step(dt, input) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    const p = state.player;
    const prevTime = state.time;
    state.time += dt;
    if (state.time >= DAY_LENGTH) {
      state.time -= DAY_LENGTH;
      state.day += 1;
      wolvesSpawnedToday = false;
      regrow();
      toast(`Day ${state.day}. The forest wakes.`);
    }
    const phase = phaseOf(state.time);
    if (phase === 'dusk' && !wolvesSpawnedToday && !state.noAutoWolves) {
      wolvesSpawnedToday = true;
      spawnNightWolves();
    }
    if (prevTime < DAY.dawn + DAY.day && state.time >= DAY.dawn + DAY.day) toast('Dusk. Build a fire before dark.');

    // Weather: long clear spells, then rain or drifting cloud.
    state.weather.t += dt;
    if (state.weather.t > state.weather.duration) {
      state.weather.t = 0;
      const roll = random.next();
      if (roll < 0.55) state.weather = { kind: 'clear', t: 0, duration: random.range(35, 60) };
      else if (roll < 0.8) state.weather = { kind: 'clouds', t: 0, duration: random.range(18, 30) };
      else {
        state.weather = { kind: 'rain', t: 0, duration: random.range(14, 24) };
        toast('Rain moves in. Fires burn faster.');
      }
    }
    if (state.weather.kind === 'rain' && random.next() < dt * 22) {
      state.particles.push({ x: random.range(0, FIELD.width), y: -8, vx: -26, vy: 420, life: 0, maxLife: 1.6, kind: 'rain', size: 2 });
    }
    if (phase === 'night' && random.next() < dt * 3) {
      state.particles.push({ x: random.range(0, FIELD.width), y: random.range(60, FIELD.height), vx: random.range(-8, 8), vy: random.range(-6, 6), life: 0, maxLife: random.range(1.5, 3), kind: 'firefly', size: 2 });
    }

    // Movement.
    const mx = input.moveX;
    const my = input.moveY;
    p.moving = mx !== 0 || my !== 0;
    if (p.moving) {
      const len = Math.hypot(mx, my);
      p.x += (mx / len) * PLAYER.speed * dt;
      p.y += (my / len) * PLAYER.speed * dt;
      p.face = Math.atan2(my, mx);
      p.x = Math.min(FIELD.width - 20, Math.max(20, p.x));
      p.y = Math.min(FIELD.height - 20, Math.max(76, p.y));
    }
    if (input.aimX !== undefined) p.face = Math.atan2(input.aimY - p.y, input.aimX - p.x);
    if (p.swingCd > 0) p.swingCd -= dt;
    if (p.swingT > 0) p.swingT -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (input.swing) events |= swing();
    if (input.feed) feedFire();
    if (input.cook) events |= cookMeal();
    if (input.eat) eat(input.eat);
    if (input.build) {
      const kind = input.build;
      if (state.buildMode !== kind) {
        state.buildMode = kind;
      } else if (state.ghost.ok && buildAt(kind, state.ghost.x, state.ghost.y)) {
        events |= EVENT_BUILD;
        state.buildMode = null;
      }
    }
    if (input.cancelBuild) state.buildMode = null;
    if (state.buildMode) {
      const gx = input.mouseX ?? p.x + Math.cos(p.face) * 90;
      const gy = input.mouseY ?? p.y + Math.sin(p.face) * 90;
      state.ghost.x = Math.min(FIELD.width - 40, Math.max(40, gx));
      state.ghost.y = Math.min(FIELD.height - 40, Math.max(96, gy));
      state.ghost.ok = canAfford(RECIPES[state.buildMode]) && dist(state.ghost.x, state.ghost.y, p.x, p.y) < 260;
    }

    // Hunger and health.
    p.hunger = Math.max(0, p.hunger - VITALS.hungerDrain * dt);
    const warmFire = nearestFire(p.x, p.y, FIRE.lightRadius * 0.8);
    if (p.hunger <= 0) p.hp -= VITALS.starveDrain * dt;
    else if (warmFire && warmFire.lit && p.hunger > 50) p.hp = Math.min(VITALS.maxHealth, p.hp + VITALS.warmRegen * dt);

    // Fires burn down; rain hurries them.
    for (const s of state.structures) {
      if (s.kind !== 'fire' || !s.lit) continue;
      s.fuel -= FIRE.burnRate * (state.weather.kind === 'rain' ? 2 : 1) * dt;
      if (random.next() < dt * 6) {
        state.particles.push({ x: s.x + random.range(-8, 8), y: s.y - 6, vx: random.range(-6, 6), vy: random.range(-46, -26), life: 0, maxLife: random.range(0.5, 1.1), kind: 'ember', size: random.range(1.5, 3) });
      }
      // Smoke curls off a lit fire: visual only, it never touches the rules.
      if (random.next() < dt * 2.2) {
        state.particles.push({ x: s.x + random.range(-4, 4), y: s.y - 16, vx: random.range(-5, 5), vy: random.range(-26, -16), life: 0, maxLife: random.range(1.4, 2.4), kind: 'smoke', size: random.range(3, 6) });
      }
      if (s.fuel <= 0) {
        s.lit = false;
        s.fuel = 0;
        toast('A campfire burns out. Feed it wood to relight.');
      }
    }

    stepWolves(dt);

    for (const pt of state.particles) {
      pt.life += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    state.particles = state.particles.filter((pt) => pt.life < pt.maxLife && pt.y < FIELD.height + 10);
    for (const t of state.toasts) t.t += dt;
    state.toasts = state.toasts.filter((t) => t.t < 4.5);

    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      state.cause = p.hunger <= 0 ? 'You starved under the cold stars.' : 'A wolf got you in the dark.';
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    swing,
    buildAt,
    feedFire,
    cookMeal,
    eat,
    canAfford,
    nearestFire,
    nearestResource,
    spawnWolf,
    spawnNightWolves,
    toast,
    phaseOf: () => phaseOf(state.time),
    lightOf: () => lightOf(state.time),
  };
}
