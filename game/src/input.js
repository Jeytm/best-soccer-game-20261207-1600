// Keyboard and pointer input. Movement keys give a steering vector; one-shot presses (pass,
// shoot, start, restart, pause) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. The pointer aims passes and shots.

export const ACTION_PASS = 1;
export const ACTION_SHOOT = 2;
export const ACTION_CONFIRM = 4;
export const ACTION_RESTART = 8;
export const ACTION_PAUSE = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const PASS = new Set(['Space']);
const SHOOT = new Set(['KeyX', 'KeyK']);
const CONFIRM = new Set(['Enter']);
const RESTART = new Set(['KeyR']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  /** Pointer position in canvas (logical) pixels; null until the pointer moves. */
  let pointer = null;

  function toLogical(event) {
    const rect = target.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
    } else if (SPRINT.has(event.code)) {
      held.add(event.code);
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SHOOT;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => held.clear());
  target.addEventListener('pointermove', (event) => {
    pointer = toLogical(event);
  });
  target.addEventListener('pointerdown', (event) => {
    pointer = toLogical(event);
    // Left click passes, right click shoots; both aim at the pointer.
    if (event.button === 2) actions |= ACTION_SHOOT;
    else actions |= ACTION_PASS;
  });
  target.addEventListener('contextmenu', (event) => event.preventDefault());

  function hasAny(codes) {
    for (const code of codes) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Steering vector from the movement keys, normalised, {x, y}. */
    steer() {
      const x = (hasAny(RIGHT) ? 1 : 0) - (hasAny(LEFT) ? 1 : 0);
      const y = (hasAny(DOWN) ? 1 : 0) - (hasAny(UP) ? 1 : 0);
      const length = Math.hypot(x, y);
      return length === 0 ? { x: 0, y: 0 } : { x: x / length, y: y / length };
    },
    sprinting() {
      return hasAny(SPRINT);
    },
    pointer() {
      return pointer;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
