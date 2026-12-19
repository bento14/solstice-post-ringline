// Renderer: a hand-rolled perspective projector over a painter's-algorithm
// valley. Sky, patchwork fields, river, mesas, town, runway, gold rings, and
// the courier plane herself — chase view or lit cockpit.
import { MISSIONS, RUNWAY, RING_RADIUS } from './config.js';
import { MOUNTAINS, BUILDINGS, HANGARS, TOWER, TREES, CLOUDS, riverX, hash2, terrainHeight } from './world.js';

const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const fogged = (c, depth, fog) => mix(c, fog, Math.min(0.66, Math.max(0, (depth - 900) / 6200)));

export class Projector {
  constructor(w, h, plane, camera, shake, time) {
    this.w = w; this.h = h; this.cx = w / 2; this.cy = h * 0.46;
    this.f = h * 1.02;
    const back = camera === 'chase' ? 46 : -4;
    const up = camera === 'chase' ? 15 : 3.2;
    this.camX = plane.x - Math.sin(plane.heading) * back;
    this.camY = plane.y + up;
    this.camZ = plane.z - Math.cos(plane.heading) * back;
    this.sinH = Math.sin(plane.heading); this.cosH = Math.cos(plane.heading);
    this.pitchLook = plane.pitch * (camera === 'chase' ? 0.55 : 0.9) + (camera === 'chase' ? -0.045 : 0);
    this.roll = plane.roll * 0.45;
    this.shakeX = shake ? (hash2((time * 60) | 0, 3) - 0.5) * shake * 16 : 0;
    this.shakeY = shake ? (hash2((time * 60) | 0, 9) - 0.5) * shake * 13 : 0;
  }
  // World point -> screen point + depth, or null behind the camera.
  project(x, y, z) {
    const dx = x - this.camX, dz = z - this.camZ, dy = y - this.camY;
    const fwd = dx * this.sinH + dz * this.cosH;
    if (fwd < 4) return null;
    const right = dx * this.cosH - dz * this.sinH;
    let sx = this.cx + (right / fwd) * this.f;
    let sy = this.cy - ((dy - fwd * Math.tan(this.pitchLook)) / fwd) * this.f;
    const ox = sx - this.cx, oy = sy - this.cy;
    const cr = Math.cos(-this.roll), sr = Math.sin(-this.roll);
    sx = this.cx + ox * cr - oy * sr + this.shakeX;
    sy = this.cy + ox * sr + oy * cr + this.shakeY;
    return { x: sx, y: sy, depth: fwd, scale: this.f / fwd };
  }
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

export function drawScene(ctx, w, h, state, time) {
  const m = MISSIONS[state.missionIdx];
  const p = state.plane;
  const proj = new Projector(w, h, p, state.camera, state.shake, time);
  drawSky(ctx, w, h, m, p, time);
  // Ground base below the horizon so gaps between fields never show sky.
  const horizonY = proj.cy + Math.tan(proj.pitchLook) * proj.f * 0.4;
  const gnd = ctx.createLinearGradient(0, horizonY - 40, 0, h);
  gnd.addColorStop(0, css(fogged(m.fields[1], 4200, m.fog)));
  gnd.addColorStop(1, css(mix(m.fields[0], [0, 0, 0], 0.22)));
  ctx.fillStyle = gnd; ctx.fillRect(0, Math.max(0, horizonY - 60), w, h);

  drawFields(ctx, proj, m, p, state.missionIdx);
  drawRiverAndLake(ctx, proj, m, p);
  drawRoad(ctx, proj, m);
  drawRunway(ctx, proj, m, time);
  drawObjects(ctx, proj, m, p, state.missionIdx, time);
  drawRings(ctx, proj, m, state, time);
  drawClouds(ctx, proj, m, time);
  if (state.camera === 'chase') drawAircraft(ctx, w, h, p, time, m);
  else drawCockpit(ctx, w, h, p, time, m);
  // Vignette for depth.
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(6,8,18,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  return proj;
}

function drawSky(ctx, w, h, m, p, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, css(m.skyTop)); sky.addColorStop(0.55, css(m.skyMid)); sky.addColorStop(1, css(m.skyLow));
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  if (m.night) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 150; i++) {
      const sx = ((hash2(i, 51) * w - p.heading * 160) % w + w) % w;
      const sy = hash2(i, 53) * h * 0.5;
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.globalAlpha = 0.35 + tw * 0.6;
      ctx.fillRect(sx, sy, hash2(i, 57) > 0.9 ? 2.4 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }
  // Sun (or moon) hangs ahead-left; it slides with heading like a real one.
  const sunX = w * 0.72 - Math.sin(p.heading) * w * 0.35;
  const sunY = h * (m.night ? 0.16 : 0.24) + p.pitch * h * 0.35;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, m.night ? 90 : 230);
  glow.addColorStop(0, css(m.sun, 0.95)); glow.addColorStop(0.18, css(m.sun, 0.5)); glow.addColorStop(1, css(m.sun, 0));
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sunX, sunY, m.night ? 90 : 230, 0, 7); ctx.fill();
  ctx.fillStyle = css(m.sun); ctx.beginPath(); ctx.arc(sunX, sunY, m.night ? 26 : 34, 0, 7); ctx.fill();
  if (m.night) { ctx.fillStyle = css(m.skyTop, 0.55); ctx.beginPath(); ctx.arc(sunX + 13, sunY - 7, 22, 0, 7); ctx.fill(); }
}

