// Flight model: one mail plane, fixed-timestep physics, and the rules that
// turn a sortie into decisions — throttle vs climb, bank vs turn, fuel, hull,
// stall, crosswind, ring clips and the landing grade.
import { MISSIONS, RUNWAY, START, RING_RADIUS, STALL_KT, MAX_KT } from './config.js';
import { terrainHeight, onRunway } from './world.js';

const KT = 0.68; // arcade knots -> m/s, so a sortie is a tight two minutes
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function newSortie(missionIdx) {
  const m = MISSIONS[missionIdx];
  return {
    missionIdx, mode: 'flying', time: 0, ringIdx: 0, score: 0,
    message: '', messageT: 0, shake: 0, camera: 'chase', grade: '', endReason: '',
    plane: {
      x: START.x, y: START.y, z: START.z, heading: START.heading,
      pitch: 0, roll: 0, speedKt: START.speedKt, throttle: 0.62,
      fuel: m.fuel, hull: 100, vspeed: 0, stalled: false, windKt: 0,
    },
  };
}

export function targetOf(state) {
  const m = MISSIONS[state.missionIdx];
  if (state.ringIdx < m.rings.length) {
    const [x, y, z] = m.rings[state.ringIdx];
    return { x, y, z, kind: 'ring', label: `RING ${state.ringIdx + 1}/${m.rings.length}` };
  }
  return { x: RUNWAY.x, y: 24, z: RUNWAY.z0 + 260, kind: 'runway', label: 'LAND · RWY 36' };
}

function say(state, text, secs = 2.6) { state.message = text; state.messageT = secs; }

