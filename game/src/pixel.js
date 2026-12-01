// Emberwild's pixel art: every sprite is drawn in code, pixel by pixel, on small offscreen
// canvases — the game ships zero image files and makes zero network requests. One unified
// palette, chunky 2x pixels, dithered shading. Sprites are built once at load and blitted;
// the ground is pre-rendered per phase (day / dusk / night / dawn) so the field has texture
// instead of a flat slab of colour.

import { FIELD } from './config.js';
import { createRandom } from './random.js';

const TAU = Math.PI * 2;

/** One canvas of w x h device pixels, with its 2d context. */
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

/** Fill one sprite pixel. */
function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** Build a sprite from rows of characters: each char is one pixel, looked up in `colors`. */
function fromRows(rows, colors, scale = 2) {
  const h = rows.length;
  const w = rows[0].length;
  const [c, ctx] = mkCanvas(w * scale, h * scale);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const col = colors[rows[y][x]];
      if (col) px(ctx, x * scale, y * scale, scale, scale, col);
    }
  }
  return c;
}

// ---------------------------------------------------------------- palette ---
// One moody forest palette: deep moss days, amber dusks, cold indigo nights.

const C = {
  // Ground.
  gDay: '#4e6e35', gDayDark: '#435f2d', gDayLight: '#5d8142',
  gDusk: '#6e5a33', gDuskDark: '#5d4b2a', gDuskLight: '#7d6a3e',
  gNight: '#1b2334', gNightDark: '#151b29', gNightLight: '#232d42',
  gDawn: '#3d5a44', gDawnDark: '#334c39', gDawnLight: '#4a6a51',
  dirt: '#7d5f39', dirtDark: '#6b4e2e', dirtLight: '#8f7146',
  // Foliage.
  pine: '#2e5d33', pineDark: '#22451f', pineLight: '#3f7a44', pineHi: '#5a9a58',
  oak: '#55793a', oakDark: '#425f2c', oakLight: '#6a9248',
  trunk: '#5d4126', trunkDark: '#4a3018',
  rock: '#8d8f96', rockDark: '#66686e', rockLight: '#a9abb2',
  berry: '#d1545f', berryHi: '#e87a85', bush: '#3a632c', bushDark: '#2c4d22',
  grass: '#79a854', grassDark: '#5d8a42', flower: '#e8e4f2', flowerCore: '#f2c94c',
  // People and beasts.
  cloak: '#c2452d', cloakDark: '#8f2f1d', cloakLight: '#e0654a',
  skin: '#f0c98f', skinDark: '#d9a86a',
  hood: '#5d3a20',
  axeWood: '#6d4a26', axeHead: '#c9ccd4', axeHeadDark: '#9a9da8',
  wolf: '#6e7484', wolfDark: '#4a4f5c', wolfLight: '#8b91a3', wolfBelly: '#a8aec0',
  eyeNight: '#ff3b2f', eyeDay: '#ffb02e',
  // Fire.
  fireCore: '#ffe066', fireMid: '#ff7b2f', fireEdge: '#e83e1f', ember: '#ff9a2e',
  log: '#5d4126', logDark: '#4a3018', logEnd: '#8a6134',
  stone: '#7a7c84', stoneDark: '#5d5f66', stoneLight: '#9a9ca3',
  // Food and craft.
  wood: '#8a6134', woodDark: '#6b4a26', woodLight: '#a87c48',
  meal: '#e8b64c', bowl: '#7a4a2b', leaf: '#6da34e', fiber: '#c9b458',
};

// ------------------------------------------------------------ ground --------
// Pre-rendered 1280x720 fields: dithered pixel noise, soft darker patches, grass blades,
// pebbles and flowers baked in, and the worn dirt clearing at the camp's heart. One canvas
// per phase, built once, blitted every frame.

function hexRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(rgb, f) {
  return [Math.min(255, Math.round(rgb[0] * f)), Math.min(255, Math.round(rgb[1] * f)), Math.min(255, Math.round(rgb[2] * f))];
}