function drawFields(ctx, proj, m, p, missionIdx) {
  const cell = 300, range = 6200;
  const x0 = Math.floor((p.x - range) / cell), x1 = Math.floor((p.x + range) / cell);
  const z0 = Math.floor((p.z - 500) / cell), z1 = Math.floor((p.z + range) / cell);
  const quads = [];
  for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
    const wx = gx * cell, wz = gz * cell;
    const depth = Math.hypot(wx + cell / 2 - p.x, wz + cell / 2 - p.z);
    if (depth > range) continue;
    quads.push({ gx, gz, wx, wz, depth });
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    const lift = (x, z) => terrainHeight(x, z, missionIdx) * 0.92;
    const pts = [
      proj.project(q.wx, lift(q.wx, q.wz), q.wz), proj.project(q.wx + cell, lift(q.wx + cell, q.wz), q.wz),
      proj.project(q.wx + cell, lift(q.wx + cell, q.wz + cell), q.wz + cell), proj.project(q.wx, lift(q.wx, q.wz + cell), q.wz + cell),
    ];
    if (pts.some((pt) => !pt)) continue;
    const tone = m.fields[Math.floor(hash2(q.gx, q.gz) * m.fields.length)];
    const shade = 0.88 + hash2(q.gz, q.gx) * 0.24;
    poly(ctx, pts, css(fogged(mix(tone, [0, 0, 0], 1 - shade), q.depth, m.fog)));
    // Hedgerow lines give the patchwork its stitched look.
    if (q.depth > 2800) continue;
    ctx.strokeStyle = css(fogged(mix(tone, [20, 40, 20], 0.45), q.depth, m.fog), 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y); ctx.lineTo(pts[2].x, pts[2].y); ctx.stroke();
  }
}

function ribbon(ctx, proj, points, width, colour, fog) {
  for (let i = points.length - 1; i > 0; i--) {
    const a = points[i - 1], b = points[i];
    const pts = [
      proj.project(a.x - width, a.y, a.z), proj.project(a.x + width, a.y, a.z),
      proj.project(b.x + width, b.y, b.z), proj.project(b.x - width, b.y, b.z),
    ];
    if (pts.some((pt) => !pt)) continue;
    poly(ctx, pts, css(fogged(colour, pts[0].depth, fog), 0.92));
  }
}

function drawRiverAndLake(ctx, proj, m, p) {
  const pts = [];
  for (let z = Math.floor((p.z - 400) / 260) * 260; z < p.z + 4800; z += 260) pts.push({ x: riverX(z), y: 1.5, z });
  ribbon(ctx, proj, pts, 62, m.night ? [38, 74, 118] : [64, 140, 196], m.fog);
  ribbon(ctx, proj, pts, 26, m.night ? [70, 116, 168] : [128, 196, 232], m.fog);
  // Lake east of the route, catching the sky.
  const lake = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    lake.push(proj.project(1750 + Math.cos(a) * 620, 1.5, 2600 + Math.sin(a) * 880));
  }
  if (lake.every(Boolean)) poly(ctx, lake, css(fogged(m.night ? [40, 78, 124] : [82, 158, 210], 2600, m.fog), 0.95));
}

function drawRoad(ctx, proj, m) {
  const pts = [];
  for (let z = 300; z <= 5450; z += 300) pts.push({ x: 430 + 90 * Math.sin(z / 900), y: 1.2, z });
  ribbon(ctx, proj, pts, 17, m.night ? [52, 52, 60] : [96, 92, 88], m.fog);
}