// Advance one fixed step. `input` is actions, not keys: pitch/roll in -1..1,
// throttleDelta in -1..1, brake boolean. Returns event names for sound/FX.
export function stepFlight(state, input, dt) {
  const events = [];
  const m = MISSIONS[state.missionIdx];
  const p = state.plane;
  state.time += dt;
  if (state.messageT > 0) state.messageT -= dt;
  state.shake = Math.max(0, state.shake - dt * 2.2);

  // Throttle and energy: climbing bleeds speed, diving buys it back.
  p.throttle = clamp(p.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const engine = p.fuel > 0 ? p.throttle : 0;
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - dt * (0.22 + p.throttle * 0.55));
  if (p.fuel === 0 && !state.fuelWarned) { state.fuelWarned = true; say(state, 'FUEL EMPTY — GLIDE HER HOME', 4); events.push('warn'); }

  const pitchTarget = input.pitch * 0.34;                    // radians, nose up positive
  p.pitch += clamp(pitchTarget - p.pitch, -dt * 0.9, dt * 0.9);
  const rollTarget = input.roll * 0.96;                      // ~55 degrees of bank
  p.roll += clamp(rollTarget - p.roll, -dt * 2.4, dt * 2.4);

  p.stalled = p.speedKt < STALL_KT;
  if (p.stalled) p.pitch -= dt * 0.55;                       // nose drops, as it should

  const accel = engine * 11 - 3.4 - Math.sin(p.pitch) * 19 - (p.speedKt - 100) * 0.09 - (input.brake ? 9 : 0);
  p.speedKt = clamp(p.speedKt + accel * dt * 1.94, 24, MAX_KT + 26);
  if (p.speedKt > MAX_KT) {                                  // overspeed shakes the airframe apart
    p.hull -= dt * 4.5; state.shake = Math.max(state.shake, 0.55);
    if (!state.overWarned) { state.overWarned = true; say(state, 'OVERSPEED — HULL STRAINING', 3); events.push('warn'); }
  } else state.overWarned = false;

  // Banked turn: heading rate grows with tan(roll), eases with speed.
  const speedMs = p.speedKt * KT;
  p.heading += (Math.tan(p.roll) * 9.81 / Math.max(26, speedMs * 0.72)) * dt;
  p.vspeed = Math.sin(p.pitch) * speedMs - (p.stalled ? 9 : 0) - (engine === 0 ? 2.2 : 0);

  // Crosswind: steady push plus gusts that breathe on the canyon/night runs.
  p.windKt = m.windKt + Math.sin(state.time * 0.7 + p.z / 900) * m.gustKt;
  const windMs = p.windKt * KT;

  const prev = { x: p.x, y: p.y, z: p.z };
  p.x += (Math.sin(p.heading) * speedMs + windMs) * dt;
  p.z += Math.cos(p.heading) * speedMs * dt;
  p.y += p.vspeed * dt;
  p.y = Math.min(p.y, 1250);

  // Ring gate: judged where the flight path crosses the ring's plane.
  if (state.ringIdx < m.rings.length) {
    const [rx, ry, rz] = m.rings[state.ringIdx];
    if (prev.z < rz && p.z >= rz) {
      const t = (rz - prev.z) / Math.max(0.001, p.z - prev.z);
      const cx = prev.x + (p.x - prev.x) * t, cy = prev.y + (p.y - prev.y) * t;
      const off = Math.hypot(cx - rx, cy - ry);
      if (off <= RING_RADIUS) {
        const centred = 1 - off / RING_RADIUS;
        const pts = 400 + Math.round(600 * centred);
        state.score += pts; state.ringIdx++;
        say(state, centred > 0.72 ? `DEAD CENTRE +${pts}` : `RING THREADED +${pts}`);
        events.push('ring');
        if (state.ringIdx === m.rings.length) say(state, 'ALL RINGS — BRING HER DOWN ON 36', 4);
      } else if (off <= RING_RADIUS + 34) {
        p.hull -= 9; state.shake = 1; say(state, 'CLIPPED THE RING — HULL -9', 3); events.push('clip');
      } else {
        say(state, 'RING MISSED — LOOP BACK FOR IT', 3.2); events.push('miss');
      }
    }
  }

  // Ground contact: a landing on 36, a scrape, or the end of the sortie.
  const ground = terrainHeight(p.x, p.z, state.missionIdx);
  if (p.y <= ground + 2.2) {
    const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    const aligned = headingDeg < 28 || headingDeg > 332;
    if (onRunway(p.x, p.z) && state.ringIdx >= m.rings.length) {
      if (!aligned) return crash(state, events, 'Ground-looped across runway 36. The mail is scattered, the pilot is sheepish.');
      if (p.vspeed < -11) return crash(state, events, 'Arrived like a dropped piano. Runway 36 keeps the wreck as a warning.');
      if (p.speedKt > 142) { p.hull -= 14; state.shake = 1; p.y = ground + 26; p.pitch = 0.1; say(state, 'TOO HOT — BOUNCED! BRAKE AND FLARE', 3.4); events.push('clip'); return events; }
      return land(state, events);
    }
    if (onRunway(p.x, p.z) && aligned && p.speedKt <= 142 && p.vspeed >= -11) {
      return crash(state, events, 'Down safe on 36 — but the rings are still unthreaded and the mail undelivered.');
    }
    return crash(state, events, ground > 60
      ? 'Met the high ground at flying speed. The valley keeps another courier.'
      : 'Put her into the fields short of the strip. The mail is damp, the lesson is clear.');
  }
  if (p.hull <= 0) return crash(state, events, 'The airframe gave up before the pilot did. She came apart over the valley.');
  if (Math.abs(p.x) > 5200 || p.z < -2600 || p.z > 9800) {
    return crash(state, events, 'Flew off the edge of the chart and into the story pilots tell about you.');
  }
  return events;
}

function land(state, events) {
  const m = MISSIONS[state.missionIdx];
  const p = state.plane;
  const smooth = clamp(1 - Math.abs(p.vspeed) / 9, 0, 1);
  const timeBonus = Math.max(0, Math.round((m.parSec - state.time) * 12));
  state.score += 1200 + Math.round(smooth * 800) + Math.round(p.fuel * 6) + Math.round(p.hull * 4) + timeBonus;
  state.grade = smooth > 0.82 && p.hull > 88 ? 'S — GREASED IT' : smooth > 0.6 ? 'A — SILK' : smooth > 0.38 ? 'B — FIRM' : 'C — ARRIVED';
  state.mode = 'won';
  state.endReason = 'Wheels kiss the centreline, the prop ticks down, and the night clerk stamps the mail RECEIVED.';
  events.push('land');
  return events;
}

function crash(state, events, reason) {
  state.mode = 'crashed';
  state.grade = '—';
  state.endReason = reason;
  state.shake = 1.4;
  events.push('crash');
  return events;
}

export { clamp };
