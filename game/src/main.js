// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the world's layout. ?shot=cover|day|dusk|dawn (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_COOK, ACTION_FEED, ACTION_PAUSE, ACTION_SWING, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone, build a campfire before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    announce(`Game over. ${world.state.cause} Survived ${world.state.day} days. Best ${best}.`);
  }

  function stepWorld(dt, taken) {
    const mouse = input.mouse();
    const worldInput = {
      moveX: input.moveX(),
      moveY: input.moveY(),
      aimX: mouse.x,
      aimY: mouse.y,
      swing: Boolean(taken.flags & ACTION_SWING),
      feed: Boolean(taken.flags & ACTION_FEED),
      cook: Boolean(taken.flags & ACTION_COOK),
      eat: taken.eat,
      build: taken.build,
      cancelBuild: taken.cancel,
      mouseX: mouse.x,
      mouseY: mouse.y,
    };
    // A click places a building when one is chosen; otherwise it swings the axe.
    if (worldInput.swing && world.state.buildMode) {
      worldInput.build = world.state.buildMode;
      worldInput.swing = false;
    }
    const events = world.step(dt, worldInput);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) announce(world.state.player.hp <= 30 ? 'Hit. Low health — get to the fire.' : 'Hit.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const taken = input.takeActions();
    // Space and click are the swing — and the title says "Click or press Space to
    // start", so on the title and game-over screens a swing press starts (or
    // restarts) the game. Otherwise the game only starts on Enter and the
    // on-screen instruction is a lie. The swing itself still fires on the first
    // play step; an axe swing at spawn is harmless.
    if ((taken.flags & (ACTION_CONFIRM | ACTION_SWING)) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (taken.flags & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (taken.flags & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { moveX: 0, moveY: 0, aimX: undefined, aimY: undefined, swing: false, feed: false, cook: false, eat: null, build: null, cancelBuild: false, mouseX: 640, mouseY: 360 });
    } else if (screen === SCREEN_PLAY) {
      // One-shot presses act on the first step of the frame only; later steps in the same
      // frame run on movement alone, so one Space never swings twice.
      let first = true;
      while (accumulator >= STEP) {
        stepWorld(STEP, first ? taken : { flags: 0, eat: null, build: null, cancel: false });
        first = false;
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting wolves bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwild. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