function drawRunway(ctx, proj, m, time) {
  const { x, z0, z1, width } = RUNWAY;
  const apron = [proj.project(x - 210, 1, z0 - 160), proj.project(x + 210, 1, z0 - 160), proj.project(x + 210, 1, z1 + 120), proj.project(x - 210, 1, z1 + 120)];
  poly(ctx, apron, css(fogged(m.night ? [44, 46, 54] : [110, 108, 102], 900, m.fog)));
  const strip = [proj.project(x - width / 2, 2, z0), proj.project(x + width / 2, 2, z0), proj.project(x + width / 2, 2, z1), proj.project(x - width / 2, 2, z1)];
  poly(ctx, strip, css(fogged(m.night ? [30, 32, 40] : [58, 60, 66], 900, m.fog)));
  if (strip.some((pt) => !pt)) return;
  // Threshold piano keys + centreline dashes + the big 36.
  ctx.fillStyle = 'rgba(245,245,240,0.92)';
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const a = proj.project(x + i * 13 - 4, 2.6, z0 + 26), b = proj.project(x + i * 13 + 4, 2.6, z0 + 26);
    const c = proj.project(x + i * 13 + 4, 2.6, z0 + 118), d = proj.project(x + i * 13 - 4, 2.6, z0 + 118);
    poly(ctx, [a, b, c, d], 'rgba(245,245,240,0.92)');
  }
  for (let z = z0 + 210; z < z1 - 90; z += 150) {
    poly(ctx, [proj.project(x - 3.4, 2.6, z), proj.project(x + 3.4, 2.6, z), proj.project(x + 3.4, 2.6, z + 74), proj.project(x - 3.4, 2.6, z + 74)], 'rgba(245,245,240,0.9)');
  }
  const num = proj.project(x, 2.8, z0 + 300);
  if (num && num.depth < 2600) {
    ctx.save(); ctx.translate(num.x, num.y); ctx.scale(num.scale * 1.5, num.scale * 0.62);
    ctx.fillStyle = 'rgba(250,250,246,0.95)'; ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('36', 0, 0); ctx.restore();
  }
  // Edge lights: amber jewels down both sides, brighter at night, plus PAPI.
  for (let z = z0; z <= z1; z += 125) {
    for (const side of [-1, 1]) {
      const pt = proj.project(x + side * (width / 2 + 9), 3.4, z);
      if (!pt) continue;
      const r = Math.max(1.4, pt.scale * 2.6);
      ctx.fillStyle = m.night ? 'rgba(255,196,84,0.98)' : 'rgba(255,214,120,0.85)';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, 7); ctx.fill();
    }
  }
  for (let i = 0; i < 4; i++) {
    const pt = proj.project(x - width / 2 - 26 - i * 15, 4, z0 + 330);
    if (!pt) continue;
    ctx.fillStyle = i < 2 ? '#ff5a4e' : '#ffffff';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(1.8, pt.scale * 3), 0, 7); ctx.fill();
  }
  // Windsock by the threshold, streaming with the crosswind.
  const poleBase = proj.project(x + 96, 0, z0 + 60), poleTop = proj.project(x + 96, 30, z0 + 60);
  if (poleBase && poleTop) {
    ctx.strokeStyle = 'rgba(230,230,230,0.9)'; ctx.lineWidth = Math.max(1, poleTop.scale * 1.4);
    ctx.beginPath(); ctx.moveTo(poleBase.x, poleBase.y); ctx.lineTo(poleTop.x, poleTop.y); ctx.stroke();
    const flap = Math.sin(time * 6) * 3;
    ctx.fillStyle = '#ff7a2e';
    ctx.beginPath(); ctx.moveTo(poleTop.x, poleTop.y);
    ctx.lineTo(poleTop.x + poleTop.scale * 26, poleTop.y + poleTop.scale * (4 + flap));
    ctx.lineTo(poleTop.x, poleTop.y + poleTop.scale * 8); ctx.closePath(); ctx.fill();
  }
}

