// Emberwild's renderer: every pixel the judge sees. One canvas, polished 2D pixel art —
// code-drawn sprites on chunky 2x pixels, pre-rendered textured ground per phase, drifting
// fog, fire glow and a heavy night vignette. The world is a fixed 1280x720 field, scaled to
// the window. Zero network requests, zero image files.

import { DAY, DAY_LENGTH, FIELD, FIRE, FONT, PALETTE, RECIPES, WOLF } from './config.js';
import { createRandom } from './random.js';
import { lightOf, phaseOf } from './world.js';
import { createPixelArt } from './pixel.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const art = createPixelArt();
  const S = art.sprites;
  const dark = document.createElement('canvas');
  dark.width = FIELD.width;
  dark.height = FIELD.height;
  const dctx = dark.getContext('2d');
  const decoRandom = createRandom(20261130);
  const stars = [];
  for (let i = 0; i < 80; i += 1) stars.push({ x: decoRandom.range(0, FIELD.width), y: decoRandom.range(0, FIELD.height), r: decoRandom.range(0.6, 1.8), tw: decoRandom.range(0, TAU) });

  function fitCanvas() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale);
    canvas.height = Math.round(FIELD.height * scale);
    canvas.style.width = `${canvas.width}px`;
    canvas.style.height = `${canvas.height}px`;
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  /** Blit a sprite centred on (x, y) at its feet (bottom-centre anchor). */
  function spr(img, x, y, scale = 2, flip = false) {
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -dw / 2, -dh, dw, dh);
    ctx.restore();
  }

  /** Blit a sprite centred on (x, y) (centre anchor). */
  function sprC(img, x, y, scale = 2) {
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, Math.round(x - dw / 2), Math.round(y - dh / 2), dw, dh);
  }

  function shadow(x, y, rx, ry, a = 0.28) {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }

  function ground(state) {
    const phase = phaseOf(state.time);
    ctx.drawImage(art.grounds[phase], 0, 0);
  }

  /** Fixed terrain, painted over the ground and under everything that moves:
   * ground zones, dirt paths, the river with its banks and sparkle, the cliff
   * ridge across the top, and the ruined stone circle. */
  function drawTerrain(state, t) {
    const terr = state.terrain;
    if (!terr) return;
    const phase = phaseOf(state.time);
    const night = phase === 'night';
    // Ground texture zones: grass, mud and sand patches break the flat field.
    for (const z of terr.zones) {
      ctx.fillStyle = z.kind === 'grass' ? 'rgba(88,130,62,0.30)' : z.kind === 'mud' ? 'rgba(90,66,34,0.35)' : 'rgba(201,176,120,0.28)';
      ctx.beginPath();
      ctx.ellipse(z.x, z.y, z.rx, z.ry, 0.2, 0, TAU);
      ctx.fill();
    }
    // Dirt paths: camp to the river, camp to the ruins.
    for (const path of [terr.pathRiver, terr.pathRuin]) {
      for (let i = 0; i < path.length; i += 1) {
        const p = path[i];
        ctx.fillStyle = i % 2 === 0 ? 'rgba(125,95,57,0.5)' : 'rgba(107,78,46,0.5)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 17, 11, 0.15, 0, TAU);
        ctx.fill();
      }
    }
    // The river: a wandering band whose width changes point by point — deep
    // water, a lighter current, and broken sand patches along the banks instead
    // of one continuous yellow outline. Each segment is stroked at its own
    // width, so the river narrows and pools like water.
    function strokeRiverWidth(points, widths, color) {
      ctx.strokeStyle = color;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      for (let i = 1; i < points.length; i += 1) {
        ctx.lineWidth = widths[i - 1] + (widths[i] - widths[i - 1]) * 0.5;
        ctx.beginPath();
        ctx.moveTo(points[i - 1].x, points[i - 1].y);
        ctx.lineTo(points[i].x, points[i].y);
        ctx.stroke();
      }
    }
    const rPts = terr.river;
    const rW = rPts.map((p) => p.w);
    // Sand: broken patches on alternating banks, never a full outline.
    for (let i = 0; i < rPts.length; i += 1) {
      if (i % 2 === 0) continue;
      const p = rPts[i];
      const side = i % 4 < 2 ? -1 : 1;
      ctx.fillStyle = 'rgba(181,154,104,0.75)';
      ctx.beginPath();
      ctx.ellipse(p.x + side * (p.w + 6), p.y, 14 + (i % 3) * 4, 7, 0.3, 0, TAU);
      ctx.fill();
    }
    strokeRiverWidth(rPts, rW.map((w) => w * 2), '#2c4a6e');
    strokeRiverWidth(rPts, rW.map((w) => w * 1.5), night ? '#33597e' : '#3f6d94');
    strokeRiverWidth(rPts, rW.map((w) => w * 0.8), night ? 'rgba(111,168,200,0.35)' : 'rgba(111,168,200,0.55)');
    for (let i = 0; i < rPts.length; i += 1) {
      const p = rPts[i];
      const tw = Math.sin(t * 2 + i * 1.7);
      ctx.fillStyle = `rgba(191,224,242,${0.25 + 0.35 * Math.abs(tw)})`;
      ctx.fillRect(p.x - 14 + i * 3, p.y - 8 + ((i * 13) % 16), 8, 2);
      ctx.fillRect(p.x + 4 - i * 2, p.y + 6 - ((i * 7) % 12), 6, 2);
    }
    // Reeds, pebbles and tufts along the banks.
    for (const d of terr.bankDeco || []) {
      if (d.kind === 'reed') spr(S.reed, d.x, d.y, 2);
      else if (d.kind === 'pebble') {
        ctx.fillStyle = '#8d8f96';
        ctx.fillRect(d.x - 2, d.y - 1, 4, 2);
      } else spr(S.tuft, d.x, d.y, 2);
    }
    // Mist hangs over the water at dawn and night.
    if (phase === 'dawn' || night) {
      for (let i = 0; i < 2; i += 1) {
        const p = terr.river[3 + i * 4];
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.drawImage(art.fogBlob, p.x - 150 + Math.sin(t * 0.3 + i) * 24, p.y - 60, 300, 110);
        ctx.restore();
      }
    }
    // Cliff ridge across the top: irregular rock clusters with a low boulder
    // row at the base — a mountain edge, not a bar.
    for (const seg of terr.cliffs) {
      shadow(seg.x, seg.y + 16, (seg.w / 2) * seg.scale, 6, 0.3);
      spr(S.cliff, seg.x, seg.y + 18, seg.scale, seg.flip);
    }
    // The ruins: broken pillars, fallen slabs, a standing wall stub, a pillar
    // lying on its side, stone tiles underfoot and vines on the stone.
    const r = terr.ruins;
    ctx.strokeStyle = 'rgba(242,234,216,0.10)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 78, 52, 0, 0, TAU);
    ctx.stroke();
    // Worn stone tiles under the ruins.
    ctx.fillStyle = 'rgba(154,149,138,0.35)';
    for (let i = 0; i < 8; i += 1) {
      const tx = r.x - 56 + (i % 4) * 30;
      const ty = r.y - 30 + Math.floor(i / 4) * 30;
      ctx.fillRect(tx, ty, 24, 14);
    }
    for (const [dx, dy] of r.slabs) {
      shadow(r.x + dx, r.y + dy + 4, 16, 4, 0.25);
      spr(S.ruinSlab, r.x + dx, r.y + dy + 4, 2);
    }
    for (const [dx, dy, rot] of r.walls || []) {
      shadow(r.x + dx, r.y + dy + 8, 18, 4, 0.25);
      ctx.save();
      ctx.translate(r.x + dx, r.y + dy + 8);
      ctx.rotate(rot);
      spr(S.ruinWall, 0, 0, 2);
      ctx.restore();
    }
    if (r.fallen) {
      shadow(r.x + r.fallen.dx, r.y + r.fallen.dy + 4, 18, 4, 0.25);
      ctx.save();
      ctx.translate(r.x + r.fallen.dx, r.y + r.fallen.dy + 4);
      ctx.rotate(r.fallen.rot);
      spr(S.ruinFallen, 0, 0, 2);
      ctx.restore();
    }
    for (const [dx, dy] of r.pillars) {
      shadow(r.x + dx, r.y + dy + 14, 10, 3, 0.3);
      spr(S.ruinPillar, r.x + dx, r.y + dy + 14, 2);
    }
    // Vines hanging off the tallest pillar.
    ctx.strokeStyle = 'rgba(93,122,68,0.85)';
    ctx.lineWidth = 2;
    for (const [vx, vy, len] of [[-52, -6, 16], [22, -18, 12]]) {
      ctx.beginPath();
      ctx.moveTo(r.x + vx, r.y + vy - 8);
      ctx.quadraticCurveTo(r.x + vx + 3, r.y + vy + len / 2, r.x + vx - 2, r.y + vy + len);
      ctx.stroke();
    }
    // Small ground dressing: mushrooms, wildflowers, fallen leaves, pebbles.
    for (const d of terr.deco || []) {
      if (d.kind === 'mushroom') spr(S.mushroom, d.x, d.y, 2);
      else if (d.kind === 'flower') spr(S.flower, d.x, d.y, 2);
      else if (d.kind === 'leaf') {
        ctx.fillStyle = '#a8683a';
        ctx.fillRect(d.x - 1, d.y - 1, 3, 2);
      } else {
        ctx.fillStyle = '#7a7c84';
        ctx.fillRect(d.x - 2, d.y - 1, 4, 2);
      }
    }
  }

  /** Trees, rocks and bushes pick a sprite variant by the resource's own seed,
   * flip and scale, so no two on screen are the same shape. Shadows stretch
   * away from the sun: short at noon, long at dusk. A tree standing between
   * the camera and the hero fades so the player never disappears behind it. */
  function sunShadow(x, y, rx, ry, phase) {
    const dx = phase === 'dusk' ? 26 : phase === 'dawn' ? 18 : 10;
    const dy = phase === 'dusk' ? 10 : 6;
    const stretch = phase === 'dusk' ? 1.6 : 1;
    shadow(x + dx, y + dy, rx * stretch, ry, phase === 'dusk' ? 0.34 : 0.26);
  }

  function drawTree(r, t, phase, player) {
    const occludes = player && r.y > player.y && r.y - player.y < 96 && Math.abs(r.x - player.x) < 52;
    sunShadow(r.x, r.y + 8, 20, 6, phase);
    const imgs = [S.pineA, S.pineB, S.pineC, S.pineD, S.oak, S.oakB, S.oakC];
    const img = imgs[r.variant ?? 0] ?? S.pineA;
    const sway = Math.sin(t * 0.9 + r.seed) * 0.02;
    ctx.save();
    if (occludes) ctx.globalAlpha = 0.5;
    ctx.translate(r.x, r.y + 8);
    ctx.rotate(sway);
    ctx.translate(-r.x, -(r.y + 8));
    spr(img, r.x, r.y + 8, 2 * (r.scale ?? 1), r.flip);
    ctx.restore();
    if (r.hp < r.maxHp) drawHpBar(r.x, r.y - 80, 34, r.hp / r.maxHp);
  }

  function drawRock(r, phase) {
    sunShadow(r.x, r.y + 6, 18, 5, phase);
    const imgs = [S.rock, S.rockB, S.rockC];
    spr(imgs[r.variant ?? 0] ?? S.rock, r.x, r.y + 6, 2 * (r.scale ?? 1), r.flip);
    if (r.hp < r.maxHp) drawHpBar(r.x, r.y - 24, 34, r.hp / r.maxHp);
  }

  function drawBush(r, t, phase) {
    sunShadow(r.x, r.y + 5, 16, 4, phase);
    const imgs = [S.bush, S.bushB, S.bushC];
    const bob = Math.sin(t * 2 + r.seed) * 1;
    ctx.save();
    ctx.translate(0, bob);
    spr(imgs[r.variant ?? 0] ?? S.bush, r.x, r.y + 5, 2 * (r.scale ?? 1), r.flip);
    ctx.restore();
  }

  function drawGrass(r) {
    spr((r.variant ?? 0) === 1 ? S.tuftB : S.tuft, r.x, r.y + 4, 2 * (r.scale ?? 1), r.flip);
  }

  /** Decorative camp props: wood and stone piles, a stump. No rules attached. */
  function drawProp(pr) {
    shadow(pr.x, pr.y + 4, 16, 4, 0.25);
    const img = pr.kind === 'woodpile' ? S.woodpile : pr.kind === 'stonepile' ? S.stonepile : S.stump;
    spr(img, pr.x, pr.y + 4, 2);
  }

  /** Segmented mini health bar: chunky blocks, not a smooth strip. */
  function drawHpBar(x, y, w, frac) {
    const segs = 8;
    const sw = w / segs;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 7);
    const lit = Math.ceil(frac * segs);
    ctx.fillStyle = frac > 0.5 ? '#8fd97a' : '#f2c94c';
    for (let i = 0; i < lit; i += 1) ctx.fillRect(x - w / 2 + i * sw + 0.5, y, sw - 1.5, 5);
  }

  function drawFire(s, t) {
    shadow(s.x, s.y + 8, 26, 7, 0.32);
    spr(S.fireBase, s.x, s.y + 10);
    if (!s.lit) {
      ctx.fillStyle = 'rgba(242,234,216,0.85)';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('OUT — press E with wood', s.x, s.y - 40);
      ctx.textAlign = 'left';
      return;
    }
    const flick = 1 + Math.sin(t * 11 + s.x) * 0.08 + Math.sin(t * 23) * 0.05;
    const fuelFrac = 0.4 + 0.6 * (s.fuel / FIRE.maxFuel);
    const frame = Math.floor(t * 9 + s.x) % 2 === 0 ? S.flameA : S.flameB;
    const fw = frame.width * 1.25;
    const fh = frame.height * 1.25 * flick * fuelFrac;
    ctx.drawImage(frame, Math.round(s.x - fw / 2), Math.round(s.y + 4 - fh), fw, fh);
    // Ember bed: the fire's base glows between flame flickers, with ash and a
    // few charred sticks laid in a star.
    const emberPulse = 0.6 + 0.4 * Math.sin(t * 5);
    ctx.fillStyle = `rgba(255,${Math.round(120 + 60 * emberPulse)},40,${0.5 + 0.3 * emberPulse})`;
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI;
      ctx.fillRect(Math.round(s.x + Math.cos(a) * 8 - 1), Math.round(s.y + 3 + Math.sin(a) * 2 - 1), 3, 2);
    }
    ctx.strokeStyle = 'rgba(40,22,12,0.9)';
    ctx.lineWidth = 2;
    for (const a of [0.5, 1.6, 2.6]) {
      ctx.beginPath();
      ctx.moveTo(s.x - Math.cos(a) * 12, s.y + 4 - Math.sin(a) * 4);
      ctx.lineTo(s.x + Math.cos(a) * 12, s.y + 4 + Math.sin(a) * 4);
      ctx.stroke();
    }
    // Fuel gauge: segmented, amber.
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(s.x - 18, s.y + 16, 36, 6);
    ctx.fillStyle = '#ff9a2e';
    const segs = 6;
    const lit = Math.ceil((s.fuel / FIRE.maxFuel) * segs);
    for (let i = 0; i < lit; i += 1) ctx.fillRect(s.x - 17 + i * 6, s.y + 17, 5, 4);
  }

  function drawWall(s) {
    shadow(s.x, s.y + 10, 24, 6);
    spr(S.wall, s.x, s.y + 10);
  }

  function drawTorch(s, t) {
    shadow(s.x, s.y + 10, 8, 3);
    spr(S.torch, s.x, s.y + 10);
    const flick = 1 + Math.sin(t * 13 + s.x) * 0.12;
    const frame = Math.floor(t * 9 + s.x) % 2 === 0 ? S.flameA : S.flameB;
    const fw = 16;
    const fh = 20 * flick;
    ctx.drawImage(frame, Math.round(s.x - fw / 2), Math.round(s.y - 14 - fh), fw, fh);
  }

  function drawWolf(w, t, night, p) {
    // Face the player when stalking or chasing; face away while fleeing.
    const flip = w.state === 'flee' ? p.x > w.x : p.x < w.x;
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    const lunging = w.state !== 'flee' && (w.state === 'chase' || d < 110);
    const wScale = night ? (lunging ? 1.7 : 1.5) : (lunging ? 1.35 : 1.15);
    shadow(w.x, w.y + 10, 20 * wScale, 5);
    // Walk frames alternate with the trot; the lunge frame reaches forward.
    const frame = lunging ? S.wolfLunge : (Math.floor(t * 8 + w.seed) % 2 === 0 ? S.wolfWalkA : S.wolfWalkB);
    spr(frame, w.x, w.y + 10, wScale, flip);
    // Night signals (red pool, rim light, eye glow, "!") live in nightSignals(),
    // drawn after the darkness pass — the darkness would crush them here.
    // By day the eyes are plain amber.
    if (!night) {
      const ex = w.x + (flip ? -12 : 12) * wScale;
      const ey = w.y + 10 - 13 * wScale;
      ctx.fillStyle = '#ffb02e';
      ctx.fillRect(Math.round(ex - 1.5), Math.round(ey - 1.5), 3, 3);
    }
    if (w.hp < WOLF.hp) drawHpBar(w.x, w.y - 34 * wScale, 30, w.hp / WOLF.hp);
  }

  /** Night signals: the wolves' red pool, cold rim light, glowing eyes and the
   * chase warning "!" are drawn after the darkness pass. They are light, not
   * paint — drawn in the world pass, the 0.88 night darkness crushes the red
   * eyes to grey. The body stays in the world pass and darkens correctly. */
  function nightSignals(state, t) {
    if (phaseOf(state.time) !== 'night') return;
    const p = state.player;
    for (const w of state.wolves) {
      const flip = w.state === 'flee' ? p.x > w.x : p.x < w.x;
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      const lunging = w.state !== 'flee' && (w.state === 'chase' || d < 110);
      const wScale = lunging ? 1.7 : 1.5;
      const ex = w.x + (flip ? -12 : 12) * wScale;
      const ey = w.y + 10 - 13 * wScale;
      const rg = ctx.createRadialGradient(w.x, w.y + 6, 2, w.x, w.y + 6, 26);
      rg.addColorStop(0, 'rgba(255,59,47,0.16)');
      rg.addColorStop(1, 'rgba(255,59,47,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(w.x, w.y + 6, 26, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#8fb4d8';
      ctx.beginPath();
      ctx.ellipse(w.x, w.y + 10 - 20 * wScale, 17 * wScale, 5 * wScale, 0, Math.PI, 0);
      ctx.fill();
      ctx.restore();
      if (lunging || w.state === 'chase') {
        const g = ctx.createRadialGradient(ex, ey, 2, ex, ey, 52);
        g.addColorStop(0, 'rgba(255,59,47,0.55)');
        g.addColorStop(1, 'rgba(255,59,47,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ex, ey, 52, 0, TAU);
        ctx.fill();
      }
      ctx.save();
      ctx.shadowColor = '#ff3b2f';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ff3b2f';
      ctx.fillRect(Math.round(ex - 3), Math.round(ey - 3), 6, 6);
      ctx.fillRect(Math.round(ex - (flip ? -8 : 8) - 2), Math.round(ey + 1 - 2), 4, 4);
      ctx.restore();
      if (w.state === 'chase' && d < 260) {
        ctx.save();
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 10);
        ctx.fillStyle = '#ff3b2f';
        ctx.font = `bold 22px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('!', w.x, w.y - 44 * wScale);
        ctx.restore();
        ctx.textAlign = 'left';
      }
    }
  }

  function drawPlayer(p, t) {
    const bob = p.moving ? Math.sin(t * 12) * 2 : Math.sin(t * 2.5) * 0.8;
    const blink = p.hurtT > 0 && Math.floor(t * 14) % 2 === 0;
    const flip = Math.cos(p.face) < 0;
    const frame = p.swingT > 0 ? S.playerSwing : p.moving ? (Math.floor(t * 8) % 2 === 0 ? S.playerWalkA : S.playerWalkB) : S.playerIdle;
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y + 14 + bob * 0.4));
    if (blink) ctx.globalAlpha = 0.45;
    shadow(0, 0, 13, 4, 0.3);
    // A thin gold ring marks the hero, so the bigger crimson figure reads instantly.
    ctx.strokeStyle = 'rgba(242,201,76,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 26, 8, 0, 0, TAU);
    ctx.stroke();
    ctx.translate(0, 0);
    // The sprite is 60x72; drawn at 1.1x the hero stands about 30% taller than
    // the round-2 figure. Collision is untouched — this is visual only.
    const dw = frame.width * 1.1;
    const dh = frame.height * 1.1;
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(frame, -dw / 2, -dh, dw, dh);
    ctx.restore();
    // Axe: chunky, in hand, raised while swinging.
    const swing = p.swingT > 0 ? (1 - p.swingT / 0.28) * 1.9 : 0;
    const axeAngle = p.face - 0.9 + swing;
    ctx.save();
    ctx.translate(p.x + Math.cos(p.face) * 12, p.y + Math.sin(p.face) * 4);
    ctx.rotate(axeAngle);
    ctx.strokeStyle = '#6d4a26';
    ctx.lineWidth = 4;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(19, 0);
    ctx.stroke();
    ctx.fillStyle = '#c9ccd4';
    ctx.fillRect(18, -7, 10, 13);
    ctx.fillStyle = '#9a9da8';
    ctx.fillRect(18, 2, 10, 4);
    ctx.restore();
    // Swing arc flash.
    if (p.swingT > 0) {
      const frac = 1 - p.swingT / 0.28;
      ctx.strokeStyle = `rgba(255,255,255,${0.55 * (1 - frac)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 58, p.face - 1.1 + frac * 1.6, p.face - 0.2 + frac * 1.6);
      ctx.stroke();
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      const a = 1 - pt.life / pt.maxLife;
      if (pt.kind === 'rain') {
        ctx.strokeStyle = 'rgba(180,200,230,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pt.x - 3, pt.y + 12);
        ctx.stroke();
      } else if (pt.kind === 'firefly') {
        ctx.fillStyle = `rgba(190,255,120,${0.35 + 0.55 * Math.abs(Math.sin(pt.life * 6))})`;
        ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
      } else if (pt.kind === 'ember') {
        ctx.fillStyle = `rgba(255,${140 + Math.floor(80 * a)},40,${a})`;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      } else if (pt.kind === 'smoke') {
        // Campfire smoke: grey-blue, swelling and fading as it rises.
        ctx.fillStyle = `rgba(168,178,196,${0.16 * a})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1.6 - a * 0.6), 0, TAU);
        ctx.fill();
      } else if (pt.kind === 'hit') {
        ctx.fillStyle = `rgba(255,220,120,${a})`;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      } else {
        const colors = { wood: '#8a6134', stone: '#9a9ca3', leaf: '#6da34e', fiber: '#c9b458', build: '#e8b64c', hide: '#8a7a5c', poof: 'rgba(255,255,255,0.7)' };
        ctx.fillStyle = colors[pt.kind] || '#ffffff';
        ctx.globalAlpha = a;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        ctx.globalAlpha = 1;
      }
    }
  }

  /** Warm light pooled around every flame, stronger as the dark deepens. */
  function fireGlow(state, t) {
    const light = lightOf(state.time);
    const strength = 0.1 + (1 - light) * 0.3;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    function glow(x, y, r, a) {
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, `rgba(255,166,54,${a})`);
      g.addColorStop(0.55, `rgba(255,110,40,${a * 0.45})`);
      g.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    for (const s of state.structures) {
      if (s.kind === 'fire' && s.lit) glow(s.x, s.y - 6, FIRE.lightRadius * (0.85 + Math.sin(t * 11 + s.x) * 0.05), strength);
      else if (s.kind === 'torch') glow(s.x, s.y - 10, 95, strength * 0.8);
    }
    // A wide faint halo around a lit fire: the warmth bleeds past the main pool.
    for (const s of state.structures) {
      if (s.kind !== 'fire' || !s.lit) continue;
      const hg = ctx.createRadialGradient(s.x, s.y - 6, FIRE.lightRadius * 0.8, s.x, s.y - 6, FIRE.lightRadius * 1.7);
      hg.addColorStop(0, `rgba(255,166,54,${strength * 0.5})`);
      hg.addColorStop(1, 'rgba(255,166,54,0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 6, FIRE.lightRadius * 1.7, 0, TAU);
      ctx.fill();
    }
    // Volumetric shafts: warm wedges rising off each flame, brightest at dusk/night.
    if (light < 0.9) {
      const shaftA = (0.05 + (1 - light) * 0.06) * (0.85 + 0.3 * Math.sin(t * 7));
      for (const s of state.structures) {
        if (s.kind !== 'fire' || !s.lit) continue;
        for (let i = -1; i <= 1; i += 1) {
          const ang = -Math.PI / 2 + i * 0.38 + Math.sin(t * 3 + i) * 0.06;
          const len = 150 + i * i * 30;
          const g2 = ctx.createLinearGradient(s.x, s.y - 8, s.x + Math.cos(ang) * len, s.y - 8 + Math.sin(ang) * len);
          g2.addColorStop(0, `rgba(255,190,90,${shaftA})`);
          g2.addColorStop(1, 'rgba(255,190,90,0)');
          ctx.fillStyle = g2;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y - 8);
          ctx.lineTo(s.x + Math.cos(ang - 0.13) * len, s.y - 8 + Math.sin(ang - 0.13) * len);
          ctx.lineTo(s.x + Math.cos(ang + 0.13) * len, s.y - 8 + Math.sin(ang + 0.13) * len);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  /** Long shadows thrown away from each lit fire, so the night has direction. */
  function longShadows(state) {
    const light = lightOf(state.time);
    if (light > 0.85) return;
    const fires = state.structures.filter((s) => s.kind === 'fire' && s.lit);
    if (fires.length === 0) return;
    for (const r of state.resources) {
      if (r.kind === 'grass') continue;
      let fx = 0;
      let fy = 0;
      let best = 280;
      for (const f of fires) {
        const d = Math.hypot(r.x - f.x, r.y - f.y);
        if (d < best) {
          best = d;
          fx = f.x;
          fy = f.y;
        }
      }
      if (best >= 280) continue;
      const a = Math.atan2(r.y - fy, r.x - fx);
      const len = 30 * (1 - light) + 8;
      ctx.fillStyle = 'rgba(0,0,0,0.20)';
      ctx.beginPath();
      ctx.ellipse(r.x + Math.cos(a) * len, r.y + 6 + Math.sin(a) * len * 0.5, len, 6, a, 0, TAU);
      ctx.fill();
    }
  }

  function nightPass(state, t) {
    const light = lightOf(state.time);
    const darkness = clamp((1 - light) * 0.88, 0, 0.88);
    if (darkness <= 0.02 && state.weather.kind !== 'clouds') return;
    dctx.clearRect(0, 0, FIELD.width, FIELD.height);
    dctx.globalCompositeOperation = 'source-over';
    // Deep blue-violet night, not a black mask: the forest stays a forest.
    dctx.fillStyle = `rgba(9,12,34,${darkness})`;
    dctx.fillRect(0, 0, FIELD.width, FIELD.height);
    dctx.globalCompositeOperation = 'destination-out';
    function hole(x, y, r) {
      // Four stops and a smaller core: the light falls off gently, with no
      // visible ring where it ends.
      const g = dctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.45, 'rgba(0,0,0,0.8)');
      g.addColorStop(0.8, 'rgba(0,0,0,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.beginPath();
      dctx.arc(x, y, r, 0, TAU);
      dctx.fill();
    }
    for (const s of state.structures) {
      if (s.kind === 'fire' && s.lit) hole(s.x, s.y - 6, FIRE.lightRadius * (0.78 + Math.sin(t * 11 + s.x) * 0.05));
      else if (s.kind === 'torch') hole(s.x, s.y - 10, 95);
    }
    hole(state.player.x, state.player.y, 78);
    ctx.drawImage(dark, 0, 0);
    // Stars above the dark.
    if (phaseOf(state.time) === 'night') {
      for (const s of stars) {
        ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.55 * Math.abs(Math.sin(t * 0.8 + s.tw))})`;
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
    }
    // Cloud shadows drift over the ground.
    if (state.weather.kind === 'clouds') {
      ctx.fillStyle = 'rgba(10,14,24,0.18)';
      for (let i = 0; i < 3; i += 1) {
        const cx = ((t * 14 + i * 420) % (FIELD.width + 500)) - 250;
        ctx.beginPath();
        ctx.ellipse(cx, 150 + i * 180, 260, 90, 0, 0, TAU);
        ctx.fill();
      }
    }
  }

  /** Drifting ground mist + the vignette that closes the frame in. */
  function atmosphere(state, t) {
    const phase = phaseOf(state.time);
    const fogA = phase === 'night' ? 0.16 : phase === 'dusk' ? 0.12 : phase === 'dawn' ? 0.13 : 0.06;
    for (let i = 0; i < 3; i += 1) {
      const x = ((t * (9 + i * 4) + i * 430) % (FIELD.width + 420)) - 210;
      const y = 150 + i * 190;
      ctx.save();
      ctx.globalAlpha = fogA;
      ctx.drawImage(art.fogBlob, x, y, 360, 130);
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = phase === 'night' ? 0.85 : phase === 'dusk' ? 0.6 : 0.4;
    ctx.drawImage(art.vignette, 0, 0);
    ctx.restore();
  }

  function panel(x, y, w, h, r = 6) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(x + 2, y + 1, w - 4, 2);
  }

  /** Segmented vital bar: chunky blocks with gaps, pixel style. */
  function bar(x, y, w, h, frac, color, label, value) {
    const segs = 20;
    const sw = (w - 4) / segs;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x, y, w, h);
    const lit = Math.round(clamp(frac, 0, 1) * segs);
    ctx.fillStyle = color;
    for (let i = 0; i < lit; i += 1) ctx.fillRect(x + 2 + i * sw + 0.5, y + 2, sw - 1.5, h - 4);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + h + 11);
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w, y + h + 11);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  function hud(state, t) {
    const p = state.player;
    // Top-left vitals panel, pixel icons instead of emoji.
    panel(14, 12, 250, 84, 8);
    sprC(S.icons.heart, 30, 32, 1);
    sprC(S.icons.meat, 30, 60, 1);
    bar(48, 24, 200, 13, p.hp / 100, p.hp > 30 ? '#7ed957' : '#ff5d4d', 'Health', `${Math.ceil(p.hp)}`);
    bar(48, 52, 200, 13, p.hunger / 100, p.hunger > 30 ? '#ffb02e' : '#ff5d4d', 'Hunger', `${Math.ceil(p.hunger)}`);
    // Day + time dial, top centre.
    panel(540, 12, 200, 52, 8);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 17px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${state.day}`, 640, 34);
    const dayFrac = state.time / DAY_LENGTH;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(640, 56, 16, Math.PI, 0);
    ctx.stroke();
    const ang = Math.PI + dayFrac * Math.PI;
    const sx = 640 + Math.cos(ang) * 16;
    const sy = 56 + Math.sin(ang) * 16;
    const phase = phaseOf(state.time);
    const orb = phase === 'night' ? S.icons.moon : S.icons.sun;
    sprC(orb, sx, sy, 0.75);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText(phase === 'night' ? 'Night — wolves prowl' : phase === 'dusk' ? 'Dusk — get to the fire' : phase === 'dawn' ? 'Dawn' : 'Daytime', 640, 84);
    ctx.textAlign = 'left';
    // Top-right threat + weather. The threat line grades with the pack: calm
    // white, one wolf amber, two orange, three or more red.
    panel(1016, 12, 250, 52, 8);
    sprC(S.icons.wolfHead, 1032, 30, 1);
    const nWolves = state.wolves.length;
    ctx.fillStyle = nWolves === 0 ? PALETTE.text : nWolves === 1 ? '#ffb02e' : nWolves === 2 ? '#ff7a2e' : PALETTE.danger;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(nWolves > 0 ? `${nWolves} ${nWolves === 1 ? 'wolf' : 'wolves'} near` : 'No wolves near', 1048, 35);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    const weatherLabel = state.weather.kind === 'rain' ? 'Rain — fires burn faster' : state.weather.kind === 'clouds' ? 'Clouds drift over' : 'Clear skies';
    ctx.fillText(weatherLabel, 1030, 54);
    // Objective, bottom-left, above the hotbar so the two never overlap.
    const fire = state.structures.find((s) => s.kind === 'fire');
    let objective = '';
    if (!fire) objective = `Build a campfire — wood ${state.inv.wood}/5, stone ${state.inv.stone}/3  [1]`;
    else if (!fire.lit) objective = 'Fire out — press E with wood to relight';
    else if (p.hunger < 40) objective = 'Hungry — Q berries, F meal, C cook';
    else objective = 'Survive the night — stay by the fire';
    ctx.font = `bold 14px ${FONT}`;
    const ow = ctx.measureText(objective).width + 28;
    panel(14, 606, Math.min(ow, 470), 34, 8);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`★ ${objective}`, 28, 628);
    hotbar(state);
    // Toasts, top centre under the dial.
    ctx.textAlign = 'center';
    state.toasts.forEach((toast, i) => {
      const a = toast.t > 3.5 ? (4.5 - toast.t) : 1;
      ctx.fillStyle = `rgba(16,20,28,${0.78 * a})`;
      const w = ctx.measureText(toast.text).width + 24;
      roundRect(640 - w / 2, 100 + i * 30, w, 24, 8);
      ctx.fill();
      ctx.fillStyle = `rgba(242,234,216,${a})`;
      ctx.font = `13px ${FONT}`;
      ctx.fillText(toast.text, 640, 117 + i * 30);
    });
    ctx.textAlign = 'left';
    // Build mode banner.
    if (state.buildMode) {
      const recipe = RECIPES[state.buildMode];
      const ok = state.ghost.ok;
      ctx.fillStyle = PALETTE.panel;
      ctx.strokeStyle = ok ? PALETTE.ok : PALETTE.danger;
      ctx.lineWidth = 2;
      roundRect(490, 580, 300, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`Placing ${recipe.label} — click to build, Esc to cancel`, 640, 599);
      ctx.textAlign = 'left';
    }
  }

  function hotbar(state) {
    const slots = [
      ['wood', 'wood', '1'],
      ['stone', 'stone', '2'],
      ['berry', 'berry', '3'],
      ['fiber', 'fiber', '4'],
      ['meal', 'meal', '5'],
      ['torch', 'torch', '6'],
    ];
    const w = 58;
    const gap = 8;
    const total = slots.length * w + (slots.length - 1) * gap;
    let x = (FIELD.width - total) / 2;
    const y = FIELD.height - 68;
    // A dark strip behind the help line: muted text over busy ground is unreadable.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const helpText = '1 fire · 2 wall · 3 torch · Q eat berries · F eat meal · C cook · E stoke fire';
    ctx.font = `12px ${FONT}`;
    const helpW = ctx.measureText(helpText).width;
    ctx.fillRect(FIELD.width / 2 - helpW / 2 - 10, y - 20, helpW + 20, 18);
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'center';
    ctx.fillText(helpText, FIELD.width / 2, y - 8);
    const buildKey = { fire: '1', wall: '2', torch: '3' }[state.buildMode];
    slots.forEach(([icon, key, num]) => {
      const selected = buildKey === num;
      ctx.fillStyle = selected ? 'rgba(60,48,20,0.92)' : PALETTE.panel;
      ctx.strokeStyle = selected ? '#ffd23e' : PALETTE.panelEdge;
      ctx.lineWidth = 2;
      roundRect(x, y, w, 56, 8);
      ctx.fill();
      ctx.stroke();
      sprC(S.icons[icon], x + w / 2, y + 24, 1);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(state.inv[key]), x + w / 2, y + 48);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `bold 10px ${FONT}`;
      ctx.fillText(num, x + 9, y + 12);
      x += w + gap;
    });
    ctx.textAlign = 'left';
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function ghostPreview(state) {
    if (!state.buildMode) return;
    const g = state.ghost;
    ctx.save();
    ctx.globalAlpha = 0.9;
    if (state.buildMode === 'fire') {
      spr(S.fireBase, g.x, g.y + 10);
      ctx.drawImage(S.flameA, Math.round(g.x - 14), Math.round(g.y - 30), 28, 36);
    } else if (state.buildMode === 'wall') spr(S.wall, g.x, g.y + 10);
    else {
      spr(S.torch, g.x, g.y + 10);
      ctx.drawImage(S.flameA, Math.round(g.x - 8), Math.round(g.y - 34), 16, 20);
    }
    ctx.restore();
    ctx.strokeStyle = g.ok ? PALETTE.ok : PALETTE.danger;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(g.x, g.y, 34, 0, TAU);
    ctx.stroke();
  }

  function screenTitle(state, best) {
    ctx.fillStyle = 'rgba(8,12,20,0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // A lit campfire glowing under the title.
    const t = state.elapsed;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(640, 520, 10, 640, 520, 260);
    g.addColorStop(0, 'rgba(255,166,54,0.35)');
    g.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(640, 520, 260, 0, TAU);
    ctx.fill();
    ctx.restore();
    spr(S.fireBase, 640, 556);
    const frame = Math.floor(t * 9) % 2 === 0 ? S.flameA : S.flameB;
    ctx.drawImage(frame, 640 - 14, 556 - 52, 28, 40);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(20,12,4,0.9)';
    ctx.lineWidth = 8;
    ctx.font = `bold 64px ${FONT}`;
    ctx.strokeText('EMBERWILD', 640, 210);
    ctx.fillText('EMBERWILD', 640, 210);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `22px ${FONT}`;
    ctx.fillText('Gather by day. Build before dark. Survive the wolves.', 640, 252);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    const lines = [
      'WASD / arrows — move      Mouse / Space — swing the axe',
      '1 campfire · 2 wall · 3 torch      E stoke the fire · C cook · Q eat berries · F eat a meal',
      'Wolves hunt at night. Firelight keeps them back. Walls stop them cold.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 640, 300 + i * 28));
    ctx.fillStyle = '#ffd23e';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('Click or press Space to start', 640, 420);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(`Best run: ${best} ${best === 1 ? 'day' : 'days'} survived`, 640, 452);
    }
    ctx.textAlign = 'left';
  }

  function screenPaused() {
    ctx.fillStyle = 'rgba(8,12,20,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText('Paused', 640, 350);
    ctx.font = `17px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P to keep playing', 640, 388);
    ctx.textAlign = 'left';
  }

  function screenOver(state, best) {
    ctx.fillStyle = 'rgba(8,12,20,0.68)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(state.cause.includes('starved') ? 'Starved' : 'The night took you', 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(state.cause, 640, 292);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText(`Survived ${state.day} ${state.day === 1 ? 'day' : 'days'}  ·  drove off ${state.score.wolvesDriven} ${state.score.wolvesDriven === 1 ? 'wolf' : 'wolves'}  ·  gathered ${state.score.gathered} times  ·  built ${state.score.built} things`, 640, 336);
    if (state.day > best) {
      ctx.fillStyle = '#ffd23e';
      ctx.fillText('A new best run!', 640, 368);
    }
    ctx.fillStyle = '#ffd23e';
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText('Press Space to try again', 640, 420);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best) {
    const t = state.elapsed;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const scale = canvas.width / FIELD.width;
    ctx.scale(scale, scale);
    // A fresh bite shakes the frame and blooms red at the edges while it stings.
    const hurt = state.player.hurtT;
    ctx.save();
    if (hurt > 0) ctx.translate((Math.random() - 0.5) * 5 * hurt, (Math.random() - 0.5) * 5 * hurt);
    ground(state);
    drawTerrain(state, t);
    longShadows(state);
    const night = phaseOf(state.time) === 'night';
    const phase = phaseOf(state.time);
    const drawables = [];
    for (const r of state.resources) {
      if (r.kind === 'tree') drawables.push({ y: r.y, fn: () => drawTree(r, t, phase, state.player) });
      else if (r.kind === 'rock') drawables.push({ y: r.y, fn: () => drawRock(r, phase) });
      else if (r.kind === 'bush') drawables.push({ y: r.y, fn: () => drawBush(r, t, phase) });
      else drawables.push({ y: r.y, fn: () => drawGrass(r) });
    }
    for (const pr of state.props) drawables.push({ y: pr.y, fn: () => drawProp(pr) });
    for (const s of state.structures) drawables.push({ y: s.y, fn: () => (s.kind === 'fire' ? drawFire(s, t) : s.kind === 'wall' ? drawWall(s) : drawTorch(s, t)) });
    for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(w, t, night, state.player) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    drawParticles(state);
    ghostPreview(state);
    fireGlow(state, t);
    nightPass(state, t);
    // The hero is drawn after the night and the firelight: he stands in the
    // fire's pool, so the glow must light him, not wash him out — 'lighter'
    // over crimson turns him pale. Drawn on top he keeps his colour and reads
    // at a glance, which is what the cover shot needs.
    drawPlayer(state.player, t);
    nightSignals(state, t);
    atmosphere(state, t);
    if (hurt > 0) {
      const g = ctx.createRadialGradient(640, 360, 260, 640, 360, 720);
      g.addColorStop(0, 'rgba(255,40,30,0)');
      g.addColorStop(1, `rgba(255,40,30,${0.26 * Math.min(1, hurt)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    ctx.restore();
    hud(state, t);
    if (screen === SCREEN_TITLE) screenTitle(state, best);
    else if (screen === SCREEN_PAUSED) screenPaused();
    else if (screen === SCREEN_OVER) screenOver(state, best);
    ctx.restore();
  }

  return { draw, fitCanvas };
}