function buildGround(base, dark, light) {
  const [c, ctx] = mkCanvas(FIELD.width, FIELD.height);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const rnd = createRandom(20261130);
  // Soft darker patches so the field reads in layers.
  for (let i = 0; i < 46; i += 1) {
    const x = rnd.range(0, FIELD.width);
    const y = rnd.range(60, FIELD.height);
    const rx = rnd.range(40, 130);
    const ry = rnd.range(22, 60);
    ctx.fillStyle = rnd.next() < 0.5 ? dark : base;
    ctx.globalAlpha = 0.16 + rnd.next() * 0.14;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rnd.next() * TAU, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The worn camp clearing: one irregular blob, not concentric ellipses — its edge
  // wanders like trampled ground, with a darker heart and a lighter worn rim.
  const clearRnd = createRandom(777);
  const clearPts = [];
  for (let i = 0; i <= 26; i += 1) {
    const a = (i / 26) * TAU;
    const r = 1 + (clearRnd.next() - 0.5) * 0.42;
    clearPts.push([640 + Math.cos(a) * 168 * r, 432 + Math.sin(a) * 104 * r]);
  }
  function blobPath(pts) {
    ctx.beginPath();
    ctx.moveTo((pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2);
    for (let i = 0; i < pts.length - 1; i += 1) {
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    }
    ctx.closePath();
  }
  ctx.fillStyle = '#7d5f39';
  ctx.globalAlpha = 0.85;
  blobPath(clearPts);
  ctx.fill();
  ctx.fillStyle = '#6b4e2e';
  ctx.globalAlpha = 0.5;
  ctx.save();
  ctx.translate(640, 432);
  ctx.scale(0.72, 0.72);
  ctx.translate(-640, -432);
  blobPath(clearPts);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#8f7146';
  ctx.globalAlpha = 0.3;
  ctx.save();
  ctx.translate(640, 432);
  ctx.scale(0.45, 0.45);
  ctx.translate(-640, -432);
  blobPath(clearPts);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  // Pixel dither: 2x2 blocks in exactly two fixed colours, so the field has grain the PNG
  // can still compress (per-pixel random RGB triples blew every screenshot past 256 KiB).
  // Kept sparse on purpose: too much grain reads as cheap noise.
  for (let i = 0; i < 6500; i += 1) {
    const x = Math.floor(rnd.range(0, FIELD.width - 2) / 2) * 2;
    const y = Math.floor(rnd.range(0, FIELD.height - 2) / 2) * 2;
    ctx.fillStyle = rnd.next() < 0.55 ? dark : light;
    ctx.globalAlpha = 0.35 + rnd.next() * 0.3;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  // Dirt speckle inside the clearing, grass blades and pebbles outside it — plus
  // fallen leaves, mushrooms and wildflowers so the ground is not one flat tone.
  for (let i = 0; i < 420; i += 1) {
    const a = rnd.next() * TAU;
    const rr = Math.sqrt(rnd.next());
    const x = 640 + Math.cos(a) * rr * 160;
    const y = 432 + Math.sin(a) * rr * 96;
    ctx.fillStyle = rnd.next() < 0.5 ? '#5d4423' : '#9a7d4f';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x | 0, y | 0, 2, 2);
  }
  for (let i = 0; i < 150; i += 1) {
    const a = rnd.next() * TAU;
    const rr = Math.sqrt(rnd.next());
    const x = 640 + Math.cos(a) * rr * 170;
    const y = 432 + Math.sin(a) * rr * 104;
    ctx.fillStyle = rnd.next() < 0.5 ? '#a8683a' : '#c2703a';
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x | 0, y | 0, 3, 2);
  }
  for (let i = 0; i < 260; i += 1) {
    const x = rnd.range(8, FIELD.width - 8);
    const y = rnd.range(70, FIELD.height - 8);
    if ((x - 640) ** 2 / 168 ** 2 + (y - 432) ** 2 / 104 ** 2 < 1) continue;
    ctx.globalAlpha = 0.75;
    if (rnd.next() < 0.55) {
      // Grass blade cluster.
      ctx.fillStyle = rnd.next() < 0.5 ? C.grass : C.grassDark;
      const s = 0.7 + rnd.next() * 0.7;
      ctx.fillRect(x, y - 7 * s, 2, 7 * s);
      ctx.fillRect(x + 3, y - 5 * s, 2, 5 * s);
      ctx.fillRect(x - 3, y - 4 * s, 2, 4 * s);
    } else if (rnd.next() < 0.5) {
      ctx.fillStyle = '#3a3f4a';
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x, y, 3, 2);
    } else {
      ctx.fillStyle = C.flower;
      ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = C.flowerCore;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  return c;
}

// ------------------------------------------------------------ fog & vignette --

function buildFogBlob() {
  const [c, ctx] = mkCanvas(360, 130);
  const g = ctx.createRadialGradient(180, 65, 8, 180, 65, 175);
  g.addColorStop(0, 'rgba(200,214,235,0.55)');
  g.addColorStop(0.55, 'rgba(200,214,235,0.22)');
  g.addColorStop(1, 'rgba(200,214,235,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 360, 130);
  return c;
}

function buildVignette() {
  const [c, ctx] = mkCanvas(FIELD.width, FIELD.height);
  const g = ctx.createRadialGradient(640, 360, 300, 640, 360, 760);
  g.addColorStop(0, 'rgba(4,6,12,0)');
  g.addColorStop(0.72, 'rgba(4,6,12,0.10)');
  g.addColorStop(1, 'rgba(4,6,12,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  return c;
}

export function createPixelArt() {
  const grounds = {
    day: buildGround(C.gDay, C.gDayDark, C.gDayLight),
    dusk: buildGround(C.gDusk, C.gDuskDark, C.gDuskLight),
    night: buildGround(C.gNight, C.gNightDark, C.gNightLight),
    dawn: buildGround(C.gDawn, C.gDawnDark, C.gDawnLight),
  };
  const fogBlob = buildFogBlob();
  const vignette = buildVignette();
  return { C, grounds, fogBlob, vignette, fromRows, sprites: buildSprites() };
}

// ------------------------------------------------------------ sprites -------
// Every creature and prop is a tiny pixel canvas, built once. Sprites are drawn at 2x
// with smoothing off, so the pixels stay chunky on screen.

function R(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x | 0, y | 0, w, h);
}

/** Dithered ellipse blob: lit on the left, shaded right and below, speckled. */
function blob(ctx, cx, cy, rx, ry, base, dark, light, hi, rnd) {
  for (let y = -ry; y <= ry; y += 1) {
    for (let x = -rx; x <= rx; x += 1) {
      const e = (x / rx) ** 2 + (y / ry) ** 2;
      if (e > 1) continue;
      let col = base;
      if (x < -rx * 0.5) col = light;
      else if (x > rx * 0.5 || y > ry * 0.55) col = dark;
      else if (rnd.next() < 0.1) col = rnd.next() < 0.5 ? dark : light;
      else if (rnd.next() < 0.03) col = hi;
      R(ctx, cx + x, cy + y, 1, 1, col);
    }
  }
}

function pineSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(26, 40);
  R(ctx, 11, 31, 4, 9, C.trunkDark);
  R(ctx, 12, 31, 2, 9, C.trunk);
  const tiers = [[3, 13, 4, 19], [11, 22, 6, 22], [20, 31, 8, 24]];
  for (const [top, bot, w0, w1] of tiers) {
    for (let y = top; y <= bot; y += 1) {
      const f = (y - top) / Math.max(1, bot - top);
      const w = w0 + (w1 - w0) * f;
      const x0 = Math.round(13 - w / 2 + (rnd.next() < 0.35 ? (rnd.next() < 0.5 ? -1 : 1) : 0));
      const x1 = Math.round(13 + w / 2);
      for (let x = x0; x <= x1; x += 1) {
        let col = C.pine;
        if (x <= x0 + 1) col = C.pineLight;
        else if (x >= x1 - 1) col = C.pineDark;
        else if (rnd.next() < 0.09) col = C.pineDark;
        else if (rnd.next() < 0.05) col = C.pineHi;
        R(ctx, x, y, 1, 1, col);
      }
    }
  }
  return c;
}

function oakSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(28, 38);
  R(ctx, 12, 20, 4, 18, C.trunkDark);
  R(ctx, 13, 20, 2, 18, C.trunk);
  blob(ctx, 14, 11, 12, 9, C.oak, C.oakDark, C.oakLight, '#7fa854', rnd);
  blob(ctx, 8, 15, 6, 5, C.oak, C.oakDark, C.oakLight, '#7fa854', rnd);
  blob(ctx, 20, 15, 6, 5, C.oak, C.oakDark, C.oakLight, '#7fa854', rnd);
  return c;
}

function rockSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(24, 14);
  blob(ctx, 12, 8, 11, 6, C.rock, C.rockDark, C.rockLight, '#c9ccd4', rnd);
  R(ctx, 6, 3, 3, 1, C.rockLight);
  R(ctx, 15, 4, 2, 1, C.rockLight);
  return c;
}

function bushSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(26, 16);
  blob(ctx, 8, 9, 7, 6, C.bush, C.bushDark, '#4a7a38', '#5a9a58', rnd);
  blob(ctx, 17, 9, 7, 6, C.bush, C.bushDark, '#4a7a38', '#5a9a58', rnd);
  blob(ctx, 13, 6, 6, 5, C.bush, C.bushDark, '#4a7a38', '#5a9a58', rnd);
  for (const [x, y] of [[5, 7], [11, 4], [17, 5], [21, 9], [9, 11]]) {
    R(ctx, x, y, 2, 2, C.berry);
    R(ctx, x, y, 1, 1, C.berryHi);
  }
  return c;
}

function tuftSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(10, 8);
  for (let i = 0; i < 4; i += 1) {
    const x = 1 + i * 2 + Math.floor(rnd.next() * 2);
    const h = 4 + Math.floor(rnd.next() * 4);
    R(ctx, x, 8 - h, 1, h, rnd.next() < 0.5 ? C.grass : C.grassDark);
  }
  return c;
}

// ------------------------------------------------------- variants -----------
// Same species, different silhouettes: no two trees or stones on screen are alike.
// Each variant is seeded, so the same world always grows the same shapes.

function pineCSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(26, 48);
  R(ctx, 11, 39, 4, 9, C.trunkDark);
  R(ctx, 12, 39, 2, 9, C.trunk);
  const tiers = [[2, 12, 3, 15], [9, 20, 5, 18], [17, 29, 7, 21], [26, 39, 9, 24]];
  for (const [top, bot, w0, w1] of tiers) {
    for (let y = top; y <= bot; y += 1) {
      const f = (y - top) / Math.max(1, bot - top);
      const w = w0 + (w1 - w0) * f;
      const x0 = Math.round(13 - w / 2 + (rnd.next() < 0.3 ? (rnd.next() < 0.5 ? -1 : 1) : 0));
      const x1 = Math.round(13 + w / 2);
      for (let x = x0; x <= x1; x += 1) {
        let col = '#27543a';
        if (x <= x0 + 1) col = '#3a7a4a';
        else if (x >= x1 - 1) col = '#1d4030';
        else if (rnd.next() < 0.08) col = '#1d4030';
        else if (rnd.next() < 0.05) col = '#4a9a58';
        R(ctx, x, y, 1, 1, col);
      }
    }
  }
  return c;
}

function oakBSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(28, 38);
  R(ctx, 12, 20, 4, 18, C.trunkDark);
  R(ctx, 13, 20, 2, 18, C.trunk);
  // Autumn oak: warm orange-red flecks through the green.
  blob(ctx, 14, 11, 12, 9, C.oak, C.oakDark, C.oakLight, '#c2703a', rnd);
  blob(ctx, 8, 15, 6, 5, C.oak, C.oakDark, C.oakLight, '#c2703a', rnd);
  blob(ctx, 20, 15, 6, 5, C.oak, C.oakDark, C.oakLight, '#c2703a', rnd);
  for (let i = 0; i < 7; i += 1) {
    R(ctx, Math.floor(rnd.range(5, 22)), Math.floor(rnd.range(4, 16)), 1, 1, rnd.next() < 0.5 ? '#d98a4a' : '#b85a2e');
  }
  return c;
}

function rockBSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(18, 20);
  blob(ctx, 9, 11, 8, 9, C.rock, C.rockDark, C.rockLight, '#c9ccd4', rnd);
  R(ctx, 5, 4, 2, 1, C.rockLight);
  R(ctx, 11, 3, 2, 1, C.rockLight);
  R(ctx, 4, 12, 2, 3, C.rockDark);
  return c;
}

function rockCSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(30, 10);
  blob(ctx, 15, 6, 14, 4, C.rock, C.rockDark, C.rockLight, '#c9ccd4', rnd);
  R(ctx, 8, 3, 3, 1, C.rockLight);
  R(ctx, 19, 4, 2, 1, C.rockLight);
  R(ctx, 12, 7, 5, 1, C.rockDark);
  return c;
}

function bushBSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(26, 16);
  blob(ctx, 8, 9, 7, 6, C.bush, C.bushDark, '#4a7a38', '#5a9a58', rnd);
  blob(ctx, 17, 9, 7, 6, C.bush, C.bushDark, '#4a7a38', '#5a9a58', rnd);
  blob(ctx, 13, 6, 6, 5, C.bush, C.bushDark, '#4a7a38', '#5a9a58', rnd);
  // White and pink blossoms instead of berries.
  for (const [x, y] of [[5, 7], [11, 4], [17, 5], [21, 9], [9, 11], [14, 9]]) {
    R(ctx, x, y, 2, 2, rnd.next() < 0.5 ? '#f2e4f2' : '#e89ab0');
    R(ctx, x, y, 1, 1, '#f2c94c');
  }
  return c;
}

function bushCSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(24, 15);
  blob(ctx, 7, 8, 6, 5, '#4a7038', '#38542a', '#5d8a46', '#6da34e', rnd);
  blob(ctx, 16, 8, 6, 5, '#4a7038', '#38542a', '#5d8a46', '#6da34e', rnd);
  blob(ctx, 12, 5, 5, 4, '#4a7038', '#38542a', '#5d8a46', '#6da34e', rnd);
  return c;
}

function tuftBSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(12, 10);
  for (let i = 0; i < 5; i += 1) {
    const x = 1 + i * 2 + Math.floor(rnd.next() * 2);
    const h = 6 + Math.floor(rnd.next() * 4);
    R(ctx, x, 10 - h, 1, h, rnd.next() < 0.5 ? '#8fbf62' : C.grassDark);
    if (rnd.next() < 0.4) R(ctx, x, 10 - h, 1, 1, '#f2c94c');
  }
  return c;
}

// Tall thin pine: a narrow spire for grove edges and the riverbank.
function pineDSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(20, 52);
  R(ctx, 9, 43, 3, 9, C.trunkDark);
  R(ctx, 9, 43, 2, 9, C.trunk);
  const tiers = [[2, 14, 2, 11], [11, 24, 4, 14], [21, 34, 6, 17], [31, 43, 8, 19]];
  for (const [top, bot, w0, w1] of tiers) {
    for (let y = top; y <= bot; y += 1) {
      const f = (y - top) / Math.max(1, bot - top);
      const w = w0 + (w1 - w0) * f;
      const x0 = Math.round(10 - w / 2 + (rnd.next() < 0.3 ? (rnd.next() < 0.5 ? -1 : 1) : 0));
      const x1 = Math.round(10 + w / 2);
      for (let x = x0; x <= x1; x += 1) {
        let col = '#2a5233';
        if (x <= x0 + 1) col = '#3f7a44';
        else if (x >= x1 - 1) col = '#1e4230';
        else if (rnd.next() < 0.08) col = '#1e4230';
        else if (rnd.next() < 0.05) col = '#5a9a58';
        R(ctx, x, y, 1, 1, col);
      }
    }
  }
  return c;
}

// Wide flat oak: a broad low canopy, the shade tree of the clearing.
function oakCSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(36, 32);
  R(ctx, 16, 16, 4, 16, C.trunkDark);
  R(ctx, 17, 16, 2, 16, C.trunk);
  blob(ctx, 18, 10, 16, 8, C.oak, C.oakDark, C.oakLight, '#7fa854', rnd);
  blob(ctx, 9, 13, 7, 5, C.oak, C.oakDark, C.oakLight, '#7fa854', rnd);
  blob(ctx, 27, 13, 7, 5, C.oak, C.oakDark, C.oakLight, '#7fa854', rnd);
  return c;
}

function reedSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(12, 20);
  for (let i = 0; i < 4; i += 1) {
    const x = 1 + i * 3;
    const h = 12 + Math.floor(rnd.next() * 7);
    R(ctx, x, 20 - h, 1, h, rnd.next() < 0.5 ? '#5d8a42' : '#7a9a4e');
    if (rnd.next() < 0.5) {
      R(ctx, x - 1, 20 - h - 2, 3, 2, '#8a6a3a');
    }
  }
  return c;
}

function mushroomSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(10, 10);
  R(ctx, 4, 5, 2, 5, '#e8dcc0');
  R(ctx, 1, 2, 8, 4, '#c25a3a');
  R(ctx, 2, 2, 2, 2, '#f2e4f2');
  R(ctx, 6, 3, 2, 2, '#f2e4f2');
  R(ctx, 4, 4, 2, 1, '#c25a3a');
  return c;
}

function flowerSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(8, 10);
  R(ctx, 3, 4, 1, 6, '#5d8a42');
  const petal = rnd.next() < 0.5 ? '#f2e4f2' : '#e89ab0';
  R(ctx, 2, 1, 4, 3, petal);
  R(ctx, 3, 2, 2, 1, '#f2c94c');
  return c;
}

// ------------------------------------------------------- terrain & props ----

function cliffSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(120, 40);
  // An irregular rock cluster, not a bar: three uneven peaks with a jagged
  // skyline, cracks, moss and a dark base — the same seed, the same mountain.
  const peaks = [22, 58, 94];
  for (let p = 0; p < 3; p += 1) {
    const cx = peaks[p] + Math.floor(rnd.next() * 8 - 4);
    const top = 6 + Math.floor(rnd.next() * 7);
    const half = 20 + Math.floor(rnd.next() * 9);
    for (let x = cx - half; x <= cx + half; x += 1) {
      if (x < 0 || x >= 120) continue;
      const f = 1 - Math.abs(x - cx) / half;
      const yTop = Math.round(top + (1 - f) * 22 + Math.sin(x * 0.35 + seed) * 2);
      for (let y = yTop; y < 40; y += 1) {
        let col = '#6e6a63';
        if (y < yTop + 3) col = '#9a958a';
        else if (y > 33) col = '#45413c';
        else if ((y - yTop) % 8 < 2) col = '#7d786e';
        else if (rnd.next() < 0.04) col = '#8f8a80';
        else if (rnd.next() < 0.05) col = '#5d7a44';
        R(ctx, x, y, 1, 1, col);
      }
      // A crack running down one flank.
      if (p === 1 && x === cx + 6) {
        for (let y = yTop + 4; y < 34; y += 2) R(ctx, x + ((y % 4) - 1), y, 1, 2, '#3a3630');
      }
    }
  }
  // Scree at the base.
  for (let i = 0; i < 12; i += 1) {
    R(ctx, Math.floor(rnd.range(4, 116)), 38, 2, 2, rnd.next() < 0.5 ? '#5d5f66' : '#8d8f96');
  }
  return c;
}

function ruinWallSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(34, 20);
  // A standing stub of ancient wall: two courses of blocks, broken top, moss.
  for (let y = 6; y < 20; y += 1) {
    for (let x = 0; x < 34; x += 1) {
      if (y < 10 && (x < 6 || x > 26)) continue;
      let col = '#9a958a';
      if (x < 3) col = '#b5b0a4';
      else if (x > 30) col = '#6e6a60';
      else if (y % 7 < 1) col = '#7d786e';
      else if (x % 11 < 1) col = '#7d786e';
      R(ctx, x, y, 1, 1, col);
    }
  }
  R(ctx, 2, 6, 3, 2, '#9a958a');
  R(ctx, 20, 8, 2, 2, '#5d7a44');
  R(ctx, 8, 12, 2, 2, '#5d7a44');
  return c;
}

function ruinFallenSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(34, 12);
  // A pillar lying on its side, half sunk, moss on the shaded flank.
  for (let x = 0; x < 34; x += 1) {
    for (let y = 3; y < 11; y += 1) {
      let col = '#9a958a';
      if (y < 5) col = '#b5b0a4';
      else if (y > 8) col = '#6e6a60';
      else if (x % 9 < 1) col = '#7d786e';
      R(ctx, x, y, 1, 1, col);
    }
  }
  R(ctx, 1, 3, 3, 2, '#9a958a');
  R(ctx, 30, 3, 3, 2, '#9a958a');
  R(ctx, 10, 8, 3, 2, '#5d7a44');
  R(ctx, 22, 9, 2, 2, '#5d7a44');
  return c;
}

function ruinPillarSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(14, 34);
  const top = 4 + Math.floor(rnd.next() * 6);
  for (let y = top; y < 34; y += 1) {
    for (let x = 2; x < 12; x += 1) {
      let col = '#9a958a';
      if (x < 4) col = '#b5b0a4';
      else if (x > 9) col = '#6e6a60';
      else if ((y - top) % 8 < 1) col = '#7d786e';
      R(ctx, x, y, 1, 1, col);
    }
  }
  // Jagged broken top + moss.
  R(ctx, 2, top, 3, 2, '#9a958a');
  R(ctx, 8, top - 1, 3, 2, '#9a958a');
  R(ctx, 3, top + 2, 2, 2, '#5d7a44');
  R(ctx, 9, top + 5, 2, 2, '#5d7a44');
  return c;
}

function ruinSlabSprite(seed) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(30, 10);
  for (let x = 0; x < 30; x += 1) {
    for (let y = 0; y < 10; y += 1) {
      let col = '#9a958a';
      if (y < 2) col = '#b5b0a4';
      else if (y > 7) col = '#6e6a60';
      else if (x % 10 < 1) col = '#7d786e';
      R(ctx, x, y, 1, 1, col);
    }
  }
  R(ctx, 6, 2, 3, 2, '#5d7a44');
  R(ctx, 20, 5, 2, 2, '#5d7a44');
  return c;
}

function woodpileSprite() {
  const [c, ctx] = mkCanvas(30, 14);
  // Two rows of log ends: rings visible, bark dark.
  const ends = [[5, 9], [12, 9], [19, 9], [25, 9], [8, 4], [15, 4], [22, 4]];
  for (const [x, y] of ends) {
    R(ctx, x - 3, y - 3, 6, 6, C.woodDark);
    R(ctx, x - 2, y - 2, 4, 4, C.logEnd);
    R(ctx, x - 1, y - 1, 2, 2, '#c9a86a');
    R(ctx, x, y, 1, 1, C.woodDark);
  }
  return c;
}