function drawBox(ctx, proj, b, m, roofTone) {
  const hw = b.w / 2, hd = b.d / 2;
  const c = [
    proj.project(b.x - hw, 0, b.z - hd), proj.project(b.x + hw, 0, b.z - hd),
    proj.project(b.x + hw, 0, b.z + hd), proj.project(b.x - hw, 0, b.z + hd),
    proj.project(b.x - hw, b.h, b.z - hd), proj.project(b.x + hw, b.h, b.z - hd),
    proj.project(b.x + hw, b.h, b.z + hd), proj.project(b.x - hw, b.h, b.z + hd),
  ];
  if (c.some((pt) => !pt)) return;
  const depth = c[0].depth;
  const wall = fogged(mix([196, 178, 158], [120, 104, 96], b.tone ?? 0.4), depth, m.fog);
  poly(ctx, [c[0], c[1], c[5], c[4]], css(mix(wall, [0, 0, 0], 0.14)));
  poly(ctx, [c[1], c[2], c[6], c[5]], css(mix(wall, [0, 0, 0], 0.3)));
  poly(ctx, [c[4], c[5], c[6], c[7]], css(fogged(roofTone, depth, m.fog)));
  // Lit windows: the town is awake, especially on the night post.
  if (depth < 2400) {
    ctx.fillStyle = m.night ? 'rgba(255,205,110,0.95)' : 'rgba(255,236,180,0.55)';
    const rows = Math.max(1, Math.floor(b.h / 26)), cols = Math.max(1, Math.floor(b.w / 24));
    for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
      if (hash2((b.x | 0) + r * 7, (b.z | 0) + col * 13) < 0.45) continue;
      const wx = b.x - hw + (col + 0.5) * (b.w / cols), wy = 12 + r * 26;
      const pt = proj.project(wx, wy, b.z - hd - 0.6);
      if (pt) ctx.fillRect(pt.x - pt.scale * 2.6, pt.y - pt.scale * 3.4, pt.scale * 5.2, pt.scale * 6.8);
    }
  }
}

function drawObjects(ctx, proj, m, p, missionIdx, time) {
  const items = [];
  for (const mt of MOUNTAINS) items.push({ depth: Math.hypot(mt.x - p.x, mt.z - p.z), draw: () => drawMountain(ctx, proj, mt, m) });
  if (missionIdx === 1) {
    for (let z = 500; z < 4900; z += 520) for (const side of [-1, 1]) {
      const mesa = { x: side * (980 + hash2(z, side) * 260), z: z + hash2(side, z) * 200, r: 430, h: 300 + hash2(z, 3) * 130 };
      items.push({ depth: Math.hypot(mesa.x - p.x, mesa.z - p.z), draw: () => drawMountain(ctx, proj, mesa, m, true) });
    }
  }
  for (const b of BUILDINGS) items.push({ depth: Math.hypot(b.x - p.x, b.z - p.z), draw: () => drawBox(ctx, proj, b, m, [148, 82, 64]) });
  for (const hg of HANGARS) items.push({ depth: Math.hypot(hg.x - p.x, hg.z - p.z), draw: () => drawBox(ctx, proj, { ...hg, tone: 0.2 }, m, [86, 104, 122]) });
  items.push({ depth: Math.hypot(TOWER.x - p.x, TOWER.z - p.z), draw: () => drawTower(ctx, proj, m, time) });
  for (const t of TREES) {
    const depth = Math.hypot(t.x - p.x, t.z - p.z);
    if (depth < 3400) items.push({ depth, draw: () => drawTree(ctx, proj, t, m) });
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const it of items) if (it.depth < 6800) it.draw();
}

function drawMountain(ctx, proj, mt, m, mesa = false) {
  const base = [];
  const seg = 9;
  for (let i = 0; i <= seg; i++) {
    const a = Math.PI * (0.02 + 0.96 * (i / seg)); // the face we can see
    base.push(proj.project(mt.x + Math.cos(a) * mt.r, 0, mt.z - Math.sin(a) * mt.r * 0.55));
  }
  const peak = proj.project(mt.x, mt.h, mt.z);
  if (!peak || base.some((pt) => !pt)) return;
  for (let i = 0; i < seg; i++) {
    const t = i / seg;
    const rock = mesa ? mix([196, 118, 74], [150, 82, 56], t) : mix([104, 116, 138], [72, 84, 106], t);
    poly(ctx, [base[i], base[i + 1], peak], css(fogged(rock, peak.depth, m.fog)));
  }
  if (!mesa && mt.h > 560) { // snow cap
    const capL = proj.project(mt.x - mt.r * 0.16, mt.h * 0.8, mt.z - mt.r * 0.06);
    const capR = proj.project(mt.x + mt.r * 0.16, mt.h * 0.8, mt.z - mt.r * 0.06);
    poly(ctx, [capL, capR, peak], css(fogged([244, 248, 252], peak.depth, m.fog), 0.96));
  }
  if (mesa) { // flat top catching the light
    const top = [proj.project(mt.x - mt.r * 0.42, mt.h, mt.z - 60), proj.project(mt.x + mt.r * 0.42, mt.h, mt.z - 60),
      proj.project(mt.x + mt.r * 0.3, mt.h, mt.z + 190), proj.project(mt.x - mt.r * 0.3, mt.h, mt.z + 190)];
    poly(ctx, top, css(fogged([222, 156, 102], peak.depth, m.fog)));
  }
}

