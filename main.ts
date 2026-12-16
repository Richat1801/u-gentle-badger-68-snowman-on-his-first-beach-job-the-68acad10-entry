// Snowman on His First Beach Job: The Melting Ice Cream Seller
// Procedural 1024x1024 picture, Node standard library only.
// A brave snowman vendor in full sun: vendor cap, apron, cone held high,
// dripping into a puddle beside his ice-cream cart. Deterministic output.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const W = 1024, H = 1024;
type RGB = [number, number, number];
const px = new Float32Array(W * H * 3);

const hex = (s: string): RGB => [
  parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16),
];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
];
const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;
const hash = (x: number, y: number) => {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0; n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
};

// ---------- background: sky, sea, sand ----------
const skyTop = hex("#2fa8e0"), skyBot = hex("#bdeef7");
const seaTop = hex("#0e9bb5"), seaBot = hex("#37c8c0");
const sandTop = hex("#ffe3a3"), sandBot = hex("#f7c873");
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const shore = 598 + 14 * Math.sin(x / 150) + 8 * Math.sin(x / 57 + 2);
    let c: RGB;
    if (y < 408) c = mix(skyTop, skyBot, Math.pow(y / 408, 0.8));
    else if (y < shore) {
      c = mix(seaTop, seaBot, (y - 408) / 200);
      // sparkle flecks on the water
      const s = hash((x / 7) | 0, (y / 5) | 0);
      if (s > 0.93) c = mix(c, [255, 255, 255], 0.55);
      const foam = Math.abs(y - (shore - 26 - 10 * Math.sin(x / 90 + 1)));
      if (foam < 5) c = mix(c, [255, 255, 255], 0.75 * (1 - foam / 5));
    } else {
      c = mix(sandTop, sandBot, (y - shore) / 430);
      const wet = clamp01(1 - (y - shore) / 46);
      c = mix(c, hex("#eebd7f"), wet * 0.6);
      if (hash(x, y) > 0.985) c = mix(c, hex("#d99e52"), 0.5); // sand grain
      const foam = Math.abs(y - shore);
      if (foam < 7) c = mix(c, [255, 255, 255], 0.9 * (1 - foam / 7));
    }
    const i = (y * W + x) * 3;
    px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
  }
}

// ---------- SDF painter ----------
type SDF = (x: number, y: number) => number;
type ColFn = RGB | ((x: number, y: number) => RGB);
interface Shape { sdf: SDF; box: [number, number, number, number]; col: ColFn; alpha: number; stroke: number; }
const shapes: Shape[] = [];
function add(sdf: SDF, box: [number, number, number, number], col: ColFn, alpha = 1, stroke = 0) {
  shapes.push({ sdf, box, col, alpha, stroke });
}
const circle = (cx: number, cy: number, r: number): SDF =>
  (x, y) => Math.hypot(x - cx, y - cy) - r;
const ellipse = (cx: number, cy: number, rx: number, ry: number): SDF => (x, y) => {
  const dx = (x - cx) / rx, dy = (y - cy) / ry;
  return (Math.hypot(dx, dy) - 1) * Math.min(rx, ry);
};
const capsule = (ax: number, ay: number, bx: number, by: number, r: number): SDF => (x, y) => {
  const pax = x - ax, pay = y - ay, bax = bx - ax, bay = by - ay;
  const t = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * t, pay - bay * t) - r;
};
const rrect = (cx: number, cy: number, hw: number, hh: number, r: number): SDF => (x, y) => {
  const qx = Math.abs(x - cx) - (hw - r), qy = Math.abs(y - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
function poly(pts: [number, number][]): SDF {
  return (x, y) => {
    let d = 1e9, sign = 1;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      const ex = xj - xi, ey = yj - yi, wx = x - xi, wy = y - yi;
      const t = clamp01((wx * ex + wy * ey) / (ex * ex + ey * ey));
      d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t));
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) sign = -sign;
    }
    return sign * d;
  };
}
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, w: number): SDF => {
  const segs: SDF[] = [];
  const n = 24;
  for (let i = 0; i < n; i++) {
    const t0 = a0 + (a1 - a0) * (i / n), t1 = a0 + (a1 - a0) * ((i + 1) / n);
    segs.push(capsule(cx + r * Math.cos(t0), cy + r * Math.sin(t0),
      cx + r * Math.cos(t1), cy + r * Math.sin(t1), w));
  }
  return (x, y) => Math.min(...segs.map((s) => s(x, y)));
};
const box = (cx: number, cy: number, r: number): [number, number, number, number] =>
  [cx - r - 6, cy - r - 6, cx + r + 6, cy + r + 6];

