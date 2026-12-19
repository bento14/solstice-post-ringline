// HUD and screens: the big readable ALT / SPD / HDG block, compass tape,
// objective marker, fuel & hull, lit instrument strip, title and debrief.
import { MISSIONS, CONTROLS } from './config.js';
import { targetOf } from './flight.js';
import { drawGauge, drawHorizon } from './render.js';

const panel = (ctx, x, y, w, h, r = 12) => {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(10,14,22,0.62)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,213,130,0.4)'; ctx.lineWidth = 1.4; ctx.stroke();
};
const headingDeg = (p) => Math.round(((p.heading * 180 / Math.PI) % 360 + 360) % 360) || 360;

export function drawHud(ctx, w, h, state, proj, time) {
  const p = state.plane;
  const m = MISSIONS[state.missionIdx];
  // Primary flight block, top-left: altitude, speed, heading at a glance.
  panel(ctx, 16, 16, 252, 118);
  ctx.textAlign = 'left';
  const rows = [
    ['ALT', `${Math.round(p.y * 3.281).toLocaleString('en-US')}`, 'FT', '#9fe8ff'],
    ['SPD', `${Math.round(p.speedKt)}`, 'KT', p.stalled ? '#ff6a5e' : '#ffd873'],
    ['HDG', `${String(headingDeg(p)).padStart(3, '0')}°`, 'MAG', '#ffb37a'],
  ];
  rows.forEach(([label, value, unit, colour], i) => {
    const y = 52 + i * 36;
    ctx.fillStyle = 'rgba(210,220,230,0.85)'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(label, 32, y);
    ctx.fillStyle = colour; ctx.font = 'bold 30px ui-monospace, monospace';
    ctx.fillText(value, 92, y + 2);
    ctx.fillStyle = 'rgba(210,220,230,0.7)'; ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(unit, 92 + ctx.measureText(value).width + 34, y + 2);
  });
  // Vertical-speed caret beside altitude.
  ctx.fillStyle = p.vspeed > 1 ? '#52e88a' : p.vspeed < -4 ? '#ff6a5e' : 'rgba(220,226,232,0.7)';
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText(`${p.vspeed >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(p.vspeed * 196.85))}`, 196, 52);

  drawCompass(ctx, w, p);
  drawObjective(ctx, w, h, state, proj, time);

  // Mission + aircraft state, top-right.
  panel(ctx, w - 268, 16, 252, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(m.name.toUpperCase(), w - 252, 42);
  ctx.fillStyle = 'rgba(225,232,240,0.92)'; ctx.font = 'bold 14px ui-monospace, monospace';
  const tgt = targetOf(state);
  ctx.fillText(`${tgt.label}   SCORE ${state.score.toLocaleString('en-US')}`, w - 252, 66);
  bar(ctx, w - 252, 80, 220, 'FUEL', p.fuel / 100, p.fuel < 18 ? '#ff6a5e' : '#ffd873', `${Math.round(p.fuel)}`);
  bar(ctx, w - 252, 106, 220, 'HULL', p.hull / 100, p.hull < 45 ? '#ff6a5e' : '#52e88a', `${Math.round(p.hull)}`);

  // Throttle + wind, bottom-right.
  panel(ctx, w - 268, h - 86, 252, 70);
  bar(ctx, w - 252, h - 66, 220, 'THR', p.throttle, '#ffb37a', `${Math.round(p.throttle * 100)}%`);
  ctx.fillStyle = 'rgba(225,232,240,0.9)'; ctx.font = 'bold 13px ui-monospace, monospace'; ctx.textAlign = 'left';
  ctx.fillText(`WIND → ${Math.abs(Math.round(p.windKt))} KT   ${fmtTime(state.time)}`, w - 252, h - 28);

  if (state.camera === 'chase') drawInstrumentStrip(ctx, w, h, p);
  drawReticle(ctx, w, h, p);
  if (state.messageT > 0 && state.message) banner(ctx, w, h * 0.845, state.message, '#ffe9b8');
  if (p.stalled && state.mode === 'flying' && Math.sin(time * 7) > -0.2) {
    banner(ctx, w, h * 0.62, '⚠ STALL — NOSE DOWN, THROTTLE UP', '#ff6a5e');
  }
}

function bar(ctx, x, y, wdt, label, frac, colour, value) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(210,220,230,0.85)'; ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 46, y - 7, wdt - 86, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x + 46, y - 7, Math.max(4, (wdt - 86) * Math.max(0, Math.min(1, frac))), 13, 6); ctx.fill();
  ctx.fillStyle = '#f2f4f6'; ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText(value, x + wdt - 34, y + 4);
}