function drawTower(ctx, proj, m, time) {
  drawBox(ctx, proj, { ...TOWER, tone: 0.1 }, m, [60, 70, 84]);
  const cab = proj.project(TOWER.x, TOWER.h + 14, TOWER.z);
  if (!cab) return;
  const s = cab.scale;
  ctx.fillStyle = m.night ? 'rgba(255,214,130,0.98)' : 'rgba(170,220,240,0.95)';
  ctx.fillRect(cab.x - s * 26, cab.y - s * 14, s * 52, s * 26);
  ctx.fillStyle = '#39424e'; ctx.fillRect(cab.x - s * 30, cab.y - s * 20, s * 60, s * 7);
  if (Math.sin(time * 2.6) > 0.55) { // rotating beacon
    ctx.fillStyle = 'rgba(120,255,170,0.95)';
    ctx.beginPath(); ctx.arc(cab.x, cab.y - s * 26, Math.max(2, s * 5), 0, 7); ctx.fill();
  }
}

function drawTree(ctx, proj, t, m) {
  const base = proj.project(t.x, 0, t.z);
  const top = proj.project(t.x, 34 * t.s, t.z);
  if (!base || !top) return;
  const wdt = Math.max(1.2, base.scale * 13 * t.s);
  ctx.fillStyle = css(fogged(m.night ? [22, 44, 34] : [38, 92, 52], base.depth, m.fog));
  ctx.beginPath(); ctx.moveTo(base.x - wdt, base.y); ctx.lineTo(top.x, top.y); ctx.lineTo(base.x + wdt, base.y); ctx.closePath(); ctx.fill();
}

function drawRings(ctx, proj, m, state, time) {
  const rings = m.rings.map(([x, y, z], i) => ({ x, y, z, i, depth: Math.hypot(x - state.plane.x, z - state.plane.z) }));
  rings.sort((a, b) => b.depth - a.depth);
  for (const r of rings) {
    const done = r.i < state.ringIdx, next = r.i === state.ringIdx;
    const centre = proj.project(r.x, r.y, r.z);
    if (!centre) continue;
    // Light pillar so the next gate is findable across the valley.
    if (next) {
      const foot = proj.project(r.x, 0, r.z);
      if (foot) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
        grad.addColorStop(0, 'rgba(255,205,80,0.34)'); grad.addColorStop(1, 'rgba(255,205,80,0)');
        ctx.fillStyle = grad;
        const pw = Math.max(3, centre.scale * 16);
        ctx.fillRect(centre.x - pw / 2, centre.y, pw, foot.y - centre.y);
      }
    }
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      pts.push(proj.project(r.x + Math.cos(a) * RING_RADIUS, r.y + Math.sin(a) * RING_RADIUS, r.z));
    }
    if (pts.some((pt) => !pt)) continue;
    const pulse = next ? 1 + Math.sin(time * 4.2) * 0.16 : 1;
    ctx.beginPath();
    pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
    ctx.closePath();
    if (next) { ctx.fillStyle = 'rgba(255,196,64,0.13)'; ctx.fill(); }
    ctx.strokeStyle = done ? 'rgba(110,230,150,0.5)' : next ? 'rgba(255,205,80,0.98)' : 'rgba(255,205,80,0.42)';
    ctx.lineWidth = Math.max(2, centre.scale * 7.5 * pulse);
    ctx.shadowColor = next ? 'rgba(255,180,40,0.9)' : 'transparent';
    ctx.shadowBlur = next ? 18 : 0;
    ctx.stroke(); ctx.shadowBlur = 0;
    // Chevrons on the next ring point the way through.
    if (next && centre.depth < 2400) {
      ctx.fillStyle = 'rgba(255,226,140,0.95)';
      const s = centre.scale;
      for (const dy of [-RING_RADIUS - 34, RING_RADIUS + 34]) {
        const pt = proj.project(r.x, r.y + dy, r.z);
        if (!pt) continue;
        const dir = dy < 0 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(pt.x - s * 22, pt.y); ctx.lineTo(pt.x + s * 22, pt.y); ctx.lineTo(pt.x, pt.y + dir * s * 26);
        ctx.closePath(); ctx.fill();
      }
    }
  }
}