// ---------- sun, rays, clouds, sailboat ----------
const sunC: [number, number] = [868, 138];
for (let k = 0; k < 12; k++) {
  const a = (k / 12) * Math.PI * 2 + 0.26;
  const r0 = 104, r1 = k % 2 ? 142 : 168;
  add(capsule(sunC[0] + r0 * Math.cos(a), sunC[1] + r0 * Math.sin(a),
    sunC[0] + r1 * Math.cos(a), sunC[1] + r1 * Math.sin(a), 13),
    box(sunC[0], sunC[1], 190), hex("#ffd23e"), 0.9);
}
add(circle(...sunC, 118), box(...sunC, 124), hex("#ffe066"), 0.35);
add(circle(...sunC, 88), box(...sunC, 94), (x, y) =>
  mix(hex("#fff3b0"), hex("#ffb703"), clamp01(Math.hypot(x - sunC[0], y - sunC[1]) / 88)));
add(circle(...sunC, 88), box(...sunC, 94), hex("#f59e0b"), 1, 4);
// sun's smug grin — it knows exactly what it's doing
add(circle(838, 122, 8), box(838, 122, 14), hex("#b45309"));
add(circle(900, 122, 8), box(900, 122, 14), hex("#b45309"));
add(arc(868, 138, 40, 0.35, Math.PI - 0.35, 6), box(868, 150, 60), hex("#b45309"));

function cloud(cx: number, cy: number, s: number) {
  const blobs: [number, number, number][] = [[0, 0, 46], [-52, 10, 34], [54, 12, 36], [-16, -22, 36], [28, -16, 32]];
  for (const [dx, dy, r] of blobs)
    add(circle(cx + dx * s, cy + dy * s, r * s), box(cx + dx * s, cy + dy * s, r * s + 4), hex("#ffffff"), 0.95);
  add(rrect(cx, cy + 20 * s, 84 * s, 20 * s, 18 * s), box(cx, cy + 20 * s, 90 * s), hex("#ffffff"), 0.95);
}
cloud(168, 118, 1.05);
cloud(520, 76, 0.72);
cloud(700, 210, 0.55);

// little sailboat on the sea, left
add(poly([[96, 512], [196, 512], [172, 540], [118, 540]]), [88, 504, 204, 548], hex("#e4572e"));
add(capsule(146, 512, 146, 428, 4), [138, 420, 154, 520], hex("#7c4a21"));
add(poly([[152, 434], [152, 504], [198, 504]]), [146, 428, 204, 510], hex("#ffffff"));
add(poly([[140, 446], [140, 504], [104, 504]]), [98, 440, 146, 510], hex("#ffd23e"));
add(ellipse(146, 548, 62, 8), box(146, 548, 70), hex("#ffffff"), 0.55);

