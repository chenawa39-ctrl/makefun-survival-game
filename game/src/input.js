// Keyboard and pointer input for Emberwild. Held keys steer; one-shot presses (swing, build,
// eat, cook, pause) are queued as flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. The mouse aims the axe and places buildings.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_FEED = 8;
export const ACTION_COOK = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SWING = new Set(['Space']);
const FEED = new Set(['KeyE']);
const COOK = new Set(['KeyC']);

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false };
  let actions = 0;
  let eatKind = null;
  let buildKind = null;
  let cancelBuild = false;
  let mouseX = 640;
  let mouseY = 360;
  let mouseDown = false;

  function aimFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * 1280;
    mouseY = ((event.clientY - rect.top) / rect.height) * 720;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (SWING.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWING;
    } else if (FEED.has(event.code)) {
      if (!event.repeat) actions |= ACTION_FEED;
    } else if (COOK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_COOK;
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) eatKind = 'berry';
    } else if (event.code === 'KeyF') {
      if (!event.repeat) eatKind = 'meal';
    } else if (event.code === 'Digit1') {
      if (!event.repeat) buildKind = 'fire';
    } else if (event.code === 'Digit2') {
      if (!event.repeat) buildKind = 'wall';
    } else if (event.code === 'Digit3') {
      if (!event.repeat) buildKind = 'torch';
    } else if (event.code === 'Escape') {
      cancelBuild = true;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
    mouseDown = false;
  });
  canvas.addEventListener('pointermove', aimFromEvent);
  canvas.addEventListener('pointerdown', (event) => {
    aimFromEvent(event);
    mouseDown = true;
    actions |= ACTION_SWING;
  });
  canvas.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  return {
    /** Steering from the held keys, each -1, 0 or 1. */
    moveX() {
      return (held.right ? 1 : 0) - (held.left ? 1 : 0);
    },
    moveY() {
      return (held.down ? 1 : 0) - (held.up ? 1 : 0);
    },
    mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
    /** The one-shot presses since the last call, as ACTION_* flags, plus eat/build intents. */
    takeActions() {
      const taken = actions;
      actions = 0;
      const eat = eatKind;
      eatKind = null;
      const build = buildKind;
      buildKind = null;
      const cancel = cancelBuild;
      cancelBuild = false;
      return { flags: taken, eat, build, cancel };
    },
  };
}