function drawClouds(ctx, proj, m, time) {
  for (const c of CLOUDS) {
    const x = c.x + ((time * 9) % 700);
    const pt = proj.project(x, c.y, c.z);
    if (!pt || pt.depth > 6500) continue;
    const s = pt.scale * c.s;
    ctx.fillStyle = m.night ? 'rgba(120,130,170,0.20)' : 'rgba(255,252,246,0.66)';
    for (const [ox, oy, r] of [[0, 0, 0.5], [-0.42, 0.08, 0.36], [0.44, 0.06, 0.4], [0.1, -0.16, 0.34]]) {
      ctx.beginPath(); ctx.ellipse(pt.x + ox * s, pt.y + oy * s * 0.4, r * s, r * s * 0.38, 0, 0, 7); ctx.fill();
    }
  }
}

// The courier plane from behind: cream fuselage, scarlet stripe, mail pod,
// blurred prop, nav lights blinking, ailerons answering the bank.
export function drawAircraft(ctx, w, h, p, time, m) {
  const cx = w / 2, cy = h * 0.70 + Math.sin(time * 2.1) * 3 - p.pitch * h * 0.1;
  const s = Math.min(w, h) / 540; // wingspan ~ 330 units
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-p.roll * 0.55); ctx.scale(s, s);
  // Exhaust puffs trailing from the cowl.
  for (let i = 0; i < 5; i++) {
    const t = ((time * 1.6 + i / 5) % 1);
    ctx.fillStyle = `rgba(240,240,238,${0.16 * (1 - t)})`;
    ctx.beginPath(); ctx.arc(16 + t * 26, 26 + t * 46, 5 + t * 17, 0, 7); ctx.fill();
  }
  const wing = (side) => {
    const ail = side * p.roll * 13;
    const grad = ctx.createLinearGradient(0, 0, side * 175, 0);
    grad.addColorStop(0, '#f3e7cf'); grad.addColorStop(0.75, '#e8d5ae'); grad.addColorStop(1, '#c8452c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 16, -6); ctx.lineTo(side * 172, 16 + ail); ctx.lineTo(side * 178, 30 + ail);
    ctx.lineTo(side * 30, 30); ctx.lineTo(side * 14, 16); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,40,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
    // Roundel + registration stripe on each wing.
    ctx.fillStyle = '#c8452c'; ctx.beginPath(); ctx.arc(side * 128, 17 + ail * 0.72, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#f7ecd4'; ctx.beginPath(); ctx.arc(side * 128, 17 + ail * 0.72, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#274b73'; ctx.beginPath(); ctx.arc(side * 128, 17 + ail * 0.72, 3.6, 0, 7); ctx.fill();
  };
  wing(-1); wing(1);
  // Tailplane + fin with the Solstice sun mark.
  ctx.fillStyle = '#e8d5ae';
  ctx.beginPath(); ctx.moveTo(-58, 66); ctx.lineTo(58, 66); ctx.lineTo(48, 80); ctx.lineTo(-48, 80); ctx.closePath(); ctx.fill();
  const fin = ctx.createLinearGradient(0, -64, 0, 78);
  fin.addColorStop(0, '#c8452c'); fin.addColorStop(1, '#93301f');
  ctx.fillStyle = fin;
  ctx.beginPath(); ctx.moveTo(-7, 78); ctx.lineTo(-5, -38); ctx.quadraticCurveTo(0, -62, 9, -52);
  ctx.lineTo(16, 30); ctx.lineTo(10, 78); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(2, -22, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd873'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + time * 0.4;
    ctx.beginPath(); ctx.moveTo(2 + Math.cos(a) * 12, -22 + Math.sin(a) * 12);
    ctx.lineTo(2 + Math.cos(a) * 17, -22 + Math.sin(a) * 17); ctx.stroke();
  }
  // Fuselage: tapered body, scarlet cheatline, mail pod slung beneath.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#d9c49c'); body.addColorStop(0.42, '#f7ecd4'); body.addColorStop(1, '#cbb086');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -96); ctx.quadraticCurveTo(30, -70, 33, -18); ctx.quadraticCurveTo(32, 44, 15, 82);
  ctx.lineTo(-15, 82); ctx.quadraticCurveTo(-32, 44, -33, -18); ctx.quadraticCurveTo(-30, -70, 0, -96);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,40,0.4)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#c8452c';
  ctx.beginPath(); ctx.moveTo(-32, 6); ctx.quadraticCurveTo(0, 16, 32, 6); ctx.lineTo(30, 22); ctx.quadraticCurveTo(0, 32, -30, 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#274b73';
  ctx.beginPath(); ctx.ellipse(0, 52, 15, 21, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd873'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('✉', 0, 57);
  // Canopy glass with sky in it.
  const glass = ctx.createLinearGradient(0, -88, 0, -30);
  glass.addColorStop(0, m.night ? '#2c4468' : '#bfe2f2'); glass.addColorStop(1, m.night ? '#16263e' : '#5d94b8');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -58, 21, 30, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,50,60,0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-8, -70, 6, 14, -0.4, 0, 7); ctx.fill();
  // Prop disc ahead of the nose, blurred to a shimmering ellipse.
  ctx.save(); ctx.translate(0, -98);
  ctx.fillStyle = 'rgba(40,36,32,0.20)';
  ctx.beginPath(); ctx.ellipse(0, 0, 50, 11, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,36,32,0.4)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 50, 11, 0, 0, 7); ctx.stroke();
  const bladeA = time * 46;
  ctx.strokeStyle = 'rgba(30,26,22,0.75)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeA) * -47, Math.sin(bladeA) * -9);
  ctx.lineTo(Math.cos(bladeA) * 47, Math.sin(bladeA) * 9); ctx.stroke();
  ctx.fillStyle = '#8c2f1e'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
  ctx.restore();
  // Nav lights: port red, starboard green, tail strobe.
  const blink = Math.sin(time * 5.2) > 0.72;
  ctx.fillStyle = '#ff4a3d'; ctx.beginPath(); ctx.arc(-176, 24 - p.roll * 13, 4.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#3dff7a'; ctx.beginPath(); ctx.arc(176, 24 + p.roll * 13, 4.6, 0, 7); ctx.fill();
  if (blink) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(0, 84, 5, 0, 7); ctx.fill(); }
  ctx.restore();
}

