// Team AI: where every player who is not the human wants to be, and what the ball carrier
// does with it. One clear job per role, all from the ball's position: the shape shifts toward
// the ball, the nearest outfielder presses, the carrier dribbles, passes when pressed and
// shoots when the goal is in range. The human's teammates use the same brain.

import { CENTRE_Y, GOAL_HALF, PITCH, PLAYER } from './config.js';
import { attackGoalX, ownGoalX } from './world.js';

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a player stands when the ball is elsewhere: formation spot, shifted toward the ball. */
function shapePosition(player, ball) {
  const team = player.team;
  const attacksRight = team === 0; // Azure attacks right, Crimson attacks left.
  const xFrac = attacksRight ? player.anchorX : 1 - player.anchorX;
  const homeX = PITCH.x + xFrac * PITCH.width;
  const homeY = PITCH.y + player.anchorY * PITCH.height;
  // The whole shape leans toward the ball: a third of the way there.
  const ballLean = 0.34;
  const x = homeX + (ball.x - (PITCH.x + PITCH.width / 2)) * ballLean * (player.role === 'GK' ? 0.25 : 1);
  const y = homeY + (ball.y - CENTRE_Y) * ballLean * 0.55;
  return { x, y };
}

/** The outfielder of `team` nearest the ball, or null. */
function nearestOutfielder(players, team, ball) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of players) {
    if (player.team !== team || player.role === 'GK') continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return { player: best, distance: bestDistance };
}

/**
 * Drive one AI player for a step. `api` is the world object from createWorld (passBall,
 * shootBall, tackle). `controlledIndex` is the human's player, skipped here.
 * Returns an event flag when the player passes, shoots or tackles.
 */
export function drivePlayer(world, api, player, controlledIndex, dt, events) {
  const { players, ball, random } = world;
  const goalX = attackGoalX(player.team);
  const ownX = ownGoalX(player.team);

  if (player.role === 'GK') {
    driveKeeper(world, player, goalX, ownX);
    return events;
  }

  const isCarrier = ball.owner === player;
  const myTeamHasBall = ball.owner && ball.owner.team === player.team;

  if (isCarrier) {
    return driveCarrier(world, api, player, goalX, dt, events);
  }

  if (myTeamHasBall) {
    // Support: push up and wide, into space ahead of the ball.
    const pos = shapePosition(player, ball);
    const forward = goalX > ball.x ? 1 : -1;
    player.wantX = clamp(pos.x + forward * 70, PITCH.x + 20, PITCH.x + PITCH.width - 20);
    player.wantY = clamp(pos.y + (player.anchorY < 0.5 ? -46 : 46), PITCH.y + 20, PITCH.y + PITCH.height - 20);
    player.sprinting = false;
    return events;
  }

  // Defending: the nearest outfielder presses the carrier, the rest hold the shape.
  const nearest = nearestOutfielder(players, player.team, ball);
  if (nearest.player === player) {
    const carrier = ball.owner;
    if (carrier) {
      // Chase a point just ahead of the carrier to cut them off.
      player.wantX = carrier.x + carrier.faceX * 12;
      player.wantY = carrier.y + carrier.faceY * 12;
      player.sprinting = distance(player.x, player.y, carrier.x, carrier.y) > 60;
      // Tackle when close enough.
      if (distance(player.x, player.y, carrier.x, carrier.y) < 30 && player.tackleCd <= 0) {
        return events | api.tackle(world, player);
      }
      return events;
    }
    // Loose ball: go and win it.
    player.wantX = ball.x;
    player.wantY = ball.y;
    player.sprinting = distance(player.x, player.y, ball.x, ball.y) > 60;
    return events;
  }
  const pos = shapePosition(player, ball);
  player.wantX = pos.x;
  player.wantY = pos.y;
  player.sprinting = false;
  return events;
}

