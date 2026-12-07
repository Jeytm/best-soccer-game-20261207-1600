// The game's rules and state, with no drawing and no browser in it: two six-a-side teams, the
// ball, possession, passing, shooting, tackling, goalkeeping, the match clock and kick-offs.
// step() advances one fixed step and returns what happened as bit flags, so the caller can
// react (sounds, banners) without the world knowing about screens or sound. Arcade rules: the
// ball stays in play off the boards, so a match never stalls on a throw-in.

import {
  BALL,
  CENTRE_Y,
  FORMATION,
  GOAL_HALF,
  GOAL_X,
  GOAL_FREEZE,
  KICKOFF_FREEZE,
  MATCH_SECONDS,
  PITCH,
  PLAYER,
  STEP,
  TEAM_SIZE,
  TEAMS,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_KICKOFF = 4;
export const EVENT_SAVE = 8;
export const EVENT_SHOT = 16;
export const EVENT_PASS = 32;
export const EVENT_TACKLE = 64;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

/** Role speed multipliers: keepers are quick over short distances, forwards fastest. */
const ROLE_SPEED = { GK: 1.02, DF: 0.96, MF: 1.0, FW: 1.06 };

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a team's goal is, and which way it attacks. */
export function ownGoalX(team) {
  return TEAMS[team].attacksRight ? GOAL_X.left : GOAL_X.right;
}
export function attackGoalX(team) {
  return TEAMS[team].attacksRight ? GOAL_X.right : GOAL_X.left;
}

function makePlayer(team, index, formation) {
  const anchor = formation[index];
  return {
    team,
    index,
    role: anchor.role,
    num: index + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    /** Formation anchor, in pitch fractions from the team's own goal. */
    anchorX: anchor.x,
    anchorY: anchor.y,
    /** Where the player wants to be this step (set by AI or input). */
    wantX: 0,
    wantY: 0,
    /** Facing direction, unit vector; drives dribble and pass aim. */
    faceX: TEAMS[team].attacksRight ? 1 : -1,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    sprintLocked: false,
    sprinting: false,
    /** Seconds until this player may tackle again. */
    tackleCd: 0,
    /** Seconds until the carrier's next shoot/pass decision. */
    decideCd: 0,
    /** Seconds this player has been pressing the ball carrier. */
    pressTime: 0,
    speed: PLAYER.speed * (ROLE_SPEED[anchor.role] ?? 1),
  };
}

export function createWorld(seed = 1) {
  const random = createRandom(seed);
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < TEAM_SIZE; index += 1) {
      players.push(makePlayer(team, index, FORMATION));
    }
  }
  const state = {
    players,
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0 },
    score: [0, 0],
    timeLeft: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: KICKOFF_FREEZE,
    /** Which team kicks off next (0 = Azure). */
    kickoffTeam: 0,
    /** Index into players[] of the human-controlled player, or -1. */
    controlled: -1,
    /** Crowd excitement 0..1: spikes on goals, decays slowly. */
    excitement: 0.25,
    /** Goal celebration particles (confetti). */
    particles: [],
    /** Who scored last, for the banner. */
    lastScorer: -1,
    /** Shots on target, per team, for the full-time panel. */
    shotsOnTarget: [0, 0],
    /** Seconds since the last pass, for AI variety. */
    timeSincePass: 99,
    random,
  };
  resetPositions(state, state.kickoffTeam);
  return {
    state,
    reset,
    step,
    kickBall,
    passBall,
    shootBall,
    tackle,
    pickControlled,
    resetPositions,
  };

  function reset() {
    state.score = [0, 0];
    state.timeLeft = MATCH_SECONDS;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = KICKOFF_FREEZE;
    state.kickoffTeam = 0;
    state.excitement = 0.25;
    state.particles = [];
    state.lastScorer = -1;
    state.shotsOnTarget = [0, 0];
    state.timeSincePass = 99;
    resetPositions(state, state.kickoffTeam);
    pickControlled(state);
  }

  /** Put every player on its formation spot and the ball on the centre spot. */
  function resetPositions(world, kickingTeam) {
    const { players, ball } = world;
    for (const player of players) {
      const fx = player.anchorX;
      // Formation fractions run from the team's own goal; flip x for the right-attacking side.
      const xFrac = TEAMS[player.team].attacksRight ? fx : 1 - fx;
      player.x = PITCH.x + xFrac * PITCH.width;
      player.y = PITCH.y + player.anchorY * PITCH.height;
      // The kicking team's forwards start beside the ball, not on their spot.
      if (player.team === kickingTeam && player.role === 'FW') {
        player.x = PITCH.x + PITCH.width / 2 + (TEAMS[player.team].attacksRight ? -26 : 26);
        player.y = CENTRE_Y + 14;
      }
      if (player.team === kickingTeam && player.role === 'MF' && player.index === 3) {
        player.x = PITCH.x + PITCH.width / 2 + (TEAMS[player.team].attacksRight ? -26 : 26);
        player.y = CENTRE_Y - 14;
      }
      player.vx = 0;
      player.vy = 0;
      player.wantX = player.x;
      player.wantY = player.y;
      player.faceX = TEAMS[player.team].attacksRight ? 1 : -1;
      player.faceY = 0;
      player.stamina = PLAYER.staminaMax;
      player.sprintLocked = false;
      player.tackleCd = 0;
      player.decideCd = 0;
      player.pressTime = 0;
    }
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = CENTRE_Y;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    // The kicking team's forward starts with the ball.
    ball.owner = players.find((p) => p.team === kickingTeam && p.role === 'FW') ?? null;
    ball.lastTouch = kickingTeam;
  }

  /** The human controls the ball carrier, or the teammate nearest the ball. */
  function pickControlled(world) {
    const { players, ball } = world;
    if (ball.owner && ball.owner.team === 0) {
      world.controlled = players.indexOf(ball.owner);
      return;
    }
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      if (player.team !== 0 || player.role === 'GK') continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    world.controlled = best;
  }

  /** Kick a loose ball from `player` toward (tx, ty) at `speed`, with a little lift. */
  function kickBall(world, player, tx, ty, speed, lift) {
    const { ball } = world;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const length = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    ball.z = 0;
    ball.vz = lift;
    ball.owner = null;
    ball.lastTouch = player.team;
    player.faceX = dx / length;
    player.faceY = dy / length;
  }

  /** Pass from the carrier toward a teammate: the best-aligned, most open one. */
  function passBall(world, carrier, aimX, aimY) {
    const { players, ball } = world;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== carrier.team || mate === carrier) continue;
      const dx = mate.x - carrier.x;
      const dy = mate.y - carrier.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 30) continue;
      const dirX = dx / dist;
      const dirY = dy / dist;
      // Aim direction: the pointer when given, else the carrier's facing.
      const aimDx = aimX - carrier.x;
      const aimDy = aimY - carrier.y;
      const aimLength = Math.hypot(aimDx, aimDy) || 1;
      const alignment = dirX * (aimDx / aimLength) + dirY * (aimDy / aimLength);
      // Openness: how far the nearest opponent is from the receiver.
      let nearestOpponent = Infinity;
      for (const other of players) {
        if (other.team === carrier.team) continue;
        nearestOpponent = Math.min(nearestOpponent, distance(other.x, other.y, mate.x, mate.y));
      }
      // Forward progress toward the goal the team attacks.
      const goalX = attackGoalX(carrier.team);
      const progress = (mate.x - carrier.x) * (goalX > carrier.x ? 1 : -1);
      const score = alignment * 2 + Math.min(nearestOpponent, 160) / 80 + progress / 160 - dist / 900;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return EVENT_NONE;
    // Lead the receiver: pass where they will be, not where they are.
    const lead = 0.28;
    const tx = best.x + best.vx * lead;
    const ty = best.y + best.vy * lead;
    kickBall(world, carrier, tx, ty, BALL.passSpeed, 0);
    world.timeSincePass = 0;
    return EVENT_PASS;
  }

  /** Shoot at the goal the carrier's team attacks, aimed near the far post. */
  function shootBall(world, carrier, aimY) {
    const { ball } = world;
    const goalX = attackGoalX(carrier.team);
    let targetY;
    if (aimY === null || aimY === undefined) {
      targetY = CENTRE_Y + (random() < 0.5 ? -1 : 1) * (GOAL_HALF - 12) * (0.4 + random() * 0.6);
    } else {
      targetY = clamp(aimY, CENTRE_Y - GOAL_HALF + 6, CENTRE_Y + GOAL_HALF - 6);
    }
    // Aim error: most shots are on target, but about one in five goes wild and rattles
    // the boards instead — keepers earn their saves, and not every attack is a goal.
    targetY += (random() - 0.5) * 44;
    if (random() < 0.2) targetY += (random() < 0.5 ? -1 : 1) * (GOAL_HALF + 24 + random() * 30);
    // A rising shot: the ball lifts and the keeper has less time.
    kickBall(world, carrier, goalX, targetY, BALL.shotSpeed, 130 + random() * 60);
    world.shotsOnTarget[carrier.team] += 1;
    return EVENT_SHOT;
  }

  /** A defender's tackle: an instant steal when close to the carrier, on a cooldown. */
  function tackle(world, defender) {
    const { ball } = world;
    if (defender.tackleCd > 0 || !ball.owner || ball.owner.team === defender.team) return EVENT_NONE;
    if (distance(defender.x, defender.y, ball.owner.x, ball.owner.y) > 34) return EVENT_NONE;
    defender.tackleCd = 0.9;
    // A clean tackle most of the time; sometimes the carrier rides it and keeps the ball.
    if (random() < 0.78) {
      ball.owner = defender;
      ball.vx = 0;
      ball.vy = 0;
      ball.lastTouch = defender.team;
      return EVENT_TACKLE;
    }
    return EVENT_NONE;
  }

  function step(world, dt) {
    const { ball } = world;
    let events = EVENT_NONE;
    world.timeSincePass += dt;
    world.excitement = Math.max(0.15, world.excitement - dt * 0.12);
    for (const player of world.players) {
      if (player.tackleCd > 0) player.tackleCd -= dt;
    }

    if (world.phase === PHASE_GOAL) {
      world.phaseTimer -= dt;
      updateParticles(world, dt);
      if (world.phaseTimer <= 0) {
        world.phase = PHASE_KICKOFF;
        world.phaseTimer = KICKOFF_FREEZE;
        resetPositions(world, world.kickoffTeam);
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (world.phase === PHASE_KICKOFF) {
      world.phaseTimer -= dt;
      if (world.phaseTimer <= 0) world.phase = PHASE_PLAY;
      return events;
    }
    if (world.phase === PHASE_OVER) {
      updateParticles(world, dt);
      return events;
    }

    // --- play: the clock runs ---
    world.timeLeft -= dt;
    if (world.timeLeft <= 0) {
      world.timeLeft = 0;
      world.phase = PHASE_OVER;
      world.phaseTimer = 0;
      spawnConfetti(world, world.score[0] > world.score[1] ? 0 : 1);
      return events | EVENT_FULLTIME;
    }

    // --- players move toward their want point ---
    for (const player of world.players) {
      const dx = player.wantX - player.x;
      const dy = player.wantY - player.y;
      const dist = Math.hypot(dx, dy);
      let speed = player.speed;
      if (player.sprinting && !player.sprintLocked && player.stamina > 0) {
        speed = PLAYER.sprintSpeed;
        player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
        if (player.stamina <= 0) player.sprintLocked = true;
      } else {
        player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
        if (player.sprintLocked && player.stamina > PLAYER.sprintFloor) player.sprintLocked = false;
      }
      if (dist > 2) {
        const stepDistance = Math.min(dist, speed * dt);
        player.vx = (dx / dist) * speed;
        player.vy = (dy / dist) * speed;
        player.x += (dx / dist) * stepDistance;
        player.y += (dy / dist) * stepDistance;
        player.faceX = dx / dist;
        player.faceY = dy / dist;
      } else {
        player.vx = 0;
        player.vy = 0;
      }
      // Keep everyone inside the pitch (keepers may step a little past the line).
      player.x = clamp(player.x, PITCH.x - 6, PITCH.x + PITCH.width + 6);
      player.y = clamp(player.y, PITCH.y - 6, PITCH.y + PITCH.height + 6);
    }
    // Gentle separation so players never stack on one spot.
    separate(world.players);

    // --- the ball ---
    if (ball.owner) {
      ball.x = ball.owner.x + ball.owner.faceX * (PLAYER.radius + 6);
      ball.y = ball.owner.y + ball.owner.faceY * (PLAYER.radius + 6);
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      // A defender glued to the carrier for a while wins it back.
      for (const player of world.players) {
        if (player.team === ball.owner.team) continue;
        if (distance(player.x, player.y, ball.owner.x, ball.owner.y) < PLAYER.controlRadius) {
          player.pressTime += dt;
          if (player.pressTime > 0.55) {
            player.pressTime = 0;
            ball.owner = player;
            ball.lastTouch = player.team;
            events |= EVENT_TACKLE;
          }
        } else {
          player.pressTime = 0;
        }
      }
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const damping = Math.pow(BALL.friction, dt);
      ball.vx *= damping;
      ball.vy *= damping;
      if (ball.z > 0 || ball.vz > 0) {
        ball.vz -= 520 * dt;
        ball.z += ball.vz * dt;
        if (ball.z <= 0) {
          ball.z = 0;
          ball.vz = 0;
        }
      }
      events |= bounceOffBoards(world);
      events |= checkGoal(world);
      if (world.phase !== PHASE_PLAY) return events;
      events |= trapBall(world);
    }
    return events;
  }

  /** Posts and boards: the ball bounces off everything except the goal mouth. */
  function bounceOffBoards(world) {
    const { ball } = world;
    const left = PITCH.x;
    const right = PITCH.x + PITCH.width;
    const top = PITCH.y;
    const bottom = PITCH.y + PITCH.height;
    const inMouth = Math.abs(ball.y - CENTRE_Y) < GOAL_HALF;
    // Goal posts: small circles the ball bounces off.
    for (const [px, py] of [[left, CENTRE_Y - GOAL_HALF], [left, CENTRE_Y + GOAL_HALF],
      [right, CENTRE_Y - GOAL_HALF], [right, CENTRE_Y + GOAL_HALF]]) {
      const dx = ball.x - px;
      const dy = ball.y - py;
      const d = Math.hypot(dx, dy);
      if (d < BALL.radius + 5 && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.x = px + nx * (BALL.radius + 6);
          ball.y = py + ny * (BALL.radius + 6);
        }
      }
    }
    if (ball.x < left + BALL.radius && !inMouth) {
      ball.x = left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.7;
    } else if (ball.x > right - BALL.radius && !inMouth) {
      ball.x = right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.7;
    }
    if (ball.y < top + BALL.radius) {
      ball.y = top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.7;
    } else if (ball.y > bottom - BALL.radius) {
      ball.y = bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.7;
    }
    return EVENT_NONE;
  }

  function checkGoal(world) {
    const { ball } = world;
    const inMouth = Math.abs(ball.y - CENTRE_Y) < GOAL_HALF;
    if (!inMouth) return EVENT_NONE;
    // The ball fully over the line, low enough to count: a rising shot still counts.
    if (ball.x <= GOAL_X.left - 2) {
      return scoreGoal(world, 1);
    }
    if (ball.x >= GOAL_X.right + 2) {
      return scoreGoal(world, 0);
    }
    return EVENT_NONE;
  }

  function scoreGoal(world, scoringTeam) {
    world.score[scoringTeam] += 1;
    world.lastScorer = scoringTeam;
    world.phase = PHASE_GOAL;
    world.phaseTimer = GOAL_FREEZE;
    world.kickoffTeam = 1 - scoringTeam;
    world.excitement = 1;
    world.ball.vx = 0;
    world.ball.vy = 0;
    spawnConfetti(world, scoringTeam);
    return EVENT_GOAL;
  }

  /** A free ball is trapped by the nearest player inside its radius. */
  function trapBall(world) {
    const { ball } = world;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.trapSpeed && ball.z < 4) return EVENT_NONE;
    let best = null;
    let bestDistance = Infinity;
    for (const player of world.players) {
      const d = distance(player.x, player.y, ball.x, ball.y);
      // A keeper stretches further for a fast ball: a dive, not just a trap.
      const radius = player.role === 'GK' && speed > 420
        ? PLAYER.interceptRadius + 10
        : player.team === ball.lastTouch ? PLAYER.controlRadius : PLAYER.interceptRadius;
      if (d < radius && d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    if (!best) return EVENT_NONE;
    // A keeper diving across a fast shot can parry it instead of catching it.
    if (best.role === 'GK' && speed > 420) {
      ball.vx = -ball.vx * 0.45 + (world.random() - 0.5) * 260;
      ball.vy = -ball.vy * 0.45 + (world.random() - 0.5) * 260;
      ball.vz = 120;
      ball.lastTouch = best.team;
      return EVENT_SAVE;
    }
    ball.owner = best;
    ball.vx = 0;
    ball.vy = 0;
    ball.lastTouch = best.team;
    return EVENT_NONE;
  }

  function separate(players) {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function spawnConfetti(world, team) {
    const goalX = attackGoalX(team);
    const colours = ['#ffd94d', '#ffffff', TEAMS[team].kit, '#ff8a80', '#7ee2a0'];
    for (let i = 0; i < 90; i += 1) {
      world.particles.push({
        x: goalX + (world.random() - 0.5) * 120,
        y: CENTRE_Y + (world.random() - 0.5) * 140,
        vx: (world.random() - 0.5) * 260,
        vy: -40 - world.random() * 220,
        life: 1.4 + world.random() * 0.8,
        colour: colours[Math.floor(world.random() * colours.length)],
        size: 3 + world.random() * 4,
      });
    }
  }

  function updateParticles(world, dt) {
    for (const particle of world.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 300 * dt;
      particle.life -= dt;
    }
    world.particles = world.particles.filter((p) => p.life > 0);
  }
}