// ---------- ice-cream cart (right) with striped umbrella ----------
const cartX = 800;
// ground shadow
add(ellipse(505, 952, 430, 58), box(505, 952, 440), hex("#c98a3d"), 0.35);
// umbrella pole + canopy (shade for the cart only — he stands outside it!)
add(capsule(cartX + 40, 660, cartX + 64, 300, 7), [cartX + 26, 292, cartX + 78, 668], hex("#8a5a2b"));
const canopy = (x: number, y: number) => {
  const e = ellipse(cartX + 40, 318, 252, 118)(x, y);
  const scallop = 316 + 16 * Math.abs(Math.sin((x - (cartX - 212)) / 252 * Math.PI * 3));
  return Math.max(e, y - scallop);
};
add(canopy, [cartX - 220, 192, cartX + 300, 340], (x) => {
  const band = Math.floor((x - (cartX - 212)) / 63);
  return band % 2 === 0 ? hex("#ff5d73") : hex("#fff6ec");
});
add(canopy, [cartX - 220, 192, cartX + 300, 340], hex("#d63a52"), 1, 4);
add(circle(cartX + 40, 196, 13), box(cartX + 40, 196, 19), hex("#ff5d73"));
// cart body
add(rrect(cartX, 748, 168, 112, 26), [cartX - 176, 628, cartX + 176, 868],
  (x) => Math.floor((x - (cartX - 168)) / 48) % 2 === 0 ? hex("#ff8fa3") : hex("#fff6ec"));
add(rrect(cartX, 748, 168, 112, 26), [cartX - 176, 628, cartX + 176, 868], hex("#c2435c"), 1, 5);
// counter + glass case with scoops
add(rrect(cartX, 648, 182, 20, 12), [cartX - 190, 620, cartX + 190, 676], hex("#8a5a2b"));
add(rrect(cartX, 600, 150, 34, 16), [cartX - 158, 558, cartX + 158, 642], hex("#cdeffd"), 0.75);
add(rrect(cartX, 600, 150, 34, 16), [cartX - 158, 558, cartX + 158, 642], hex("#5aa7c7"), 1, 4);
const scoopCols = ["#ff5d73", "#ffd23e", "#7bd88f", "#8ecae6", "#c39bd3"];
scoopCols.forEach((c, i) => {
  const sx = cartX - 112 + i * 56;
  add(circle(sx, 606, 25), box(sx, 606, 31), hex(c));
  add(circle(sx - 8, 596, 8), box(sx - 8, 596, 14), hex("#ffffff"), 0.65);
});
// big cone emblem painted on the cart front (no text needed)
add(circle(cartX, 752, 66), box(cartX, 752, 72), hex("#ffffff"));
add(circle(cartX, 752, 66), box(cartX, 752, 72), hex("#c2435c"), 1, 5);
add(poly([[cartX - 30, 748], [cartX + 30, 748], [cartX, 812]]), [cartX - 36, 742, cartX + 36, 818], hex("#e0a458"));
add(circle(cartX, 730, 34), box(cartX, 730, 40), hex("#ff5d73"));
add(circle(cartX - 12, 718, 10), box(cartX - 12, 718, 16), hex("#ffffff"), 0.7);
add(circle(cartX, 692, 9), box(cartX, 692, 15), hex("#d90429")); // cherry
// wheels + handle
for (const wx of [cartX - 112, cartX + 112]) {
  add(circle(wx, 878, 40), box(wx, 878, 46), hex("#5b3a1e"));
  add(circle(wx, 878, 16), box(wx, 878, 22), hex("#ffd23e"));
}


// ---------- THE SNOWMAN ----------
const SX = 408; // centre x; he stands in the sun, left of his cart
const snow = (x: number, y: number) =>
  mix(hex("#ffffff"), hex("#cfe8f7"), clamp01((x - (SX - 130)) / 330) * 0.85 + clamp01((y - 300) / 700) * 0.15);
