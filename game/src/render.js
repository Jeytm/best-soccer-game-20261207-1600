// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Canvas shapes and text for the pitch, the crowd, the players, the ball and the HUD.

import {
  BALL,
  CENTRE_Y,
  FIELD,
  FONT,
  GOAL_HALF,
  GOAL_X,
  MATCH_SECONDS,
  PALETTE,
  PITCH,
  PLAYER,
  TEAMS,
} from './config.js';
import { createRandom } from './random.js';
import { PHASE_GOAL, PHASE_KICKOFF, PHASE_OVER, PHASE_PLAY } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The crowd: one seeded dot per spectator, placed once, bobbing with the excitement. */
const CROWD_COLOURS = ['#e8e4d8', '#d94f4f', '#4f7fd9', '#f2c94c', '#7ee2a0', '#c9a0e0', '#8b93a3'];
const crowd = [];
{
  const random = createRandom(20261207);
  const bands = [
    { x0: 8, x1: FIELD.width - 8, y0: 6, y1: PITCH.y - 14, stepX: 13, stepY: 11 },
    { x0: 8, x1: FIELD.width - 8, y0: PITCH.y + PITCH.height + 14, y1: FIELD.height - 6, stepX: 13, stepY: 11 },
    { x0: 8, x1: PITCH.x - 16, y0: PITCH.y, y1: PITCH.y + PITCH.height, stepX: 11, stepY: 12 },
    { x0: PITCH.x + PITCH.width + 16, x1: FIELD.width - 8, y0: PITCH.y, y1: PITCH.y + PITCH.height, stepX: 11, stepY: 12 },
  ];
  for (const band of bands) {
    for (let y = band.y0 + 4; y < band.y1; y += band.stepY) {
      for (let x = band.x0 + 4; x < band.x1; x += band.stepX) {
        if (random() < 0.12) continue; // empty seats
        crowd.push({
          x: x + (random() - 0.5) * 5,
          y: y + (random() - 0.5) * 4,
          colour: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)],
          phase: random() * Math.PI * 2,
          size: 2.4 + random() * 1.6,
        });
      }
    }
  }
}