function driveKeeper(world, player, goalX, ownX) {
  const { ball } = world;
  // Stay on the goal line, tracking the ball's height across the pitch.
  const lineX = ownX + (ownX < 640 ? 26 : -26);
  let wantY = CENTRE_Y + (ball.y - CENTRE_Y) * 0.62;
  wantY = clamp(wantY, CENTRE_Y - GOAL_HALF - 24, CENTRE_Y + GOAL_HALF + 24);
  let wantX = lineX;
  // Rush out when a loose ball or a carrier comes close to the goal.
  const ballDistanceToGoal = Math.abs(ball.x - ownX);
  if (ballDistanceToGoal < 190 && Math.abs(ball.y - CENTRE_Y) < 170) {
    wantX = ball.x + (ownX < 640 ? 18 : -18);
    wantY = ball.y;
  }
  // Dive at a shot heading for the goal: charge where the ball will cross the line.
  if (!ball.owner && ballDistanceToGoal < 420) {
    const movingTowardGoal = ownX < 640 ? ball.vx < -160 : ball.vx > 160;
    const onTarget = Math.abs(ball.y - CENTRE_Y) < GOAL_HALF + 60;
    if (movingTowardGoal && onTarget && Math.abs(ball.vx) > 1) {
      const timeToLine = Math.abs((ownX - ball.x) / ball.vx);
      const predictedY = clamp(ball.y + ball.vy * timeToLine, CENTRE_Y - GOAL_HALF - 20, CENTRE_Y + GOAL_HALF + 20);
      wantX = ball.x + (ownX < 640 ? 12 : -12);
      wantY = predictedY;
      player.sprinting = true;
    }
  }
  player.wantX = wantX;
  player.wantY = wantY;
}

function driveCarrier(world, api, player, goalX, dt, events) {
  const { players, ball, random } = world;
  const distToGoal = distance(player.x, player.y, goalX, CENTRE_Y);
  // Deviation from straight at the goal: use |dx| so both attacking directions read the same.
  const angleToGoal = Math.abs(Math.atan2(CENTRE_Y - player.y, Math.abs(goalX - player.x)));

  // Decisions (shoot or pass) happen on a short cadence, not every step, or the carrier
  // would pass the instant anyone came near.
  player.decideCd -= dt;
  if (player.decideCd <= 0) {
    player.decideCd = 0.45 + random() * 0.45;
    // Shoot when close and the angle is workable; forwards shoot from further out.
    const shootRange = player.role === 'FW' ? 270 : player.role === 'MF' ? 210 : 150;
    if (distToGoal < shootRange && angleToGoal < 0.9) {
      return events | api.shootBall(world, player, null);
    }
    // Pass when pressed: an opponent is closing in, or the move has gone stale.
    let nearestOpponent = Infinity;
    for (const other of players) {
      if (other.team === player.team) continue;
      nearestOpponent = Math.min(nearestOpponent, distance(other.x, other.y, player.x, player.y));
    }
    const pressured = nearestOpponent < 42;
    if (pressured || world.timeSincePass > 4.5) {
      const passed = api.passBall(world, player, player.x + player.faceX * 400, player.y + player.faceY * 400);
      if (passed) return events | passed;
    }
  }

  // Dribble: toward the goal, steering around the nearest opponent.
  let tx = goalX;
  let ty = CENTRE_Y + (player.y - CENTRE_Y) * 0.35;
  let dodgeX = 0;
  let dodgeY = 0;
  let nearestOpponent = Infinity;
  for (const other of players) {
    if (other.team === player.team) continue;
    const d = distance(other.x, other.y, player.x, player.y);
    nearestOpponent = Math.min(nearestOpponent, d);
    if (d < 70) {
      const away = (player.y - other.y) >= 0 ? 1 : -1;
      dodgeY += away * (70 - d);
      dodgeX += (player.x - other.x) * 0.4;
    }
  }
  tx += dodgeX * 0.5;
  ty += dodgeY * 1.4;
  player.wantX = clamp(tx, PITCH.x + 10, PITCH.x + PITCH.width - 10);
  player.wantY = clamp(ty, PITCH.y + 10, PITCH.y + PITCH.height - 10);
  player.sprinting = nearestOpponent < 42 || distToGoal < 260;
  return events;
}

/**
 * Drive the whole team sheet for a step: every AI player, and the human's movement is applied
 * by the caller before this runs. Returns the event flags the AI raised.
 */
export function driveTeam(world, api, controlledIndex, dt) {
  let events = 0;
  const { players } = world;
  for (let i = 0; i < players.length; i += 1) {
    if (i === controlledIndex) continue;
    events = drivePlayer(world, api, players[i], controlledIndex, dt, events);
  }
  return events;
}