const outline = hex("#7fb3d5");
// melting puddle first (under everything of him)
add(ellipse(SX, 946, 292, 54), box(SX, 946, 300), hex("#a8dcf0"));
add(ellipse(SX, 946, 292, 54), box(SX, 946, 300), hex("#6fb6d9"), 1, 4);
add(ellipse(SX - 60, 938, 170, 30), box(SX - 60, 938, 180), hex("#d6f2fc"), 0.8);
add(ellipse(SX + 158, 952, 64, 15), box(SX + 158, 952, 72), hex("#ffffff"), 0.75, 4);
add(ellipse(SX - 196, 960, 44, 11), box(SX - 196, 960, 52), hex("#ffffff"), 0.75, 4);
// carrot nose shadow-side arm first (behind body): left stick arm raised, waving
const twig = hex("#7c4a21");
add(capsule(SX - 128, 588, SX - 248, 452, 13), [SX - 262, 438, SX - 114, 602], twig);
add(capsule(SX - 248, 452, SX - 288, 398, 8), [SX - 296, 390, SX - 240, 460], twig);
add(capsule(SX - 248, 452, SX - 224, 392, 8), [SX - 256, 384, SX - 216, 460], twig);
add(capsule(SX - 248, 452, SX - 296, 440, 8), [SX - 304, 432, SX - 240, 460], twig);
// body: three snowballs, bottom one slumping wider as it melts
const balls: [number, number, number, number][] = [
  [SX, 812, 222, 148], [SX, 606, 164, 146], [SX, 402, 130, 126],
];
for (const [cx, cy, rx, ry] of balls) {
  add(ellipse(cx, cy, rx, ry), box(cx, cy, rx + 8), snow);
  add(ellipse(cx, cy, rx, ry), box(cx, cy, rx + 8), outline, 1, 5);
}
// slump folds where the balls meet
add(arc(SX, 700, 150, 0.5, Math.PI - 0.5, 5), box(SX, 700, 160), hex("#b9d9ec"), 0.9);
add(arc(SX, 506, 112, 0.5, Math.PI - 0.5, 5), box(SX, 506, 122), hex("#b9d9ec"), 0.9);
// apron (his uniform!) over the belly
add(poly([[SX - 96, 548], [SX + 96, 548], [SX + 126, 792], [SX - 126, 792]]),
  [SX - 134, 540, SX + 134, 800], hex("#fffaf0"));
add(poly([[SX - 96, 548], [SX + 96, 548], [SX + 126, 792], [SX - 126, 792]]),
  [SX - 134, 540, SX + 134, 800], hex("#ff5d73"), 1, 6);
add(capsule(SX - 96, 548, SX - 74, 500, 9), [SX - 104, 492, SX - 66, 556], hex("#ff5d73"));
add(capsule(SX + 96, 548, SX + 74, 500, 9), [SX + 66, 492, SX + 104, 556], hex("#ff5d73"));
// apron pocket with a spare cone peeking out
add(rrect(SX, 726, 58, 40, 12), [SX - 66, 678, SX + 66, 774], hex("#ffe3ec"));
add(rrect(SX, 726, 58, 40, 12), [SX - 66, 678, SX + 66, 774], hex("#ff5d73"), 1, 4);
add(poly([[SX - 20, 700], [SX + 20, 700], [SX, 748]]), [SX - 26, 694, SX + 26, 754], hex("#e0a458"));
add(circle(SX, 688, 24), box(SX, 688, 30), hex("#7bd88f"));
// apron hem stripe + waist buttons
add(capsule(SX - 118, 762, SX + 118, 762, 10), [SX - 128, 744, SX + 128, 780], hex("#ff5d73"));
add(circle(SX - 96, 566, 9), box(SX - 96, 566, 15), hex("#ffd23e"));
add(circle(SX + 96, 566, 9), box(SX + 96, 566, 15), hex("#ffd23e"));
// right stick arm extended toward the customer, holding a cone high
add(capsule(SX + 130, 580, SX + 238, 500, 13), [SX + 116, 486, SX + 252, 594], twig);
add(capsule(SX + 238, 500, SX + 268, 462, 8), [SX + 230, 454, SX + 276, 508], twig);
add(capsule(SX + 238, 500, SX + 282, 492, 8), [SX + 230, 484, SX + 290, 508], twig);
// the cone he is proudly offering (also melting!)
const coneX = SX + 262, coneY = 430;
add(poly([[coneX - 40, coneY], [coneX + 40, coneY], [coneX, coneY + 108]]),
  [coneX - 48, coneY - 8, coneX + 48, coneY + 116], hex("#e0a458"));
