// Solstice Post — mission definitions and shared constants.
// You are the dawn courier of the Ringline: thread every gold ring, then put
// the mail plane down on runway 36 before fuel or hull runs out.

export const RUNWAY = { x: 0, z0: 5650, z1: 6900, width: 104, headingDeg: 360 };
export const START = { x: 0, y: 335, z: -250, heading: 0, speedKt: 112 };
export const RING_RADIUS = 96;
export const STALL_KT = 58;
export const MAX_KT = 188;

export const MISSIONS = [
  {
    id: 'dawn-valley',
    name: '1 · Dawn Valley Run',
    brief: 'First light over the patchwork valley. Six gold rings, a river to follow, runway 36 waiting beyond the town.',
    windKt: 4, gustKt: 2, fuel: 100, parSec: 80,
    skyTop: [62, 110, 178], skyMid: [238, 166, 106], skyLow: [255, 214, 150],
    fog: [246, 190, 140], sun: [255, 226, 160], night: 0,
    fields: [[92, 148, 74], [126, 168, 80], [196, 172, 92], [74, 128, 84], [158, 182, 96], [214, 190, 110]],
    rings: [[0, 335, 650], [-270, 392, 1450], [250, 305, 2250], [-190, 368, 3050], [30, 228, 3850], [0, 134, 4700]],
  },
  {
    id: 'canyon-crosswind',
    name: '2 · Canyon Crosswind',
    brief: 'Midday thermals between the mesas. The crosswind shoves you sideways — bank into it, keep the throttle honest.',
    windKt: 14, gustKt: 9, fuel: 74, parSec: 84,
    skyTop: [44, 104, 186], skyMid: [140, 196, 232], skyLow: [226, 240, 244],
    fog: [198, 220, 232], sun: [255, 250, 220], night: 0,
    fields: [[188, 128, 82], [206, 150, 94], [168, 106, 70], [222, 176, 116], [146, 120, 78], [196, 164, 104]],
    rings: [[-160, 360, 650], [300, 300, 1400], [-330, 420, 2150], [280, 330, 2900], [-140, 400, 3650], [0, 162, 4650]],
  },
  {
    id: 'night-post',
    name: '3 · The Night Post',
    brief: 'Last mail of the day under a hard moon. Lit rings, a lit runway, and just enough fuel if you fly clean.',
    windKt: 8, gustKt: 5, fuel: 60, parSec: 84,
    skyTop: [8, 14, 42], skyMid: [26, 40, 84], skyLow: [74, 74, 116],
    fog: [34, 44, 78], sun: [232, 238, 255], night: 1,
    fields: [[34, 58, 52], [42, 70, 58], [58, 66, 48], [30, 52, 62], [48, 78, 62], [66, 72, 54]],
    rings: [[180, 350, 650], [-300, 300, 1450], [320, 410, 2200], [-240, 330, 3000], [120, 385, 3800], [0, 148, 4700]],
  },
];

export const CONTROLS = [
  ['W / S or ↑ / ↓', 'pitch nose up / down'],
  ['A / D or ← / →', 'bank left / right'],
  ['Mouse', 'steer (move) · wheel = throttle'],
  ['Shift / Ctrl or R / F', 'throttle up / down'],
  ['Space', 'air brake'],
  ['C', 'chase ⇄ cockpit camera'],
  ['P pause · M mute', '1 / 2 / 3 pick mission'],
];