function drawCompass(ctx, w, p) {
  const cw = 380, x = w / 2 - cw / 2, y = 16;
  panel(ctx, x, y, cw, 46, 10);
  const deg = headingDeg(p);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, cw - 8, 38, 8); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const hd = ((deg + d) % 360 + 360) % 360;
    const sx = w / 2 + d * 3.1;
    const card = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW', 360: 'N' }[hd];
    ctx.fillStyle = card ? '#ffd873' : 'rgba(220,226,232,0.75)';
    ctx.font = `bold ${card ? 17 : 12}px system-ui, sans-serif`;
    ctx.fillText(card ?? String(Math.round(hd / 10) % 36), sx, y + 30);
    ctx.fillRect(sx - 1, y + 34, 2, 6);
  }
  ctx.restore();
  ctx.fillStyle = '#ffcf5e';
  ctx.beginPath(); ctx.moveTo(w / 2 - 8, y + 2); ctx.lineTo(w / 2 + 8, y + 2); ctx.lineTo(w / 2, y + 13); ctx.closePath(); ctx.fill();
}

function drawObjective(ctx, w, h, state, proj, time) {
  const tgt = targetOf(state);
  const pt = proj.project(tgt.x, tgt.y, tgt.z);
  const dist = Math.hypot(tgt.x - state.plane.x, tgt.y - state.plane.y, tgt.z - state.plane.z);
  let x, y, offscreen = false;
  if (pt && pt.x > 30 && pt.x < w - 30 && pt.y > 80 && pt.y < h - 40) { x = pt.x; y = pt.y; }
  else {
    offscreen = true;
    const bearing = Math.atan2(tgt.x - state.plane.x, tgt.z - state.plane.z);
    let rel = bearing - state.plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    x = w / 2 + Math.max(-1, Math.min(1, rel / 1.1)) * (w / 2 - 90);
    y = h * 0.3;
  }
  const pulse = 1 + Math.sin(time * 4.2) * 0.14;
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.scale(pulse, pulse);
  ctx.strokeStyle = '#ffcf5e'; ctx.lineWidth = 3.4; ctx.shadowColor = 'rgba(255,180,40,0.9)'; ctx.shadowBlur = 10;
  ctx.strokeRect(-13, -13, 26, 26);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.fillStyle = 'rgba(8,10,16,0.55)';
  const label = `${tgt.label} · ${dist >= 1000 ? (dist / 1000).toFixed(1) + ' KM' : Math.round(dist) + ' M'}`;
  const tw = ctx.measureText(label).width;
  ctx.beginPath(); ctx.roundRect(x - tw / 2 - 9, y + 22, tw + 18, 24, 7); ctx.fill();
  ctx.fillStyle = '#ffe9b8'; ctx.fillText(label, x, y + 39);
  if (offscreen) { ctx.fillStyle = '#ffcf5e'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.fillText(x < w / 2 ? '◀' : '▶', x, y - 24); }
}

// Lit round instruments along the bottom-left in chase view, so the panel is
// flown, not just drawn — they mirror the cockpit gauges.
function drawInstrumentStrip(ctx, w, h, p) {
  const r = 47, y = h - 64;
  panel(ctx, 14, h - 124, r * 6.4 + 26, 110, 14);
  drawGauge(ctx, 14 + r + 8, y, r, 'SPD', `${Math.round(p.speedKt)}`, 'KT', (p.speedKt - 40) / 160, '#ffd873');
  drawHorizon(ctx, 14 + r * 3.14 + 8, y, r, p);
  drawGauge(ctx, 14 + r * 5.28 + 8, y, r, 'ALT', `${Math.round(p.y * 3.281)}`, 'FT', (p.y * 3.281) / 4200, '#9fe8ff');
}

function drawReticle(ctx, w, h, p) {
  const x = w / 2, y = h * 0.46;
  ctx.strokeStyle = 'rgba(255,233,184,0.85)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(x, y, 17, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 34, y); ctx.lineTo(x - 22, y); ctx.moveTo(x + 22, y); ctx.lineTo(x + 34, y);
  ctx.moveTo(x, y - 30); ctx.lineTo(x, y - 22); ctx.stroke();
  // Flight-path marker drifts with pitch so climb/descent is visible.
  const fy = y - p.vspeed * 2.1;
  ctx.strokeStyle = '#52e88a';
  ctx.beginPath(); ctx.arc(x, fy, 7, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 17, fy); ctx.lineTo(x - 8, fy); ctx.moveTo(x + 8, fy); ctx.lineTo(x + 17, fy); ctx.stroke();
}

function banner(ctx, w, y, text, colour) {
  ctx.font = 'bold 25px system-ui, sans-serif'; ctx.textAlign = 'center';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(10,14,22,0.68)';
  ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 20, y - 34, tw + 40, 48, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,213,130,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = colour; ctx.fillText(text, w / 2, y);
}

export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Title layout is shared with main.js so clicks land on the drawn cards.
export function titleLayout(w, h) {
  return {
    panel: { x: 34, y: 30, w: Math.min(560, w * 0.52), h: h - 60 },
    cards: MISSIONS.map((_, i) => ({ x: 58, y: 196 + i * 92, w: Math.min(512, w * 0.52 - 48), h: 80 })),
    start: { x: 58, y: h - 118, w: 250, h: 54 },
  };
}