add(poly([[coneX - 40, coneY], [coneX + 40, coneY], [coneX, coneY + 108]]),
  [coneX - 48, coneY - 8, coneX + 48, coneY + 116], hex("#b57a35"), 1, 4);
for (let i = 0; i < 3; i++)
  add(capsule(coneX - 30 + i * 8, coneY + 14 + i * 22, coneX + 30 - i * 8, coneY + 14 + i * 22, 3),
    [coneX - 38, coneY + 6, coneX + 38, coneY + 66], hex("#b57a35"), 0.8);
add(circle(coneX, coneY - 26, 52), box(coneX, coneY - 26, 58), hex("#ff8fab"));
add(circle(coneX, coneY - 26, 52), box(coneX, coneY - 26, 58), hex("#d6537a"), 1, 4);
add(circle(coneX - 34, coneY + 12, 17), box(coneX - 34, coneY + 12, 23), hex("#ff8fab")); // drip blob
add(capsule(coneX - 34, coneY + 20, coneX - 34, coneY + 58, 8),
  [coneX - 48, coneY + 12, coneX - 20, coneY + 66], hex("#ff8fab"));
add(circle(coneX - 18, coneY - 48, 15), box(coneX - 18, coneY - 48, 21), hex("#ffffff"), 0.75);
add(circle(coneX + 6, coneY - 86, 12), box(coneX + 6, coneY - 86, 18), hex("#d90429"));
add(capsule(coneX + 6, coneY - 96, coneX + 22, coneY - 116, 4),
  [coneX - 2, coneY - 124, coneX + 30, coneY - 88], hex("#386641"));

// ---------- face: brave grin, droopy carrot, sweat ----------
const ink = hex("#263238");
// vendor cap, tilted, striped — first day on the job!
const capCx = SX - 18, capCy = 292;
const capShape = (x: number, y: number) => {
  const dx = x - capCx, dy = y - capCy;
  const ca = Math.cos(-0.16), sa = Math.sin(-0.16);
  const lx = dx * ca - dy * sa, ly = dx * sa + dy * ca;
  return Math.max(ellipse(0, 0, 118, 74)(lx, ly), ly - 6);
};
add(capShape, [capCx - 130, capCy - 86, capCx + 130, capCy + 16], (x) =>
  Math.floor((x - (capCx - 118)) / 34) % 2 === 0 ? hex("#ff5d73") : hex("#fff6ec"));
add(capShape, [capCx - 130, capCy - 86, capCx + 130, capCy + 16], hex("#c2435c"), 1, 5);
add(ellipse(capCx + 58, capCy + 8, 66, 16), box(capCx + 58, capCy + 8, 74), hex("#ff5d73"));
add(ellipse(capCx + 58, capCy + 8, 66, 16), box(capCx + 58, capCy + 8, 74), hex("#c2435c"), 1, 4);
add(circle(capCx, capCy - 72, 14), box(capCx, capCy - 72, 20), hex("#ffd23e"));
// eyes: big, cheerful, slightly squinting against the sun
for (const ex of [SX - 48, SX + 48]) {
  add(ellipse(ex, 392, 17, 22), box(ex, 392, 28), ink);
  add(circle(ex + 6, 382, 6), box(ex + 6, 382, 12), hex("#ffffff"));
}
// raised brave brows
add(arc(SX - 48, 366, 30, Math.PI + 0.45, Math.PI * 2 - 0.45, 7), box(SX - 48, 352, 42), ink);
add(arc(SX + 48, 366, 30, Math.PI + 0.45, Math.PI * 2 - 0.45, 7), box(SX + 48, 352, 42), ink);
// droopy melting carrot nose, pointing right and sagging
add(poly([[SX + 6, 404], [SX + 128, 452], [SX + 2, 446]]),
  [SX - 6, 396, SX + 136, 460], hex("#f4842c"));