// Cockpit: glareshield, lit round gauges, a yoke that moves with your hands,
// and the nose + prop framing the runway ahead.
export function drawCockpit(ctx, w, h, p, time, m) {
  const cx = w / 2;
  // Nose and prop disc low in the windscreen.
  ctx.fillStyle = '#e8d5ae';
  ctx.beginPath(); ctx.moveTo(cx - w * 0.13, h * 0.78); ctx.quadraticCurveTo(cx, h * 0.60, cx + w * 0.13, h * 0.78);
  ctx.lineTo(cx + w * 0.16, h); ctx.lineTo(cx - w * 0.16, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8452c'; ctx.fillRect(cx - w * 0.145, h * 0.755, w * 0.29, h * 0.018);
  ctx.save(); ctx.translate(cx, h * 0.635);
  ctx.fillStyle = 'rgba(40,36,32,0.16)';
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.17, h * 0.045, 0, 0, 7); ctx.fill();
  const bladeA = time * 46;
  ctx.strokeStyle = 'rgba(30,26,22,0.7)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(Math.cos(bladeA) * -w * 0.16, Math.sin(bladeA) * -h * 0.04);
  ctx.lineTo(Math.cos(bladeA) * w * 0.16, Math.sin(bladeA) * h * 0.04); ctx.stroke();
  ctx.restore();
  // Windscreen pillars.
  ctx.fillStyle = '#23272e';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + side * w * 0.5, 0); ctx.lineTo(cx + side * w * 0.335, 0);
    ctx.lineTo(cx + side * w * 0.44, h * 0.72); ctx.lineTo(cx + side * w * 0.5, h * 0.72);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillRect(0, 0, w, h * 0.045);
  // Instrument panel: dark leather, brass-rimmed lit gauges.
  const panelY = h * 0.715;
  const panel = ctx.createLinearGradient(0, panelY, 0, h);
  panel.addColorStop(0, '#2c2f36'); panel.addColorStop(0.12, '#1d2026'); panel.addColorStop(1, '#12141a');
  ctx.fillStyle = panel;
  ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(cx, panelY - 34, w, panelY + 26); ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  const gy = h * 0.865, gr = Math.min(w, h) * 0.082;
  drawGauge(ctx, cx - gr * 3.35, gy, gr, 'AIRSPEED', `${Math.round(p.speedKt)}`, 'KT', (p.speedKt - 40) / 160, '#ffd873');
  drawHorizon(ctx, cx - gr * 1.12, gy, gr, p);
  drawGauge(ctx, cx + gr * 1.12, gy, gr, 'ALTITUDE', `${Math.round(p.y * 3.281)}`, 'FT', (p.y * 3.281) / 4200, '#9fe8ff');
  drawGauge(ctx, cx + gr * 3.35, gy, gr, 'HEADING', `${String(Math.round(((p.heading * 180 / Math.PI) % 360 + 360) % 360) || 360).padStart(3, '0')}°`, 'MAG', (((p.heading * 180 / Math.PI) % 360 + 360) % 360) / 360, '#ffb37a');
  // Warning lamps row.
  const lamps = [['STALL', p.stalled, '#ff5a4e'], ['FUEL', p.fuel < 18, '#ffb03a'], ['HULL', p.hull < 45, '#ff5a4e'], ['GEAR', true, '#52e88a']];
  lamps.forEach(([label, on, colour], i) => {
    const lx = cx + (i - 1.5) * 86, ly = h * 0.748;
    ctx.fillStyle = on ? colour : 'rgba(90,96,104,0.5)';
    ctx.shadowColor = on ? colour : 'transparent'; ctx.shadowBlur = on ? 13 : 0;
    ctx.beginPath(); ctx.arc(lx - 26, ly, 6, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = on ? '#f2f4f6' : 'rgba(200,205,212,0.55)';
    ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(label, lx - 15, ly + 4);
  });
  // Yoke, turning with the bank and pushing with pitch.
  ctx.save(); ctx.translate(cx, h * 1.02); ctx.rotate(p.roll * 0.75);
  ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h * 0.052 - p.pitch * 34); ctx.stroke();
  ctx.strokeStyle = '#565d68'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(0, -h * 0.052 - p.pitch * 34, w * 0.04, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.fillStyle = '#c8452c'; ctx.beginPath(); ctx.arc(0, -h * 0.052 - p.pitch * 34, 9, 0, 7); ctx.fill();
  ctx.restore();
}