function clockText(timeLeft) {
  const total = Math.max(0, Math.ceil(timeLeft));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  let lastScoreText = '';

  function resize() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = FIELD.width;
    canvas.height = FIELD.height;
    canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
  }
  window.addEventListener('resize', resize);
  resize();

  return { draw };

  function draw(state, screen, time, pointer) {
    context.clearRect(0, 0, FIELD.width, FIELD.height);
    drawStands(state, time);
    drawPitch();
    drawGoals();
    drawPlayers(state, screen);
    drawBall(state);
    drawParticles(state);
    drawScoreboard(state);
    if (screen === SCREEN_TITLE) drawTitle(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawFullTime(state);
    else if (state.phase === PHASE_GOAL) drawGoalBanner(state);
    else if (state.phase === PHASE_KICKOFF && screen === SCREEN_PLAY) drawKickoff(state);
    else if (screen === SCREEN_PLAY) drawPlayHud(state, pointer);
  }

  function drawStands(state, time) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, PITCH.y - 8);
    context.fillRect(0, PITCH.y + PITCH.height + 8, FIELD.width, FIELD.height - PITCH.y - PITCH.height - 8);
    context.fillRect(0, PITCH.y, PITCH.x - 10, PITCH.height);
    context.fillRect(PITCH.x + PITCH.width + 10, PITCH.y, FIELD.width - PITCH.x - PITCH.width - 10, PITCH.height);
    // Advertising boards around the pitch.
    context.fillStyle = '#1d3a2a';
    context.fillRect(PITCH.x - 10, PITCH.y - 8, PITCH.width + 20, 8);
    context.fillRect(PITCH.x - 10, PITCH.y + PITCH.height, PITCH.width + 20, 8);
    context.fillStyle = PALETTE.gold;
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('STRIKER STREET  •  MAKE.FUN CUP  •  STRIKER STREET  •  MAKE.FUN CUP', FIELD.width / 2, PITCH.y - 4);
    // The crowd, bobbing harder the more excited it is.
    const excitement = state.excitement;
    for (const person of crowd) {
      const bob = excitement * (2.5 + Math.sin(time * 9 + person.phase) * 3.5);
      context.fillStyle = person.colour;
      context.beginPath();
      context.arc(person.x, person.y - Math.max(0, bob), person.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // Mown stripes.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, CENTRE_Y, 72, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH.x + PITCH.width / 2, CENTRE_Y, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const left = side === 0;
      const boxW = 150;
      const boxH = 300;
      const sixW = 62;
      const sixH = 170;
      const bx = left ? PITCH.x : PITCH.x + PITCH.width - boxW;
      context.strokeRect(bx, CENTRE_Y - boxH / 2, boxW, boxH);
      const sx = left ? PITCH.x : PITCH.x + PITCH.width - sixW;
      context.strokeRect(sx, CENTRE_Y - sixH / 2, sixW, sixH);
      // Penalty spot and arc.
      const spotX = left ? PITCH.x + 108 : PITCH.x + PITCH.width - 108;
      context.beginPath();
      context.arc(spotX, CENTRE_Y, 4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(spotX, CENTRE_Y, 62, left ? -Math.PI / 3 : Math.PI - Math.PI / 3, left ? Math.PI / 3 : Math.PI + Math.PI / 3);
      context.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, start] of [
      [PITCH.x, PITCH.y, 0],
      [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
      [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
      [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
    ]) {
      context.beginPath();
      context.arc(cx, cy, 14, start, start + Math.PI / 2);
      context.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const left = side === 0;
      const gx = left ? GOAL_X.left : GOAL_X.right;
      const depth = 18;
      const top = CENTRE_Y - GOAL_HALF;
      const bottom = CENTRE_Y + GOAL_HALF;
      // Net: a shallow box behind the line, hatched.
      context.fillStyle = 'rgba(255,255,255,0.08)';
      context.fillRect(left ? gx - depth : gx, top, depth, GOAL_HALF * 2);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let y = top + 8; y < bottom; y += 12) {
        context.beginPath();
        context.moveTo(left ? gx - depth : gx, y);
        context.lineTo(left ? gx : gx + depth, y);
        context.stroke();
      }
      for (let x = (left ? gx - depth : gx) + 6; x < (left ? gx : gx + depth); x += 9) {
        context.beginPath();
        context.moveTo(x, top);
        context.lineTo(x, bottom);
        context.stroke();
      }
      // Frame and posts.
      context.strokeStyle = '#ffffff';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(gx, top);
      context.lineTo(left ? gx - depth : gx + depth, top);
      context.lineTo(left ? gx - depth : gx + depth, bottom);
      context.lineTo(gx, bottom);
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(gx, top, 5, 0, Math.PI * 2);
      context.arc(gx, bottom, 5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPlayers(state, screen) {
    const { players, ball, controlled } = state;
    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      const team = TEAMS[player.team];
      // Shadow.
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.ellipse(player.x + 2, player.y + PLAYER.radius - 2, PLAYER.radius, 5, 0, 0, Math.PI * 2);
      context.fill();
      // Controlled-player ring and arrow.
      if (i === controlled && screen === SCREEN_PLAY) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 2.5;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 6, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(player.x, player.y - PLAYER.radius - 22);
        context.lineTo(player.x - 7, player.y - PLAYER.radius - 12);
        context.lineTo(player.x + 7, player.y - PLAYER.radius - 12);
        context.closePath();
        context.fill();
      }
      // Body.
      context.fillStyle = team.kit;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.kitDark;
      context.lineWidth = 2;
      context.stroke();
      // Facing tick.
      context.strokeStyle = team.trim;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(player.x, player.y);
      context.lineTo(player.x + player.faceX * (PLAYER.radius - 2), player.y + player.faceY * (PLAYER.radius - 2));
      context.stroke();
      // Number.
      context.fillStyle = team.trim;
      context.font = `bold 12px ${FONT}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(String(player.num), player.x, player.y + 0.5);
      // Ball carrier gets a small white ring.
      if (ball.owner === player) {
        context.strokeStyle = 'rgba(255,255,255,0.8)';
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 2.5, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawBall(state) {
    const { ball } = state;
    const lift = ball.z;
    // Shadow stays on the grass; the ball rises above it.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(ball.x + 3, ball.y + 4, BALL.radius, BALL.radius * 0.45, 0, 0, Math.PI * 2);
    context.fill();
    const y = ball.y - lift * 0.35;
    const scale = 1 + lift / 220;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, y, BALL.radius * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#222';
    context.lineWidth = 1;
    context.stroke();
    // Pentagon patch and seams, so the ball reads at speed.
    context.fillStyle = '#222';
    context.beginPath();
    context.arc(ball.x, y, 3.2 * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(34,34,34,0.5)';
    context.beginPath();
    context.moveTo(ball.x - BALL.radius * 0.8, y - BALL.radius * 0.4);
    context.lineTo(ball.x - 2, y - 1);
    context.moveTo(ball.x + BALL.radius * 0.8, y - BALL.radius * 0.4);
    context.lineTo(ball.x + 2, y - 1);
    context.moveTo(ball.x, y + BALL.radius * 0.85);
    context.lineTo(ball.x, y + 2);
    context.stroke();
  }

  function drawParticles(state) {
    for (const particle of state.particles) {
      context.globalAlpha = Math.max(0, Math.min(1, particle.life));
      context.fillStyle = particle.colour;
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
  }

  function drawScoreboard(state) {
    const text = `${TEAMS[0].name} ${state.score[0]}  –  ${state.score[1]} ${TEAMS[1].name}`;
    const clock = clockText(state.timeLeft);
    context.font = `bold 22px ${FONT}`;
    const textWidth = context.measureText(text).width;
    const clockWidth = context.measureText(clock).width;
    const width = Math.max(textWidth, 300) + clockWidth + 90;
    const x = (FIELD.width - width) / 2;
    roundRect(context, x, 12, width, 44, 10);
    context.fillStyle = PALETTE.panel;
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = TEAMS[0].kit;
    context.fillRect(x + 10, 22, 26, 24);
    context.fillStyle = TEAMS[1].kit;
    context.fillRect(x + width - 36, 22, 26, 24);
    context.fillStyle = PALETTE.text;
    context.font = `bold 22px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, FIELD.width / 2 - 8, 35);
    context.fillStyle = PALETTE.gold;
    context.font = `bold 20px ${FONT}`;
    context.fillText(clock, x + width - 62, 35);
    lastScoreText = text;
  }

  function drawPlayHud(state, pointer) {
    const { players, ball, controlled } = state;
    const player = players[controlled];
    // Both HUD pills sit inside the pitch's bottom edge, clear of the crowd stands.
    const hudY = PITCH.y + PITCH.height - 32;
    if (player) {
      // Stamina bar, bottom left.
      const width = 170;
      const x = PITCH.x + 12;
      const y = hudY;
      roundRect(context, x - 6, y - 18, width + 12, 34, 8);
      context.fillStyle = 'rgba(0,0,0,0.5)';
      context.fill();
      const ratio = player.stamina / PLAYER.staminaMax;
      context.fillStyle = ratio < 0.25 ? '#e0403c' : player.sprintLocked ? '#e08a3c' : PALETTE.gold;
      if (ratio > 0.01) {
        roundRect(context, x + 2, y + 2, (width - 4) * ratio, 10, 5);
        context.fill();
      }
      context.fillStyle = PALETTE.text;
      context.font = `bold 12px ${FONT}`;
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.fillText('SPRINT', x, y - 11);
      // Aim line from the carrier toward the pointer.
      if (ball.owner === player && pointer) {
        context.strokeStyle = 'rgba(255,217,77,0.55)';
        context.lineWidth = 2;
        context.setLineDash([6, 6]);
        context.beginPath();
        context.moveTo(ball.x, ball.y);
        const dx = pointer.x - ball.x;
        const dy = pointer.y - ball.y;
        const length = Math.hypot(dx, dy) || 1;
        context.lineTo(ball.x + (dx / length) * 64, ball.y + (dy / length) * 64);
        context.stroke();
        context.setLineDash([]);
      }
    }
    // Controls hint, bottom right.
    context.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(context, PITCH.x + PITCH.width - 472, hudY - 18, 460, 34, 8);
    context.fill();
    context.fillStyle = PALETTE.muted;
    context.font = `12px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('WASD move  ·  Shift sprint  ·  Space / click pass  ·  X / right-click shoot  ·  P pause', PITCH.x + PITCH.width - 242, hudY + 0);
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.lastScorer];
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = team.kit;
    context.font = `bold 84px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('GOAL!', FIELD.width / 2, FIELD.height / 2 - 30);
    context.fillStyle = PALETTE.text;
    context.font = `bold 30px ${FONT}`;
    context.fillText(`${team.full}  ${state.score[0]} – ${state.score[1]}`, FIELD.width / 2, FIELD.height / 2 + 34);
    context.fillStyle = PALETTE.gold;
    context.font = `18px ${FONT}`;
    context.fillText('The crowd goes wild', FIELD.width / 2, FIELD.height / 2 + 70);
  }

  function drawKickoff(state) {
    context.fillStyle = PALETTE.text;
    context.font = `bold 30px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const team = TEAMS[state.kickoffTeam];
    context.fillText(`${team.full} to kick off`, FIELD.width / 2, 130);
  }

  function drawTitle(state) {
    context.fillStyle = 'rgba(6, 16, 11, 0.62)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.gold;
    context.font = `bold 30px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('THE MAKE.FUN CUP', FIELD.width / 2, 148);
    context.fillStyle = PALETTE.text;
    context.font = `bold 88px ${FONT}`;
    context.fillText('STRIKER STREET', FIELD.width / 2, 222);
    context.fillStyle = PALETTE.muted;
    context.font = `24px ${FONT}`;
    context.fillText('Six-a-side street soccer — two minutes, one cup, no mercy.', FIELD.width / 2, 272);
    // Team cards.
    for (const side of [0, 1]) {
      const team = TEAMS[side];
      const x = FIELD.width / 2 + (side === 0 ? -330 : 90);
      roundRect(context, x, 320, 240, 96, 12);
      context.fillStyle = PALETTE.panel;
      context.fill();
      context.strokeStyle = team.kit;
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = team.kit;
      context.beginPath();
      context.arc(x + 40, 368, 24, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = team.trim;
      context.font = `bold 20px ${FONT}`;
      context.textAlign = 'center';
      context.fillText(String(side === 0 ? 'YOU' : 'CPU'), x + 40, 369);
      context.fillStyle = PALETTE.text;
      context.font = `bold 24px ${FONT}`;
      context.textAlign = 'left';
      context.fillText(team.full, x + 76, 356);
      context.fillStyle = PALETTE.muted;
      context.font = `16px ${FONT}`;
      context.fillText(side === 0 ? 'You control the blue' : 'The red machine', x + 76, 384);
    }
    context.fillStyle = PALETTE.text;
    context.font = `bold 22px ${FONT}`;
    context.textAlign = 'center';
    context.fillText('Press ENTER or click to kick off', FIELD.width / 2, 462);
    context.fillStyle = PALETTE.muted;
    context.font = `17px ${FONT}`;
    context.fillText('Move  WASD / arrows      Sprint  Shift      Pass  Space / left-click (aim with the mouse)', FIELD.width / 2, 500);
    context.fillText('Shoot  X / right-click      Tackle  Space when defending      Pause  P      Restart  R', FIELD.width / 2, 526);
    context.fillText('Pass, press and shoot — stamina rewards shaping a move, not chasing the ball.', FIELD.width / 2, 562);
    const last = readLastResult();
    if (last) {
      context.fillStyle = PALETTE.gold;
      context.font = `bold 17px ${FONT}`;
      context.fillText(`Last result: ${last}`, FIELD.width / 2, 600);
    }
  }

  function drawPaused() {
    context.fillStyle = 'rgba(6, 16, 11, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.text;
    context.font = `bold 56px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 20);
    context.fillStyle = PALETTE.muted;
    context.font = `20px ${FONT}`;
    context.fillText('Press P to resume — R restarts the match', FIELD.width / 2, FIELD.height / 2 + 26);
  }

  function drawFullTime(state) {
    context.fillStyle = 'rgba(6, 16, 11, 0.66)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const home = state.score[0];
    const away = state.score[1];
    const result = home > away ? 'AZURE WIN THE CUP!' : home < away ? 'CRIMSON WIN THE CUP' : 'A HARD-FOUGHT DRAW';
    context.fillStyle = home >= away ? PALETTE.gold : PALETTE.text;
    context.font = `bold 58px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('FULL TIME', FIELD.width / 2, 178);
    context.fillStyle = PALETTE.text;
    context.font = `bold 40px ${FONT}`;
    context.fillText(result, FIELD.width / 2, 238);
    context.font = `bold 64px ${FONT}`;
    context.fillText(`${TEAMS[0].name}  ${home} – ${away}  ${TEAMS[1].name}`, FIELD.width / 2, 316);
    context.fillStyle = PALETTE.muted;
    context.font = `20px ${FONT}`;
    context.fillText(`Shots on target — Azure ${state.shotsOnTarget[0]} · Crimson ${state.shotsOnTarget[1]}`, FIELD.width / 2, 376);
    context.fillStyle = PALETTE.text;
    context.font = `bold 22px ${FONT}`;
    context.fillText('Press R to play again', FIELD.width / 2, 436);
  }

  function readLastResult() {
    try {
      return window.localStorage.getItem('striker-street.last-result');
    } catch {
      return null;
    }
  }
}