export function drawTitle(ctx, w, h, selected, time) {
  const L = titleLayout(w, h);
  panel(ctx, L.panel.x, L.panel.y, L.panel.w, L.panel.h, 18);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd873'; ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('✉  THE RINGLINE MAIL SERVICE', 58, 72);
  ctx.fillStyle = '#fdf6e3'; ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText('SOLSTICE POST', 56, 126);
  ctx.fillStyle = 'rgba(232,238,246,0.92)'; ctx.font = '17px system-ui, sans-serif';
  wrap(ctx, 'Thread every gold ring over the valley, mind your fuel and hull, then grease her onto runway 36.', 58, 156, L.panel.w - 48, 23);
  MISSIONS.forEach((m, i) => {
    const c = L.cards[i];
    ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 12);
    ctx.fillStyle = i === selected ? 'rgba(255,183,71,0.22)' : 'rgba(255,255,255,0.07)'; ctx.fill();
    ctx.strokeStyle = i === selected ? '#ffcf5e' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = i === selected ? 2.4 : 1.2; ctx.stroke();
    ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(m.name, c.x + 16, c.y + 28);
    ctx.fillStyle = 'rgba(232,238,246,0.88)'; ctx.font = '13.5px system-ui, sans-serif';
    wrap(ctx, m.brief, c.x + 16, c.y + 50, c.w - 32, 18);
  });
  const s = L.start;
  ctx.beginPath(); ctx.roundRect(s.x, s.y, s.w, s.h, 12);
  ctx.fillStyle = '#c8452c'; ctx.fill();
  ctx.strokeStyle = '#ffd873'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff7e6'; ctx.font = 'bold 21px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('▶  FLY  (Enter)', s.x + s.w / 2, s.y + 35);
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(232,238,246,0.85)'; ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('C cockpit · P pause · M mute', s.x + s.w + 18, s.y + 34);
  // Controls card, bottom-right over the live valley.
  const cw = 398, cx0 = w - cw - 26, cy0 = h - 232;
  panel(ctx, cx0, cy0, cw, 206, 14);
  ctx.fillStyle = '#ffd873'; ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('CONTROLS', cx0 + 18, cy0 + 30);
  CONTROLS.forEach(([key, what], i) => {
    const y = cy0 + 58 + i * 21;
    ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.fillText(key, cx0 + 18, y);
    ctx.fillStyle = 'rgba(232,238,246,0.88)'; ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(what, cx0 + 202, y);
  });
  if (Math.sin(time * 2.6) > -0.35) {
    ctx.fillStyle = 'rgba(255,247,230,0.95)'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('pick a mission — 1 · 2 · 3 or click', w * 0.72, 52);
  }
}

export function drawDebrief(ctx, w, h, state) {
  const won = state.mode === 'won';
  const pw = 560, ph = 430, x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#52e88a' : '#ff6a5e'; ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(won ? '✉  MAIL DELIVERED' : '✉  SORTIE LOST', w / 2, y + 48);
  ctx.fillStyle = '#fdf6e3'; ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(won ? 'Runway 36, home.' : 'Down in the valley.', w / 2, y + 98);
  ctx.fillStyle = 'rgba(232,238,246,0.92)'; ctx.font = '16px system-ui, sans-serif';
  wrapCentred(ctx, state.endReason, w / 2, y + 132, pw - 90, 22);
  const m = MISSIONS[state.missionIdx];
  const p = state.plane;
  const stats = [
    ['MISSION', m.name.split('·')[1].trim()], ['RINGS', `${state.ringIdx} / ${m.rings.length}`],
    ['TIME', fmtTime(state.time)], ['FUEL LEFT', `${Math.round(p.fuel)}`],
    ['HULL', `${Math.round(p.hull)}`], ['SCORE', state.score.toLocaleString('en-US')],
  ];
  stats.forEach(([k, v], i) => {
    const sx = x + 70 + (i % 2) * 260, sy = y + 216 + Math.floor(i / 2) * 44;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(210,220,230,0.8)'; ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(k, sx, sy);
    ctx.fillStyle = '#ffe9b8'; ctx.font = 'bold 20px ui-monospace, monospace';
    ctx.fillText(v, sx + 104, sy + 2);
  });
  if (won) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd873'; ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`LANDING GRADE  ${state.grade}`, w / 2, y + ph - 76);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(232,238,246,0.9)'; ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(won && state.missionIdx < 2 ? 'Enter — next mission      R — fly it again      Esc — title' : 'Enter / R — fly again      Esc — title', w / 2, y + ph - 34);
}

export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,10,16,0.45)'; ctx.fillRect(0, 0, w, h);
  banner(ctx, w, h / 2, 'PAUSED — P to resume', '#ffe9b8');
}

function wrap(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += word + ' ';
  }
  ctx.fillText(line.trim(), x, yy);
}
function wrapCentred(ctx, text, cx, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) { ctx.fillText(line.trim(), cx, yy); line = ''; yy += lh; }
    line += word + ' ';
  }
  ctx.fillText(line.trim(), cx, yy);
}
