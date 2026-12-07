// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that scene and paints a
// single still frame for a screenshot, with no loop and no sound.
import { FIELD, LAST_RESULT_KEY, PITCH, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createInput, ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT } from './input.js';
import { driveTeam } from './ai.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, EVENT_PASS, EVENT_SAVE, EVENT_SHOT, EVENT_TACKLE, PHASE_OVER } from './world.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 1) || 1;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const api = createWorld(seed);
const world = api.state;
const renderer = createRenderer(canvas);

let screen = SCREEN_TITLE;
let time = 0;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function announce(message) {
  if (status) status.textContent = message;
}

function startMatch() {
  audio.unlock();
  audio.click();
  audio.startCrowdBed();
  api.reset();
  screen = SCREEN_PLAY;
  announce('Kick-off! Azure versus Crimson. Two minutes on the clock.');
}

function handleEvents(events) {
  if (events & EVENT_PASS || events & EVENT_SHOT) audio.kick(events & EVENT_SHOT ? 1 : 0.6);
  if (events & EVENT_TACKLE) audio.kick(0.5);
  if (events & EVENT_SAVE) audio.kick(0.7);
  if (events & EVENT_GOAL) {
    audio.cheer();
    audio.whistle();
    announce(`Goal! The score is Azure ${world.score[0]}, Crimson ${world.score[1]}.`);
  }
  if (events & EVENT_KICKOFF) audio.whistle();
  if (events & EVENT_FULLTIME) {
    audio.whistle(true);
    const home = world.score[0];
    const away = world.score[1];
    const result = `Azure ${home} – ${away} Crimson`;
    try {
      window.localStorage.setItem(LAST_RESULT_KEY, result);
    } catch {
      /* private mode: the result just is not kept */
    }
    announce(`Full time. ${result}.`);
  }
}

/** One fixed step of play: the human, then the AI, then the world. */
function tick(dt, actions) {
  const controlled = world.players[world.controlled];
  if (controlled) {
    const steer = input.steer();
    controlled.wantX = clamp(controlled.x + steer.x * 80, PITCH.x - 6, PITCH.x + PITCH.width + 6);
    controlled.wantY = clamp(controlled.y + steer.y * 80, PITCH.y - 6, PITCH.y + PITCH.height + 6);
    controlled.sprinting = input.sprinting() && (steer.x !== 0 || steer.y !== 0);
    const pointer = input.pointer();
    const aimX = pointer ? pointer.x : controlled.x + controlled.faceX * 400;
    const aimY = pointer ? pointer.y : controlled.y + controlled.faceY * 400;
    if (actions & ACTION_PASS) {
      if (world.ball.owner === controlled) api.passBall(world, controlled, aimX, aimY);
      else api.tackle(world, controlled);
    }
    if (actions & ACTION_SHOOT) {
      if (world.ball.owner === controlled) api.shootBall(world, controlled, pointer ? pointer.y : null);
    }
  }
  let events = driveTeam(world, api, world.controlled, dt);
  events |= api.step(world, dt);
  handleEvents(events);
  api.pickControlled(world);
  if (world.phase === PHASE_OVER && screen === SCREEN_PLAY) {
    screen = SCREEN_OVER;
  }
}

if (shot) {
  // Screenshot mode: stage the scene, paint one frame, stop. No loop, no sound.
  // Repaint on resize and once more shortly after: resizing the canvas clears it, and a
  // headless window can resize after the module runs.
  const staged = stageShot(shot, world, api);
  screen = staged.screen;
  const paint = () => renderer.draw(world, screen, 0, null);
  paint();
  window.addEventListener('resize', paint);
  setTimeout(paint, 300);
  document.title = `Striker Street — ${shot} shot`;
} else {
  let last = performance.now();
  let accumulator = 0;
  let pendingActions = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    time += elapsed;
    pendingActions |= input.takeActions();

    if (pendingActions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Back to the match.');
      }
      pendingActions = 0;
    }
    if (pendingActions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      api.reset();
      screen = SCREEN_PLAY;
      announce('New match. Azure to kick off.');
      pendingActions = 0;
    }
    if (screen === SCREEN_TITLE && (pendingActions & (ACTION_CONFIRM | ACTION_PASS | ACTION_SHOOT))) {
      pendingActions = 0;
      startMatch();
    }

    if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      let guard = 0;
      while (accumulator >= STEP && guard < 8) {
        accumulator -= STEP;
        guard += 1;
        tick(STEP, pendingActions);
        pendingActions = 0;
      }
      if (guard === 8) accumulator = 0;
    } else if (screen === SCREEN_OVER) {
      // Keep the confetti falling on the full-time panel.
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        api.step(world, STEP);
      }
    } else {
      pendingActions = 0;
      accumulator = 0;
    }

    renderer.draw(world, screen, time, input.pointer());
  }
  requestAnimationFrame(frame);
}
