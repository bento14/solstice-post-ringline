// Solstice Post — entry point. State machine (title / flying / paused /
// debrief), fixed-timestep flight at 60 Hz, render every animation frame.
import { MISSIONS } from './config.js';
import { newSortie, stepFlight, targetOf } from './flight.js';
import { drawScene } from './render.js';
import { drawHud, drawTitle, drawDebrief, drawPaused, titleLayout } from './hud.js';
import { Input } from './input.js';
import { Sound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = new Input(canvas);
const sound = new Sound();

let viewW = 1280, viewH = 720;
function resize() {
  const dpr = Math.min(1.3, window.devicePixelRatio || 1);
  viewW = window.innerWidth; viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr); canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize); resize();

let selected = 0;
let state = newSortie(0);
state.mode = 'title';
let paused = false;
let titleClock = 0;

// Title backdrop: the courier already airborne over the dawn valley, flying
// herself gently toward the first ring while you choose a mission.
function titleFlight(dt) {
  titleClock += dt;
  const p = state.plane;
  p.z += 46 * dt;
  p.x = Math.sin(titleClock * 0.24) * 130;
  p.y = 335 + Math.sin(titleClock * 0.5) * 16;
  p.roll = Math.cos(titleClock * 0.24) * 0.17;
  p.pitch = Math.cos(titleClock * 0.5) * 0.03;
  p.heading = Math.cos(titleClock * 0.24) * 0.06;
  p.speedKt = 112; p.throttle = 0.62; p.vspeed = Math.cos(titleClock * 0.5) * 8;
  p.windKt = MISSIONS[state.missionIdx].windKt;
  if (p.z > 1500) { p.z = -250; }
}

function startMission(idx) {
  selected = idx;
  state = newSortie(idx);
  paused = false;
  sound.ensure(); sound.event('click');
  status.textContent = `${MISSIONS[idx].name}. Thread the gold rings, then land on runway 36.`;
}

function toTitle() {
  state = newSortie(selected);
  state.mode = 'title';
  paused = false;
}

const inRect = (c, r) => c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h;

function handleKeysAndClicks() {
  const pressed = input.takePressed();
  const clicks = input.takeClicks();
  if (pressed.size || clicks.length) sound.ensure();
  if (pressed.has('m')) { sound.muted = !sound.muted; }
  if (state.mode === 'title') {
    for (const k of ['1', '2', '3']) if (pressed.has(k)) { selected = Number(k) - 1; state = newSortie(selected); state.mode = 'title'; sound.event('click'); }
    if (pressed.has('c')) state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
    if (pressed.has('enter') || pressed.has(' ')) startMission(selected);
    const L = titleLayout(viewW, viewH);
    for (const click of clicks) {
      L.cards.forEach((card, i) => { if (inRect(click, card)) { selected = i; state = newSortie(i); state.mode = 'title'; sound.event('click'); } });
      if (inRect(click, L.start)) startMission(selected);
    }
    return;
  }
  if (state.mode === 'flying') {
    if (pressed.has('c')) { state.camera = state.camera === 'chase' ? 'cockpit' : 'chase'; sound.event('click'); }
    if (pressed.has('p') || pressed.has('escape')) paused = !paused;
    if (pressed.has('r')) startMission(state.missionIdx);
    return;
  }
  // Debrief (won / crashed).
  if (pressed.has('escape')) toTitle();
  else if (pressed.has('r')) startMission(state.missionIdx);
  else if (pressed.has('enter') || pressed.has(' ')) {
    startMission(state.mode === 'won' && state.missionIdx < 2 ? state.missionIdx + 1 : state.missionIdx);
  }
  if (clicks.length && state.mode !== 'flying') { /* clicks on debrief do nothing; keys are labelled */ }
}

const STEP = 1 / 60;
let accumulator = 0, last = performance.now(), elapsed = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.2, (now - last) / 1000);
  last = now; elapsed += dt;
  handleKeysAndClicks();

  if (state.mode === 'title') {
    titleFlight(dt);
  } else if (state.mode === 'flying' && !paused) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const events = stepFlight(state, input.actions(), STEP);
      for (const e of events) sound.event(e);
      if (state.mode !== 'flying') {
        status.textContent = state.mode === 'won' ? `Mail delivered. Score ${state.score}.` : `Sortie lost. ${state.endReason}`;
        break;
      }
    }
  }
  sound.engineUpdate(state.plane.throttle, state.plane.speedKt, state.mode === 'flying' && !paused);

  const proj = drawScene(ctx, viewW, viewH, state, elapsed);
  if (state.mode === 'title') {
    drawTitle(ctx, viewW, viewH, selected, elapsed);
  } else {
    drawHud(ctx, viewW, viewH, state, proj, elapsed);
    if (state.mode === 'won' || state.mode === 'crashed') drawDebrief(ctx, viewW, viewH, state);
    if (paused && state.mode === 'flying') drawPaused(ctx, viewW, viewH);
  }
}
requestAnimationFrame(frame);

// Read-only snapshot for automated play-testing; it cannot steer the plane.
window.SOLSTICE_POST = {
  snapshot() {
    const p = state.plane;
    return {
      mode: state.mode, mission: state.missionIdx, camera: state.camera, paused,
      ringIdx: state.ringIdx, score: state.score, time: state.time,
      plane: { x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch, roll: p.roll, speedKt: p.speedKt, throttle: p.throttle, fuel: p.fuel, hull: p.hull, vspeed: p.vspeed },
      target: targetOf(state),
    };
  },
};