add(poly([[SX + 6, 404], [SX + 128, 452], [SX + 2, 446]]),
  [SX - 6, 396, SX + 136, 460], hex("#c25e14"), 1, 4);
add(capsule(SX + 34, 416, SX + 40, 436, 3), [SX + 26, 408, SX + 48, 444], hex("#c25e14"), 0.85);
add(capsule(SX + 66, 430, SX + 70, 444, 3), [SX + 58, 422, SX + 78, 452], hex("#c25e14"), 0.85);
add(circle(SX + 128, 458, 7), box(SX + 128, 458, 13), hex("#a8dcf0")); // drip off the carrot tip
// huge brave grin (pretending everything is fine!)
add(arc(SX - 6, 448, 62, 0.25, Math.PI - 0.55, 8), box(SX - 6, 448, 74), ink);
add(circle(SX - 66, 466, 8), box(SX - 66, 466, 14), ink); // grin dimple
// rosy cheeks
add(ellipse(SX - 84, 452, 26, 16), box(SX - 84, 452, 34), hex("#ffb3c1"), 0.85);
add(ellipse(SX + 84, 470, 24, 15), box(SX + 84, 470, 32), hex("#ffb3c1"), 0.85);

// ---------- melting drips everywhere ----------
const dripCol = hex("#bfe6f7");
function drip(x: number, yTop: number, len: number, w: number) {
  // tapered teardrop: narrow where it leaves the snow, round bulb at the tip
  add(poly([[x - w * 0.45, yTop], [x + w * 0.45, yTop],
    [x + w, yTop + len], [x - w, yTop + len]]),
    [x - w - 6, yTop - 6, x + w + 6, yTop + len + 6], dripCol);
  add(circle(x, yTop + len + w * 0.45, w * 1.15),
    box(x, yTop + len + w * 0.45, w * 1.15 + 6), dripCol);
  add(circle(x - w * 0.38, yTop + len + w * 0.2, w * 0.34),
    box(x - w * 0.38, yTop + len + w * 0.2, w * 0.34 + 5), hex("#ffffff"), 0.85);
}
drip(SX - 118, 356, 74, 11);   // off the head, left
drip(SX + 122, 380, 56, 10);   // off the head, right
drip(SX - 158, 560, 96, 12);   // off the belly
drip(SX + 152, 600, 70, 11);
drip(SX - 206, 756, 88, 13);   // off the base into the puddle
drip(SX + 198, 786, 64, 12);
drip(SX - 60, 884, 40, 10);
// sweat drops flying off his head
function sweat(x: number, y: number, s: number, flip: number) {
  add(poly([[x, y - 30 * s], [x - 15 * s * flip, y + 8 * s], [x + 15 * s * flip, y + 8 * s]]),
    box(x, y, 36 * s), hex("#7cc7ea"));
  add(circle(x, y + 10 * s, 16 * s), box(x, y + 10 * s, 22 * s), hex("#7cc7ea"));
  add(circle(x - 5 * s, y + 4 * s, 5 * s), box(x - 5 * s, y + 4 * s, 10 * s), hex("#ffffff"), 0.85);
}
sweat(SX - 176, 322, 1.15, 1);
sweat(SX - 206, 410, 0.9, 1);
sweat(SX + 188, 306, 1.0, -1);
sweat(SX + 160, 228, 0.75, -1);
// heat waves rising off him
for (let i = 0; i < 3; i++) {
  const hx = SX - 70 + i * 70;
  const pts: SDF[] = [];
  for (let sIdx = 0; sIdx < 16; sIdx++) {
    const t0 = sIdx / 16, t1 = (sIdx + 1) / 16;
    pts.push(capsule(
      hx + 13 * Math.sin(t0 * Math.PI * 2.2 + i), 238 - t0 * 96,
      hx + 13 * Math.sin(t1 * Math.PI * 2.2 + i), 238 - t1 * 96, 5));
  }
  add((x, y) => Math.min(...pts.map((p) => p(x, y))),
    [hx - 26, 134, hx + 26, 246], hex("#ff8c42"), 0.75);
}