export function drawGauge(ctx, x, y, r, label, value, unit, frac, colour) {
  const rim = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  rim.addColorStop(0, '#e8c98a'); rim.addColorStop(0.8, '#a87f42'); rim.addColorStop(1, '#6e5326');
  ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#101318'; ctx.beginPath(); ctx.arc(x, y, r * 0.88, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,210,0.75)'; ctx.lineWidth = 1.6;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72);
    ctx.lineTo(x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84); ctx.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.strokeStyle = colour; ctx.lineWidth = Math.max(2.4, r * 0.06); ctx.lineCap = 'round';
  ctx.shadowColor = colour; ctx.shadowBlur = 7;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f4f6f8'; ctx.beginPath(); ctx.arc(x, y, r * 0.09, 0, 7); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(220,226,232,0.85)'; ctx.font = `bold ${Math.max(9, r * 0.2)}px system-ui, sans-serif`;
  ctx.fillText(label, x, y - r * 0.34);
  ctx.fillStyle = colour; ctx.font = `bold ${Math.max(13, r * 0.42)}px ui-monospace, monospace`;
  ctx.fillText(value, x, y + r * 0.52);
  ctx.fillStyle = 'rgba(220,226,232,0.7)'; ctx.font = `bold ${Math.max(8, r * 0.17)}px system-ui, sans-serif`;
  ctx.fillText(unit, x, y + r * 0.74);
}

export function drawHorizon(ctx, x, y, r, p) {
  const rim = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  rim.addColorStop(0, '#e8c98a'); rim.addColorStop(1, '#6e5326');
  ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.88, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-p.roll); ctx.translate(0, p.pitch * r * 1.5);
  ctx.fillStyle = '#4d94c4'; ctx.fillRect(-r, -r * 1.6, r * 2, r * 1.6);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r, 0, r * 2, r * 1.6);
  ctx.fillStyle = '#f4f6f8'; ctx.fillRect(-r, -1.4, r * 2, 2.8);
  ctx.restore();
  ctx.strokeStyle = '#ffd873'; ctx.lineWidth = Math.max(2.4, r * 0.06); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y); ctx.lineTo(x, y + r * 0.12);
  ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
  ctx.fillStyle = 'rgba(220,226,232,0.9)'; ctx.font = `bold ${Math.max(9, r * 0.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText('ATTITUDE', x, y - r * 0.58);
}
