// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch itself, inside the crowd stands. */
export const PITCH = { x: 70, y: 84, width: 1140, height: 552 };
/** Goal mouth half-width, in pixels, around the pitch centre line. */
export const GOAL_HALF = 52;
/** Goal line x for each end: home defends the left goal, away the right. */
export const GOAL_X = { left: PITCH.x, right: PITCH.x + PITCH.width };
export const CENTRE_Y = PITCH.y + PITCH.height / 2;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match, in seconds of play. */
export const MATCH_SECONDS = 120;
/** How long the GOAL! celebration freezes play before the next kick-off. */
export const GOAL_FREEZE = 2.6;
/** How long the kick-off countdown shows before play resumes. */
export const KICKOFF_FREEZE = 0.9;

export const BALL = {
  radius: 9,
  /** Rolling friction: velocity kept per second. */
  friction: 0.55,
  /** A pass travels this fast; a shot faster. */
  passSpeed: 560,
  shotSpeed: 860,
  /** A free ball slower than this can be trapped by a nearby player. */
  trapSpeed: 640,
};

export const PLAYER = {
  radius: 15,
  /** Base run speed; roles scale it. */
  speed: 235,
  sprintSpeed: 315,
  /** Stamina: 100 full. Sprint drains, jogging refills. */
  staminaMax: 100,
  sprintDrain: 34,
  staminaRegen: 22,
  /** Below this, sprint is locked out until stamina recovers past the floor. */
  sprintFloor: 24,
  /** How close a player must be to trap a free ball or take it from a carrier. */
  controlRadius: 20,
  interceptRadius: 17,
};

/** Team definitions: name, kit colours, which goal they attack, formation anchors. */
export const TEAMS = [
  {
    name: 'AZURE',
    full: 'Azure FC',
    kit: '#2f7fe0',
    kitDark: '#17509c',
    trim: '#ffffff',
    attacksRight: true,
  },
  {
    name: 'CRIMSON',
    full: 'Crimson Rovers',
    kit: '#e0403c',
    kitDark: '#9c1f1c',
    trim: '#ffd94d',
    attacksRight: false,
  },
];

/** Formation anchors as fractions of the pitch, from the team's own goal outward. */
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.24 },
  { role: 'DF', x: 0.24, y: 0.76 },
  { role: 'MF', x: 0.48, y: 0.38 },
  { role: 'MF', x: 0.48, y: 0.62 },
  { role: 'FW', x: 0.72, y: 0.5 },
];
/** Six-a-side: keeper + five outfielders. */
export const TEAM_SIZE = 6;

export const PALETTE = {
  backdrop: '#0c1a12',
  stand: '#12291b',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.85)',
  net: 'rgba(255,255,255,0.55)',
  panel: 'rgba(8, 20, 14, 0.82)',
  text: '#f4f7f2',
  muted: '#a9c2b2',
  gold: '#ffd94d',
  ball: '#f8f8f2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the last result is kept between visits (this browser only). */
export const LAST_RESULT_KEY = 'striker-street.last-result';