// ---------- beach props: ball, starfish, bucket ----------
const ballX = 128, ballY = 902;
add(ellipse(ballX, ballY + 62, 86, 16), box(ballX, ballY + 62, 94), hex("#c98a3d"), 0.35);
add(circle(ballX, ballY, 72), box(ballX, ballY, 78), (x, y) => {
  const a = Math.atan2(y - ballY, x - ballX);
  const seg = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 6) % 6;
  return [hex("#ff5d73"), hex("#ffffff"), hex("#ffd23e"), hex("#ffffff"), hex("#2fa8e0"), hex("#ffffff")][seg];
});
add(circle(ballX, ballY, 72), box(ballX, ballY, 78), hex("#8a5a2b"), 0.55, 4);
add(circle(ballX, ballY, 15), box(ballX, ballY, 21), hex("#ffffff"));
// starfish
const star: [number, number][] = [];
for (let i = 0; i < 10; i++) {
  const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
  const r = i % 2 === 0 ? 44 : 19;
  star.push([920 + r * Math.cos(a), 956 + r * Math.sin(a) * 0.82]);
}
add(poly(star), [868, 904, 972, 1000], hex("#ff9f45"));
add(poly(star), [868, 904, 972, 1000], hex("#d97a26"), 1, 4);
add(circle(920, 954, 6), box(920, 954, 12), hex("#d97a26"));
// bucket + spade, bottom right of the puddle
add(poly([[688, 920], [762, 920], [748, 992], [702, 992]]), [680, 912, 770, 1000], hex("#2fa8e0"));
add(poly([[688, 920], [762, 920], [748, 992], [702, 992]]), [680, 912, 770, 1000], hex("#1d76a8"), 1, 4);
add(rrect(725, 918, 42, 10, 8), [676, 902, 774, 934], hex("#ffd23e"));

// ---------- rasterise shapes ----------
for (const s of shapes) {
  const x0 = Math.max(0, Math.floor(s.box[0])), x1 = Math.min(W - 1, Math.ceil(s.box[2]));
  const y0 = Math.max(0, Math.floor(s.box[1])), y1 = Math.min(H - 1, Math.ceil(s.box[3]));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = s.sdf(x + 0.5, y + 0.5);
      const cov = s.stroke > 0
        ? clamp01(s.stroke / 2 + 0.5 - Math.abs(d))
        : clamp01(0.5 - d);
      if (cov <= 0) continue;
      const a = cov * s.alpha;
      const c = typeof s.col === "function" ? (s.col as (x: number, y: number) => RGB)(x, y) : s.col as RGB;
      const i = (y * W + x) * 3;
      px[i] += (c[0] - px[i]) * a;
      px[i + 1] += (c[1] - px[i + 1]) * a;
      px[i + 2] += (c[2] - px[i + 2]) * a;
    }
  }
}

// ---------- PNG encoder (zlib + CRC32) ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, o = y * (1 + W * 3) + 1 + x * 3;
    raw[o] = Math.round(Math.min(255, Math.max(0, px[i])));
    raw[o + 1] = Math.round(Math.min(255, Math.max(0, px[i + 1])));
    raw[o + 2] = Math.round(Math.min(255, Math.max(0, px[i + 2])));
  }
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${png.length} bytes`);