function stonepileSprite() {
  const rnd = createRandom(7);
  const [c, ctx] = mkCanvas(26, 14);
  blob(ctx, 8, 9, 7, 5, C.stone, C.stoneDark, C.stoneLight, '#c9ccd4', rnd);
  blob(ctx, 17, 9, 6, 5, C.stone, C.stoneDark, C.stoneLight, '#c9ccd4', rnd);
  blob(ctx, 13, 5, 5, 4, C.stone, C.stoneDark, C.stoneLight, '#c9ccd4', rnd);
  return c;
}

function stumpSprite() {
  const [c, ctx] = mkCanvas(16, 12);
  R(ctx, 2, 6, 12, 6, C.logDark);
  R(ctx, 3, 6, 10, 5, C.log);
  R(ctx, 3, 6, 10, 1, C.logEnd);
  R(ctx, 5, 7, 2, 2, '#c9a86a');
  R(ctx, 9, 8, 2, 2, '#c9a86a');
  R(ctx, 13, 6, 2, 2, '#5d8a42');
  return c;
}

// ------------------------------------------------------------- player -------
// The hero, drawn big: 30x36 rows at 2x — a bright crimson cloak, a bedroll on the
// shoulder, a leather strap and belt, gold hem trim. Boots and hem shift per frame.
// At 60x72 device pixels the hero reads at a glance against the green forest.
const PLAYER_ROWS = [
  '..............................',
  '..............................',
  '...........hhhhhh.............',
  '..........hhhhhhhh............',
  '.........hhhhhhhhhh...........',
  '.........hhhhhhhhhh...........',
  '.........hhSSSSSSSh...........',
  '.........hhSESSSESh...........',
  '.........hhSSSSSSSh...........',
  '..........hhhhhhhh............',
  '........KKKKKKKKKKKK..........',
  '.......BKKKKKKKKKKKKB.........',
  '.......BKKKKKKKKKKKKB.........',
  '.......BKKKKDKKKKKKB..........',
  '.......BKKKKDKKKKKKB..........',
  '.......LKKKDKKKKKKKL..........',
  '.......LKKKDKKKKKKKL..........',
  '.......LKKKKDKKKKKKL..........',
  '.......LKKKKDKKKKKKL..........',
  '.......LKKKKKKKKKKKL..........',
  '.......LKKKKKKKKKKKL..........',
  '.......LKDDDDDDDDKKL..........',
  '.......LKKKKKKKKKKKL..........',
  '.......LKKKKKKKKKKKL..........',
  '.......LKKKKKKKKKKKL..........',
  '.......LTTTTTTTTTTTL..........',
  '.......LKKKKKKKKKKKL..........',
  '.......LKKKKKKKKKKKL..........',
  '........OOOO....OOOO..........',
  '........OOOO....OOOO..........',
  '........OOOO....OOOO..........',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
  '..............................',
];
const PLAYER_COLORS = { h: C.hood, S: C.skin, E: '#241a12', K: C.cloak, k: C.cloakDark, L: C.cloakLight, B: '#a87c48', D: '#3a2a18', T: '#f2c94c', O: '#2e2018' };

function playerSprite(shiftBoots) {
  // shiftBoots: -1 / 0 / 1 — walk frames shift the boots and hem; 0 is idle.
  const rows = PLAYER_ROWS.map((r) => r);
  if (shiftBoots !== 0) {
    const a = '.......OOOO....OOOO...........';
    const b = '.........OOOO....OOOO.........';
    rows[28] = shiftBoots < 0 ? a : b;
    rows[29] = shiftBoots < 0 ? a : b;
    rows[30] = shiftBoots < 0 ? a : b;
  }
  return fromRows(rows, PLAYER_COLORS, 2);
}

function leanSprite(src, dxTop, dxBottom) {
  const [c, ctx] = mkCanvas(src.width, src.height);
  const mid = Math.floor(src.height * 0.36);
  ctx.drawImage(src, 0, 0, src.width, mid, dxTop, 0, src.width, mid);
  ctx.drawImage(src, 0, mid, src.width, src.height - mid, dxBottom, mid, src.width, src.height - mid);
  return c;
}

