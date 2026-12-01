// Emberwild: every tuning number and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: dawn, day, dusk and night, in seconds. */
export const DAY = { dawn: 20, day: 90, dusk: 20, night: 70 };
export const DAY_LENGTH = DAY.dawn + DAY.day + DAY.dusk + DAY.night;

export const PLAYER = {
  radius: 16,
  speed: 205,
  swingRange: 96,
  swingArc: 1.9,
  swingTime: 0.28,
  swingCooldown: 0.34,
  invulnerable: 1.2,
  gatherRange: 104,
};

export const VITALS = {
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger drained per second. */
  hungerDrain: 0.42,
  /** Health drained per second while starving. */
  starveDrain: 2.2,
  /** Health regained per second while fed and warm by a fire. */
  warmRegen: 1.4,
};

export const RESOURCE = {
  tree: { hits: 3, yield: { wood: 3 }, radius: 26 },
  rock: { hits: 4, yield: { stone: 3 }, radius: 24 },
  bush: { hits: 1, yield: { berry: 3 }, radius: 22 },
  grass: { hits: 1, yield: { fiber: 2 }, radius: 18 },
};

export const RECIPES = {
  fire: { cost: { wood: 5, stone: 3 }, label: 'Campfire', key: '1' },
  wall: { cost: { wood: 4 }, label: 'Wooden wall', key: '2' },
  torch: { cost: { wood: 2, fiber: 1 }, label: 'Torch', key: '3' },
};

export const FIRE = {
  /** Light radius of a campfire, in pixels. */
  lightRadius: 230,
  /** Fuel burned per second (doubled in rain). */
  burnRate: 0.12,
  /** Fuel one wood adds when fed to a fire. */
  woodFuel: 30,
  maxFuel: 100,
  /** Wolves keep this far from a burning fire. */
  wolfKeepOut: 150,
};

export const WOLF = {
  radius: 15,
  speed: 178,
  hp: 3,
  biteDamage: 12,
  biteCooldown: 1.0,
  /** Distance at which a wolf starts its chase. */
  chaseRange: 380,
  /** Distance at which a wolf gives up and stalks. */
  loseRange: 520,
};

export const WORLD = {
  trees: 26,
  rocks: 8,
  bushes: 10,
  grass: 14,
};

export const PALETTE = {
  dayGround: '#4e6e35',
  dayGroundDark: '#435f2d',
  duskGround: '#6e5a33',
  nightGround: '#1b2334',
  dirt: '#7d5f39',
  dirtDark: '#6b4e2e',
  dirtLight: '#8f7146',
  // River, banks and cliffs.
  riverDeep: '#2c4a6e',
  river: '#3f6d94',
  riverLight: '#6fa8c8',
  riverSpark: '#bfe0f2',
  sand: '#c9b078',
  sandDark: '#a98f5c',
  cliff: '#6e6a63',
  cliffDark: '#4e4a44',
  cliffLight: '#8f8a80',
  ruin: '#9a958a',
  ruinDark: '#6e6a60',
  ruinMoss: '#5d7a44',
  // Hero cloak: bright crimson so the player reads at a glance.
  heroCloak: '#c2452d',
  heroCloakDark: '#8f2f1d',
  heroCloakLight: '#e0654a',
  heroTrim: '#f2c94c',
  pine: '#2e5d33',
  pineDark: '#22451f',
  oak: '#55793a',
  oakDark: '#425f2c',
  rock: '#8d8f96',
  rockDark: '#66686e',
  berry: '#d1545f',
  berryBush: '#3a632c',
  grassTuft: '#79a854',
  player: '#e8b64c',
  playerCloak: '#6e4426',
  wolf: '#6e7484',
  wolfDark: '#4a4f5c',
  fireCore: '#ffe066',
  fireMid: '#ff7b2f',
  fireEdge: '#e83e1f',
  torchFlame: '#ffb02e',
  panel: 'rgba(10, 14, 22, 0.85)',
  panelEdge: 'rgba(216, 178, 90, 0.45)',
  text: '#f2ead8',
  muted: '#c9bda0',
  danger: '#ff5d4d',
  ok: '#8fd97a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberwild.best';
