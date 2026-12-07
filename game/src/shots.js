// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, with the AI driving every player (including
// the human's side), so the frame is what a real match looks like and the same seed always
// gives the same frame. The play scene is a mid-match attack; the end scene is the full-time
// whistle after a whole match has been played out.
import { STEP } from './config.js';
import { driveTeam } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { PHASE_OVER } from './world.js';

const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 200;

function simulate(state, api, seconds, untilOver) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    // The AI drives all twelve players: no human input in a screenshot.
    driveTeam(state, api, -1, STEP);
    api.step(state, STEP);
    if (untilOver && state.phase === PHASE_OVER) break;
  }
}

/**
 * Set the world to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it.
 */
export function stageShot(name, state, api) {
  api.reset();
  if (name !== 'play' && name !== 'end') {
    // Title screen over the kick-off formation, ball on the centre spot.
    api.pickControlled(state);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    simulate(state, api, PLAY_SECONDS, false);
    api.pickControlled(state);
    return { screen: SCREEN_PLAY };
  }
  simulate(state, api, END_LIMIT_SECONDS, true);
  api.pickControlled(state);
  return { screen: SCREEN_OVER };
}