// --------------------------------------------------------------- wolf -------
// The wolf, drawn procedurally so it has a real body: tail, four legs, a head
// with ears and a snout, and a stretched low lunge pose. Two walk frames shift
// the legs; the lunge frame reaches forward. Drawn at 2x in the renderer, the
// body reads even when the screenshot is shrunk to a quarter.
function wolfSpriteFrame(seed, lunge, trot) {
  const rnd = createRandom(seed);
  const [c, ctx] = mkCanvas(40, 22);
  const stretch = lunge ? 1.2 : 1;
  const cx = 18;
  const cy = 11;
  // Tail: raised, two segments, darker tip.
  R(ctx, 2, 5, 2, 5, C.wolfDark);
  R(ctx, 4, 3, 2, 4, C.wolfDark);
  R(ctx, 4, 3, 2, 1, C.wolfLight);
  // Four legs: trot offsets in the walk frames, reaching in the lunge.
  const legXs = [8, 14, 22, 28];
  const offs = lunge ? [3, 1, -3, -5] : [trot, -trot, -trot, trot];
  for (let i = 0; i < 4; i += 1) {
    R(ctx, legXs[i] + offs[i], 15, 2, 6, C.wolfDark);
    R(ctx, legXs[i] + offs[i], 20, 2, 1, '#2e2a26');
  }
  // Body: dithered grey, lighter along the back, dark belly.
  blob(ctx, cx, cy, Math.round(11 * stretch), 5, C.wolf, C.wolfDark, C.wolfLight, '#a8aec0', rnd);
  blob(ctx, cx, cy + 2, Math.round(9 * stretch), 2, C.wolfBelly, C.wolfDark, C.wolfBelly, C.wolfBelly, rnd);
  // Head: forward and low when lunging, with ears, snout and nose.
  const hx = lunge ? 33 : 31;
  const hy = lunge ? 11 : 7;
  blob(ctx, hx, hy, 5, 4, C.wolf, C.wolfDark, C.wolfLight, '#a8aec0', rnd);
  R(ctx, hx + 4, hy - 1, 4, 3, C.wolfDark);
  R(ctx, hx + 7, hy - 1, 2, 2, '#2e2a26');
  R(ctx, hx - 3, hy - 6, 2, 3, C.wolfDark);
  R(ctx, hx + 1, hy - 6, 2, 3, C.wolfDark);
  R(ctx, hx - 3, hy - 6, 1, 1, C.wolfLight);
  return c;
}

function wolfSprite() {
  return wolfSpriteFrame(5, false, 0);
}

function wolfLungeSprite() {
  return wolfSpriteFrame(5, true, 0);
}

// --------------------------------------------------------------- fire -------
const FLAME_A = [
  '......EE......',
  '.....EEEE.....',
  '....EEEMEE....',
  '....EMMMME....',
  '...EMMMMMME...',
  '...EMMCCMME...',
  '..EMMCCCCMME..',
  '..EMCCCCCCME..',
  '..MMCCCCCCMM..',
  '..MMCCCCCCMM..',
  '..EMCCCCCCME..',
  '...EMMMMMME...',
  '...EMMMMMME...',
  '....EMMMME....',
  '.....EEEE.....',
];
const FLAME_B = [
  '.....EE.......',
  '....EEEE......',
  '...EEEMEE.....',
  '...EMMMME.....',
  '..EMMMMMME....',
  '..EMMCCMME....',
  '.EMMCCCCMME...',
  '.EMCCCCCCME...',
  '.MMCCCCCCMM...',
  '.MMCCCCCCMM...',
  '.EMCCCCCCME...',
  '..EMMMMMME....',
  '..EMMMMMME....',
  '...EMMMME.....',
  '....EEEE......',
];
const FLAME_COLORS = { E: C.fireEdge, M: C.fireMid, C: C.fireCore };

function fireBaseSprite() {
  const [c, ctx] = mkCanvas(36, 16);
  // Stone ring.
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * TAU;
    const x = 18 + Math.cos(a) * 14;
    const y = 9 + Math.sin(a) * 5;
    R(ctx, x - 2, y - 2, 4, 4, C.stoneDark);
    R(ctx, x - 2, y - 2, 3, 2, C.stoneLight);
  }
  // Crossed logs.
  R(ctx, 8, 10, 20, 3, C.logDark);
  R(ctx, 9, 11, 18, 1, C.log);
  R(ctx, 10, 6, 3, 8, C.logDark);
  R(ctx, 24, 6, 3, 8, C.logDark);
  R(ctx, 8, 10, 2, 2, C.logEnd);
  R(ctx, 26, 10, 2, 2, C.logEnd);
  return c;
}

function torchSprite() {
  const [c, ctx] = mkCanvas(10, 24);
  R(ctx, 4, 10, 2, 14, C.logDark);
  R(ctx, 4, 10, 1, 14, C.log);
  R(ctx, 3, 8, 4, 3, '#3a2a18');
  R(ctx, 3, 8, 4, 1, '#6b4a26');
  return c;
}

function wallSprite() {
  const [c, ctx] = mkCanvas(48, 28);
  // Three log courses with end grain, pointed posts at both ends, rope wraps
  // and moss — a wall that reads as built, and links cleanly to the next.
  for (let row = 0; row < 3; row += 1) {
    const y = 5 + row * 7;
    R(ctx, 4, y, 40, 6, C.woodDark);
    R(ctx, 4, y, 40, 2, C.woodLight);
    R(ctx, 4, y + 4, 40, 2, C.woodDark);
    R(ctx, 6, y + 2, 36, 1, C.wood);
    // End grain on each course.
    R(ctx, 5, y + 1, 3, 3, C.logEnd);
    R(ctx, 6, y + 2, 1, 1, C.woodDark);
    R(ctx, 40, y + 1, 3, 3, C.logEnd);
  }
  // Pointed posts.
  for (const x of [2, 43]) {
    R(ctx, x, 2, 4, 24, C.logDark);
    R(ctx, x + 1, 2, 2, 24, C.log);
    R(ctx, x + 1, 0, 2, 3, C.logEnd);
    R(ctx, x, 24, 4, 2, C.logDark);
  }
  // Rope wraps crossing the face.
  ctx.fillStyle = '#c9b458';
  for (let i = 0; i < 3; i += 1) {
    const x = 14 + i * 12;
    ctx.fillRect(x, 6, 1, 18);
    ctx.fillRect(x + 1, 7, 1, 16);
  }
  R(ctx, 12, 3, 5, 2, C.grassDark);
  R(ctx, 30, 3, 4, 2, C.grass);
  return c;
}

// -------------------------------------------------------------- icons -------
function iconSprite(rows, colors) {
  return fromRows(rows, colors, 2);
}

const ICONS = {
  wood: [
    '............',
    '..WWWWWWWW..',
    '.WOOOOOOOW..',
    '.WOOWOWOWW..',
    '.WOOOOOOOW..',
    '..WWWWWWWW..',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
  ],
  stone: [
    '............',
    '.....SS.....',
    '....SSSS....',
    '...SSLLSS...',
    '...SSSSSS...',
    '..SSSSSSSS..',
    '..SSSSSSSS..',
    '...SSSSSS...',
    '............',
    '............',
    '............',
    '............',
  ],
  berry: [
    '............',
    '....GG......',
    '...GGGG.....',
    '....BB.BB...',
    '...BBBBBB...',
    '...BBHBBB...',
    '....BBBB....',
    '............',
    '............',
    '............',
    '............',
    '............',
  ],
  fiber: [
    '....Y.......',
    '.....Y......',
    '....Y.Y.....',
    '.....Y.Y....',
    '....Y...Y...',
    '...Y...Y....',
    '....Y.Y.....',
    '.....Y......',
    '............',
    '............',
    '............',
    '............',
  ],
  meal: [
    '............',
    '............',
    '....SS......',
    '.....SS.....',
    '..MMMMMMMM..',
    '..MOOOOOOM..',
    '..MMMMMMMM..',
    '...MMMMMM...',
    '............',
    '............',
    '............',
    '............',
  ],
  torch: [
    '.....F......',
    '....FFF.....',
    '....FCF.....',
    '....FFF.....',
    '.....F......',
    '.....W......',
    '.....W......',
    '.....W......',
    '............',
    '............',
    '............',
    '............',
  ],
  heart: [
    '............',
    '............',
    '..HH..HH....',
    '.HHHHHHHH...',
    '.HHHHHHHH...',
    '..HHHHHH....',
    '...HHHH.....',
    '....HH......',
    '............',
    '............',
    '............',
    '............',
  ],
  meat: [
    '............',
    '............',
    '....MMMM....',
    '...MMMMMM...',
    '...MMMMMM...',
    '....MMMM....',
    '.....MM.....',
    '....BB......',
    '............',
    '............',
    '............',
    '............',
  ],
  wolfHead: [
    '............',
    '............',
    '..E......E..',
    '..EE....EE..',
    '..WWWWWWWW..',
    '..WWWWWWWW..',
    '...WWWWWW...',
    '....W..W....',
    '............',
    '............',
    '............',
    '............',
  ],
  sun: [
    '.....Y......',
    '..Y..Y..Y...',
    '...YYYYY....',
    '..YYYYYYY...',
    '..YYYCYYY...',
    '..YYYYYYY...',
    '...YYYYY....',
    '..Y..Y..Y...',
    '.....Y......',
    '............',
    '............',
    '............',
  ],
  moon: [
    '............',
    '......MM....',
    '....MMMM....',
    '....MMMM....',
    '....MMMM....',
    '....MMMM....',
    '......MM....',
    '............',
    '............',
    '............',
    '............',
    '............',
  ],
};
const ICON_COLORS = {
  W: C.woodDark, O: C.wood, S: C.stone, L: C.stoneLight,
  G: C.bush, B: C.berry, H: C.berryHi, Y: C.fiber,
  M: C.meal, F: C.fireMid, C: C.fireCore, E: C.wolfDark,
};

export function buildSprites() {
  const icons = {};
  for (const [k, rows] of Object.entries(ICONS)) icons[k] = iconSprite(rows, ICON_COLORS);
  const playerIdle = playerSprite(0);
  return {
    pineA: pineSprite(11),
    pineB: pineSprite(47),
    pineC: pineCSprite(83),
    pineD: pineDSprite(121),
    oak: oakSprite(23),
    oakB: oakBSprite(61),
    oakC: oakCSprite(149),
    reed: reedSprite(21),
    mushroom: mushroomSprite(33),
    flower: flowerSprite(55),
    rock: rockSprite(31),
    rockB: rockBSprite(53),
    rockC: rockCSprite(97),
    bush: bushSprite(17),
    bushB: bushBSprite(41),
    bushC: bushCSprite(71),
    tuft: tuftSprite(5),
    tuftB: tuftBSprite(13),
    cliff: cliffSprite(20261130),
    ruinPillar: ruinPillarSprite(3),
    ruinSlab: ruinSlabSprite(9),
    ruinWall: ruinWallSprite(17),
    ruinFallen: ruinFallenSprite(23),
    woodpile: woodpileSprite(),
    stonepile: stonepileSprite(),
    stump: stumpSprite(),
    playerIdle,
    playerWalkA: playerSprite(-1),
    playerWalkB: playerSprite(1),
    playerSwing: leanSprite(playerIdle, 2, 4),
    wolf: wolfSprite(),
    wolfWalkA: wolfSpriteFrame(5, false, 1),
    wolfWalkB: wolfSpriteFrame(5, false, -1),
    wolfLunge: wolfLungeSprite(),
    flameA: fromRows(FLAME_A, FLAME_COLORS, 2),
    flameB: fromRows(FLAME_B, FLAME_COLORS, 2),
    fireBase: fireBaseSprite(),
    torch: torchSprite(),
    wall: wallSprite(),
    icons,
  };
}
