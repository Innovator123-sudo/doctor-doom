/**
 * Procedural photorealistic Doctor Doom cosplay synthesizer.
 * Renders 3D normal-mapped titanium armor plates, sculpted heightfield mask,
 * curved shoulder pauldrons, heavy draped Latverian wool folds, and antique gold clasps.
 */

import { clamp } from '@/lib/utils';

export interface ForgedDoomCostume {
  cloakBack: HTMLCanvasElement;
  tunicTorso: HTMLCanvasElement;
  shoulderCollar: HTMLCanvasElement;
  shoulderPauldron: HTMLCanvasElement;
  armSegment: HTMLCanvasElement;
  forearmGauntlet: HTMLCanvasElement;
  legGreave: HTMLCanvasElement;
  leatherBelt: HTMLCanvasElement;
  goldClasp: HTMLCanvasElement;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for costume forge.');
  return [c, ctx];
}

function makeRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Heavy woven wool texture with natural matte fibers and micro-grain (no grid artifacts). */
function addHeavyWoolTexture(ctx: CanvasRenderingContext2D, w: number, h: number, seed = 42, alpha = 0.14) {
  const rng = makeRng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // Fine diagonal tweed fibers rather than rigid horizontal/vertical lines
  const strands = Math.min(4800, Math.round((w * h) / 42));
  for (let i = 0; i < strands; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 3 + rng() * 6;
    const bright = rng() > 0.52;
    ctx.strokeStyle = bright
      ? `rgba(175, 225, 190, ${alpha * (0.3 + rng() * 0.5)})`
      : `rgba(3, 12, 7, ${alpha * (0.5 + rng() * 0.7)})`;
    ctx.lineWidth = 0.8 + rng() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * 0.7, y + len * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

function addBrushedSteelGrain(ctx: CanvasRenderingContext2D, w: number, h: number, seed = 99) {
  const rng = makeRng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const lines = Math.min(1100, Math.round(h * 2.5));
  for (let i = 0; i < lines; i += 1) {
    const y = rng() * h;
    const x = rng() * w * 0.45;
    const len = w * (0.2 + rng() * 0.65);
    const bright = rng() > 0.48;
    ctx.strokeStyle = bright
      ? `rgba(245, 250, 255, ${0.025 + rng() * 0.065})`
      : `rgba(12, 18, 22, ${0.03 + rng() * 0.075})`;
    ctx.lineWidth = 0.7 + rng() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rng() - 0.5) * 1.4);
    ctx.stroke();
  }
  // Subtle battle wear nicks
  for (let i = 0; i < 24; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + rng() * 0.09})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 28, y + (rng() - 0.5) * 14);
    ctx.stroke();
  }
  ctx.restore();
}

function forgeGoldClasp(): HTMLCanvasElement {
  const s = 160;
  const [c, ctx] = makeCanvas(s, s);
  const cx = s / 2;
  const cy = s / 2;
  const r = 60;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.78)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;

  // Antique forged brass/gold rim (not bright cartoon yellow)
  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, '#f3de9b');
  rim.addColorStop(0.24, '#c99f49');
  rim.addColorStop(0.54, '#7a591c');
  rim.addColorStop(0.84, '#b88e3d');
  rim.addColorStop(1, '#402c0a');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(34, 21, 3, 0.78)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
  ctx.stroke();

  const innerDisc = ctx.createRadialGradient(cx - 10, cy - 10, 4, cx, cy, r - 13);
  innerDisc.addColorStop(0, '#4e3914');
  innerDisc.addColorStop(0.7, '#221707');
  innerDisc.addColorStop(1, '#102416');
  ctx.fillStyle = innerDisc;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 13, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillStyle = '#e7cf89';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * (r - 9.5), cy + Math.sin(a) * (r - 9.5), 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sculpted gold crest centerpiece (more grounded antique brass/emerald)
  const gem = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, 20);
  gem.addColorStop(0, '#4eb678');
  gem.addColorStop(0.55, '#155431');
  gem.addColorStop(1, '#061a0e');
  ctx.fillStyle = gem;
  ctx.beginPath();
  ctx.arc(cx, cy, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c59d48';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 250, 224, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy - 7, 5, 2.5, -0.6, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function forgeCloakBack(): HTMLCanvasElement {
  const w = 540;
  const h = 660;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(1, 6, 3, 0.85)';
  ctx.shadowBlur = 28;
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#1f4e33');
  base.addColorStop(0.45, '#123320');
  base.addColorStop(0.85, '#0a1f13');
  base.addColorStop(1, '#05110a');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(86, 12);
  ctx.quadraticCurveTo(270, 38, 454, 12);
  ctx.bezierCurveTo(494, 210, 518, 450, 524, 646);
  ctx.quadraticCurveTo(270, 610, 16, 646);
  ctx.bezierCurveTo(22, 450, 46, 210, 86, 12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  [
    { x: 64, w: 78, dark: 0.82 },
    { x: 158, w: 52, dark: 0.52 },
    { x: 270, w: 62, dark: 0.42 },
    { x: 382, w: 54, dark: 0.56 },
    { x: 472, w: 80, dark: 0.84 },
  ].forEach((fold) => {
    const g = ctx.createLinearGradient(fold.x - fold.w, 0, fold.x + fold.w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.48, `rgba(2, 9, 5, ${fold.dark})`);
    g.addColorStop(0.64, 'rgba(110, 185, 140, 0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fold.x - fold.w, 0, fold.w * 2, h);
  });
  ctx.restore();

  addHeavyWoolTexture(ctx, w, h, 17, 0.14);
  return c;
}

function forgeTunicTorso(): HTMLCanvasElement {
  const w = 440;
  const h = 560;
  const [c, ctx] = makeCanvas(w, h);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#24583a');
  grad.addColorStop(0.36, '#183f28');
  grad.addColorStop(0.76, '#0f2b1b');
  grad.addColorStop(1, '#081a10');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(48, 10);
  ctx.lineTo(220, 74);
  ctx.lineTo(392, 10);
  ctx.bezierCurveTo(404, 170, 386, 300, 420, 540);
  ctx.quadraticCurveTo(220, 558, 20, 540);
  ctx.bezierCurveTo(54, 300, 36, 170, 48, 10);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // Deep natural breastplate / heavy wool drape shadow & V-pleats
  const chestShadow = ctx.createRadialGradient(220, 165, 22, 220, 210, 225);
  chestShadow.addColorStop(0, 'rgba(105, 185, 138, 0.14)');
  chestShadow.addColorStop(0.55, 'rgba(0,0,0,0)');
  chestShadow.addColorStop(1, 'rgba(2, 10, 5, 0.72)');
  ctx.fillStyle = chestShadow;
  ctx.fillRect(0, 0, w, h);

  // Diagonal tunic wrap fold across chest
  const wrap = ctx.createLinearGradient(60, 70, 340, 320);
  wrap.addColorStop(0, 'rgba(3, 12, 7, 0.55)');
  wrap.addColorStop(0.45, 'rgba(0,0,0,0)');
  wrap.addColorStop(0.52, 'rgba(120, 200, 150, 0.08)');
  wrap.addColorStop(1, 'rgba(3, 12, 7, 0.62)');
  ctx.fillStyle = wrap;
  ctx.fillRect(0, 0, w, 360);

  // Skirt pleats below belt
  [120, 220, 320].forEach((px, idx) => {
    const pg = ctx.createLinearGradient(px - 26, 340, px + 26, 545);
    pg.addColorStop(0, 'rgba(0,0,0,0)');
    pg.addColorStop(0.5, `rgba(3, 12, 7, ${idx === 1 ? 0.52 : 0.65})`);
    pg.addColorStop(0.7, 'rgba(130, 200, 155, 0.06)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pg;
    ctx.fillRect(px - 32, 330, 64, 225);
  });
  ctx.restore();

  addHeavyWoolTexture(ctx, w, h, 33, 0.15);
  return c;
}

function forgeLeatherBelt(): HTMLCanvasElement {
  const w = 440;
  const h = 114;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;

  const leather = ctx.createLinearGradient(0, 26, 0, 88);
  leather.addColorStop(0, '#4a2d1d');
  leather.addColorStop(0.28, '#5e3b28');
  leather.addColorStop(0.72, '#341e13');
  leather.addColorStop(1, '#1b0f09');
  ctx.fillStyle = leather;
  ctx.beginPath();
  ctx.roundRect(14, 30, w - 28, 54, 8);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(195, 155, 108, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(22, 37);
  ctx.lineTo(w - 22, 37);
  ctx.moveTo(22, 77);
  ctx.lineTo(w - 22, 77);
  ctx.stroke();

  const bx = w / 2 - 46;
  const by = 14;
  const bw = 92;
  const bh = 86;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 14;
  const gold = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
  gold.addColorStop(0, '#f0d88f');
  gold.addColorStop(0.28, '#c99f49');
  gold.addColorStop(0.6, '#7a591c');
  gold.addColorStop(0.88, '#bf9540');
  gold.addColorStop(1, '#48320b');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 10);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#25150c';
  ctx.beginPath();
  ctx.roundRect(bx + 15, by + 15, bw - 30, bh - 30, 5);
  ctx.fill();

  ctx.fillStyle = '#c49b44';
  ctx.fillRect(w / 2 - 4, by + 14, 8, bh - 28);
  ctx.strokeStyle = 'rgba(42, 26, 5, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx + 2, by + 2, bw - 4, bh - 4, 9);
  ctx.stroke();

  return c;
}

/** Heavy draped cloak yoke wrapping organically over shoulders and collarbones. */
function forgeShoulderCollar(): HTMLCanvasElement {
  const w = 480;
  const h = 230;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.82)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;

  const cowl = ctx.createLinearGradient(0, 8, w, h);
  cowl.addColorStop(0, '#24583a');
  cowl.addColorStop(0.46, '#153a24');
  cowl.addColorStop(1, '#091f12');
  ctx.fillStyle = cowl;
  ctx.beginPath();
  ctx.moveTo(10, 58);
  ctx.bezierCurveTo(96, 16, 164, 14, 240, 32);
  ctx.bezierCurveTo(316, 14, 384, 16, 470, 58);
  ctx.bezierCurveTo(446, 142, 376, 186, 240, 198);
  ctx.bezierCurveTo(104, 186, 34, 142, 10, 58);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // Deep shadow under chin/neck + sculpted drape fold lines
  const neckShadow = ctx.createRadialGradient(240, 38, 28, 240, 82, 210);
  neckShadow.addColorStop(0, 'rgba(2, 7, 4, 0.92)');
  neckShadow.addColorStop(0.5, 'rgba(5, 16, 9, 0.56)');
  neckShadow.addColorStop(0.82, 'rgba(115, 190, 145, 0.1)');
  neckShadow.addColorStop(1, 'rgba(2, 9, 5, 0.68)');
  ctx.fillStyle = neckShadow;
  ctx.fillRect(0, 0, w, h);

  // Diagonal drape folds radiating outward from throat
  [-110, -45, 45, 110].forEach((dx) => {
    ctx.strokeStyle = 'rgba(2, 10, 5, 0.55)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(240 + dx * 0.4, 42);
    ctx.quadraticCurveTo(240 + dx * 0.85, 120, 240 + dx * 1.35, 192);
    ctx.stroke();
  });
  ctx.restore();

  addHeavyWoolTexture(ctx, w, h, 77, 0.14);
  return c;
}

/** Articulated curved titanium shoulder pauldron bridging cloak collar and arms. */
function forgeShoulderPauldron(): HTMLCanvasElement {
  const w = 180;
  const h = 160;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.78)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;

  // 3 stacked curved steel shoulder plates
  for (let p = 2; p >= 0; p -= 1) {
    const yOff = p * 26;
    const widthScale = 1 - p * 0.12;
    const cx = w * 0.5;
    const hw = 74 * widthScale;
    const g = ctx.createLinearGradient(cx - hw, yOff + 10, cx + hw, yOff + 74);
    g.addColorStop(0, '#323a3f');
    g.addColorStop(0.28, '#8d99a1');
    g.addColorStop(0.5, '#dde5ea');
    g.addColorStop(0.76, '#657179');
    g.addColorStop(1, '#262d31');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, yOff + 48, hw, 34, 0, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx + hw * 0.7, yOff + 68, cx, yOff + 72);
    ctx.quadraticCurveTo(cx - hw * 0.7, yOff + 68, cx - hw, yOff + 48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 26, 30, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
  ctx.restore();

  addBrushedSteelGrain(ctx, w, h, 88);
  return c;
}

function forgeArmPlate(isGauntlet: boolean): HTMLCanvasElement {
  const w = 170;
  const h = 290;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 14;

  // Dark quilted leather sleeve padding peeking around outer steel seams
  ctx.fillStyle = '#181c1a';
  ctx.beginPath();
  ctx.roundRect(22, 10, 126, 268, 22);
  ctx.fill();

  // Heavy weathered titanium armor cylinder
  const metal = ctx.createLinearGradient(28, 0, 142, 0);
  metal.addColorStop(0, '#2a3136');
  metal.addColorStop(0.22, '#6f7b83');
  metal.addColorStop(0.46, '#cfd9df');
  metal.addColorStop(0.68, '#7e8a92');
  metal.addColorStop(0.88, '#434c52');
  metal.addColorStop(1, '#1f2529');
  ctx.fillStyle = metal;

  ctx.beginPath();
  if (isGauntlet) {
    ctx.moveTo(32, 22);
    ctx.lineTo(138, 22);
    ctx.lineTo(128, 195);
    ctx.lineTo(132, 250);
    ctx.quadraticCurveTo(85, 272, 38, 250);
    ctx.lineTo(42, 195);
  } else {
    ctx.moveTo(28, 16);
    ctx.lineTo(142, 16);
    ctx.lineTo(132, 256);
    ctx.quadraticCurveTo(85, 274, 38, 256);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Overlapped armor cuffs with natural shadow bevels
  const bands = isGauntlet ? [64, 118, 170, 212] : [76, 142, 206];
  bands.forEach((by) => {
    const shadeGrad = ctx.createLinearGradient(0, by - 4, 0, by + 10);
    shadeGrad.addColorStop(0, 'rgba(14, 18, 21, 0.78)');
    shadeGrad.addColorStop(0.55, 'rgba(240, 246, 250, 0.25)');
    shadeGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(32, by - 4, 106, 14);
  });

  ctx.fillStyle = '#363f44';
  [44, 92, 146, 192].forEach((ry) => {
    ctx.beginPath();
    ctx.arc(44, ry, 2.8, 0, Math.PI * 2);
    ctx.arc(126, ry, 2.8, 0, Math.PI * 2);
    ctx.fill();
  });

  addBrushedSteelGrain(ctx, w, h, isGauntlet ? 131 : 103);
  return c;
}

function forgeLegGreave(): HTMLCanvasElement {
  const w = 170;
  const h = 300;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 12;
  const metal = ctx.createLinearGradient(25, 0, 145, 0);
  metal.addColorStop(0, '#2a3136');
  metal.addColorStop(0.24, '#6f7b83');
  metal.addColorStop(0.46, '#ced8de');
  metal.addColorStop(0.7, '#7d8991');
  metal.addColorStop(1, '#20262a');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(28, 20);
  ctx.lineTo(142, 20);
  ctx.lineTo(132, 232);
  ctx.lineTo(144, 276);
  ctx.quadraticCurveTo(85, 290, 26, 276);
  ctx.lineTo(38, 232);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  [72, 134, 196, 234].forEach((by) => {
    ctx.fillStyle = 'rgba(14, 20, 24, 0.72)';
    ctx.fillRect(30, by, 110, 5);
    ctx.fillStyle = 'rgba(244, 250, 255, 0.28)';
    ctx.fillRect(34, by + 5, 102, 2);
  });

  addBrushedSteelGrain(ctx, w, h, 211);
  return c;
}

/**
 * Computes a pixel-by-pixel 3D heightfield normal-mapped Doctor Doom mask & heavy draped hood
 * matched to the wearer's face proportions, yaw, eye spacing, and room key-light side.
 * Produces real Blinn-Phong metallic curvature, sculpted brow/nose/cheekbones, slotted steel
 * respirator mouth, and soft hood contact shadows instead of flat 2D vector stickers.
 */
export function forgeRealisticCosplayMask(options: {
  faceW: number;
  faceH: number;
  eyeDist: number;
  faceYaw: number;
  lightBiasX: number;
  roomWarmth?: number;
}): HTMLCanvasElement {
  const w = 360;
  const h = 440;
  const [c, ctx] = makeCanvas(w, h);
  const cx = w * 0.5;
  const ey = h * 0.50;
  const yaw = clamp(options.faceYaw, -0.45, 0.45);
  const lightX = clamp(options.lightBiasX, -1, 1);
  const warmth = clamp(options.roomWarmth ?? 0, -0.35, 0.35);

  const hw = 88;
  const hh = clamp(Math.round(88 * (options.faceH / Math.max(1, options.faceW))), 98, 136);
  const eyeSep = clamp((options.eyeDist / Math.max(1, options.faceW)) * (hw * 2), 48, 86) * 0.5;

  // 1. Heavy Draped Wool Hood extending down seamlessly around neck & shoulders
  ctx.save();
  const hoodGrad = ctx.createLinearGradient(cx - hw * 1.8, 12, cx + hw * 1.8, h - 10);
  hoodGrad.addColorStop(0, lightX < 0 ? '#275b3d' : '#112e1d');
  hoodGrad.addColorStop(0.45, '#173b26');
  hoodGrad.addColorStop(1, lightX < 0 ? '#07170d' : '#214d33');
  ctx.fillStyle = hoodGrad;
  ctx.beginPath();
  ctx.moveTo(cx + yaw * 14, 10);
  ctx.bezierCurveTo(cx + hw * 1.45, 52, cx + hw * 2.02, 160, cx + hw * 1.92, h - 46);
  ctx.bezierCurveTo(cx + hw * 1.85, h - 6, cx + hw * 1.0, h - 2, cx, h - 2);
  ctx.bezierCurveTo(cx - hw * 1.0, h - 2, cx - hw * 1.85, h - 6, cx - hw * 1.92, h - 46);
  ctx.bezierCurveTo(cx - hw * 2.02, 160, cx - hw * 1.45, 52, cx + yaw * 14, 10);
  ctx.closePath();
  ctx.fill();

  // Sculpted wool hood inner folds & cowl depth
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const hoodDepth = ctx.createRadialGradient(cx + yaw * 16, ey, 34, cx, ey, hw * 2.15);
  hoodDepth.addColorStop(0, 'rgba(2, 7, 4, 0.98)');
  hoodDepth.addColorStop(0.55, 'rgba(4, 14, 8, 0.72)');
  hoodDepth.addColorStop(0.84, 'rgba(95, 165, 120, 0.14)');
  hoodDepth.addColorStop(1, 'rgba(2, 8, 5, 0.78)');
  ctx.fillStyle = hoodDepth;
  ctx.fillRect(0, 0, w, h);

  // Heavy draped side folds wrapping from crown into neck/collar
  [-1, 1].forEach((s) => {
    ctx.strokeStyle = 'rgba(2, 9, 5, 0.65)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx + s * hw * 0.65, 32);
    ctx.bezierCurveTo(cx + s * hw * 1.55, 130, cx + s * hw * 1.5, 290, cx + s * hw * 1.15, h - 4);
    ctx.stroke();
  });
  ctx.restore();
  addHeavyWoolTexture(ctx, w, h, 313, 0.14);

  // Deep pitch-black inner hood recess around head
  ctx.fillStyle = '#020604';
  ctx.beginPath();
  ctx.ellipse(cx + yaw * 14, ey + 8, hw * 1.24, hh * 1.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Pixel-by-Pixel 3D Normal-Mapped Sculpted Titanium Faceplate
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) return c;

  const zBuf = new Float32Array(w * h);
  const alphaBuf = new Float32Array(w * h);
  const eyeSocketBuf = new Float32Array(w * h);
  const mouthSlotBuf = new Float32Array(w * h);
  const rng = makeRng(701);

  // Directional light matching room key light
  const lx = lightX * 0.58 - 0.14;
  const ly = -0.46;
  const lz = 0.78;
  const lLen = Math.hypot(lx, ly, lz);
  const Lx = lx / lLen;
  const Ly = ly / lLen;
  const Lz = lz / lLen;

  // Compute half-angle vector for Blinn-Phong specular sheen
  const Hx = Lx;
  const Hy = Ly;
  const Hz = Lz + 1;
  const hLen = Math.hypot(Hx, Hy, Hz);
  const nhx = Hx / hLen;
  const nhy = Hy / hLen;
  const nhz = Hz / hLen;

  for (let y = 0; y < h; y += 1) {
    const v = (y - ey) / hh; // -1 (forehead) .. +1 (chin)
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      // Perspective horizontal shift near nose/center
      const rawU = (x - cx) / hw;
      const u = rawU - yaw * 0.34 * Math.max(0, 1 - rawU * rawU);

      // Chiseled Doom faceplate silhouette boundary (tapered iron jaw + peaked forehead)
      const topLimit = -0.82 + 0.14 * Math.abs(u);
      const sideLimit = v > 0.12 ? 0.96 - 0.34 * ((v - 0.12) / 0.88) : 0.96;
      const botLimit = 0.96 - 0.24 * Math.abs(u);

      const dSide = (sideLimit - Math.abs(u)) * 18;
      const dTop = (v - topLimit) * 18;
      const dBot = (botLimit - v) * 18;
      const maskEdge = Math.min(dSide, dTop, dBot);
      if (maskEdge <= 0) continue;

      const edgeAlpha = clamp(maskEdge / 2.2, 0, 1);

      // Curved 3D cranial surface height
      let z = Math.sqrt(Math.max(0.02, 1 - 0.52 * u * u - 0.30 * v * v));

      // Raised sculpted brow ridge angling down sternly toward nose bridge
      const browCurve = -0.14 - 0.08 * Math.abs(u);
      const browDist = Math.abs(v - browCurve);
      if (browDist < 0.14 && Math.abs(u) < 0.84) {
        z += 0.11 * Math.cos((browDist / 0.14) * Math.PI * 0.5);
      }

      // Prominent sharp 3D nose bridge + beveled sides
      if (v > -0.16 && v < 0.38) {
        const noseW = 0.08 + Math.max(0, v + 0.1) * 0.17;
        const nu = Math.abs(u) / noseW;
        if (nu < 1.0) {
          z += 0.24 * (1 - nu) * Math.sin(clamp((v + 0.16) / 0.54, 0, 1) * Math.PI * 0.72);
        }
      }

      // High cheekbones + sunken lower cheek hollows
      const cheekDist = Math.hypot((Math.abs(u) - 0.52) * 1.1, (v - 0.16) * 1.4);
      if (cheekDist < 0.34) {
        z += 0.08 * Math.cos((cheekDist / 0.34) * Math.PI * 0.5);
      }
      // Subtle diagonal plate seams beside cheeks
      const seamLine = Math.abs(v - (0.34 - 0.26 * Math.abs(u)));
      if (Math.abs(u) > 0.26 && Math.abs(u) < 0.82 && seamLine < 0.022) {
        z -= 0.06 * (1 - seamLine / 0.022);
      }

      // Sculpted jaw & chin guard bevel
      if (v > 0.62 && Math.abs(u) < 0.56) {
        z += 0.06 * (1 - Math.abs(u) / 0.56);
      }

      // Deeply recessed vertical steel mouth ventilator grille
      const inMouthU = Math.abs(u) < 0.33;
      const inMouthV = v > 0.44 && v < 0.68;
      if (inMouthU && inMouthV) {
        const frameDist = Math.min(0.33 - Math.abs(u), Math.min(v - 0.44, 0.68 - v));
        if (frameDist < 0.03) {
          z += 0.05; // raised steel mouth bezel
        } else {
          // 6 cylindrical steel grill bars separated by dark shadow slots
          const barPhase = Math.abs(((u + 0.33) / 0.11) % 1 - 0.5) * 2;
          if (barPhase < 0.48) {
            z -= 0.14;
            mouthSlotBuf[idx] = 1;
          } else {
            z += 0.05 * Math.cos(((barPhase - 0.48) / 0.52) * Math.PI * 0.5);
          }
        }
      }

      // Recessed angled Doctor Doom orbital eye sockets aligned to eyeSep
      const uEye = (x - (cx + (u < rawU ? (yaw * 0.34 * hw) : (yaw * 0.34 * hw)) - (rawU - u) * 0) - cx) / hw;
      void uEye;
      const eyeCenterX = (x - cx < 0 ? -eyeSep : eyeSep) + yaw * 18;
      const dxE = x - (cx + eyeCenterX);
      const dyE = y - (ey - dxE * (x - cx < 0 ? 0.12 : -0.12));
      const eRx = hw * 0.27;
      const eRy = hh * 0.115;
      const eyeR = Math.hypot(dxE / eRx, dyE / eRy);
      if (eyeR < 1.25) {
        if (eyeR < 0.72) {
          // Tight inner eye aperture letting darkened real eyes show through shadow
          eyeSocketBuf[idx] = clamp(1 - eyeR / 0.72, 0, 1);
          z -= 0.22;
        } else {
          // Sloped dark steel orbital rim curving inward
          const slope = 1 - (eyeR - 0.72) / 0.53;
          z -= 0.18 * slope;
          eyeSocketBuf[idx] = 0.12 * slope;
        }
      }

      // Micro horizontal brushed steel texture height ripple
      z += (Math.sin(y * 0.9 + x * 0.04) * 0.004 + (rng() - 0.5) * 0.006);

      zBuf[idx] = z;
      alphaBuf[idx] = edgeAlpha;
    }
  }

  // Shade pixels using surface normals computed from zBuf
  const outImg = mCtx.createImageData(w, h);
  const px = outImg.data;
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = y * w + x;
      const a = alphaBuf[idx];
      if (a <= 0.01) continue;

      // Finite-difference 3D surface normal
      const dzdx = (zBuf[idx + 1] - zBuf[idx - 1]) * 42;
      const dzdy = (zBuf[idx + w] - zBuf[idx - w]) * 42;
      const nLen = Math.hypot(dzdx, dzdy, 1);
      const nx = -dzdx / nLen;
      const ny = -dzdy / nLen;
      const nz = 1 / nLen;

      const diff = Math.max(0.08, nx * Lx + ny * Ly + nz * Lz);
      const specBase = Math.max(0, nx * nhx + ny * nhy + nz * nhz);
      const spec = Math.pow(specBase, 26) * 0.85 + Math.pow(specBase, 6) * 0.22;

      // Hood contact ambient occlusion darkening mask edges where cloth wraps steel
      const rawU = Math.abs((x - cx) / hw);
      const vNorm = (y - ey) / hh;
      const rimAO = clamp(1 - Math.pow(rawU, 3) * 0.65 - (vNorm < -0.5 ? (-0.5 - vNorm) * 1.1 : 0), 0.28, 1);

      // Subtle cool-titanium base + slight room warmth bounce
      const metallicLum = (42 + diff * 136 + spec * 115) * rimAO;
      const rShift = warmth * 26;
      const bShift = -warmth * 22 + 8;

      let r = clamp(metallicLum + rShift, 12, 248);
      let g = clamp(metallicLum + 3, 14, 248);
      let b = clamp(metallicLum + bShift, 16, 250);

      // Darken inside mouth slots
      if (mouthSlotBuf[idx] > 0) {
        r *= 0.16;
        g *= 0.16;
        b *= 0.18;
      }

      // Eye socket shading + feathered cutout exposing darkened real eyes only at inner pupil zone
      const es = eyeSocketBuf[idx];
      let finalAlpha = a;
      if (es > 0) {
        const dark = 1 - es * 0.86;
        r *= dark;
        g *= dark;
        b *= dark;
        if (es > 0.28) {
          finalAlpha *= 1 - clamp((es - 0.28) / 0.56, 0, 0.88);
        }
      }

      const o = idx * 4;
      px[o] = r;
      px[o + 1] = g;
      px[o + 2] = b;
      px[o + 3] = Math.round(finalAlpha * 255);
    }
  }
  mCtx.putImageData(outImg, 0, 0);

  // Composite 3D titanium mask smoothly into the draped wool hood with soft cast shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.88)';
  ctx.shadowBlur = 16;
  ctx.drawImage(maskCanvas, 0, 0);
  ctx.restore();

  // Inner hood fabric lip shadow overlapping the edges of the steel mask
  ctx.save();
  const innerRim = ctx.createRadialGradient(cx + yaw * 14, ey, hw * 0.72, cx + yaw * 14, ey, hw * 1.18);
  innerRim.addColorStop(0, 'rgba(0,0,0,0)');
  innerRim.addColorStop(0.75, 'rgba(2, 6, 4, 0.45)');
  innerRim.addColorStop(1, 'rgba(2, 6, 4, 0.88)');
  ctx.fillStyle = innerRim;
  ctx.beginPath();
  ctx.ellipse(cx + yaw * 14, ey, hw * 1.16, hh * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return c;
}

export interface RealCosplayAssets {
  torsoCape: HTMLImageElement;
  armUpper: HTMLImageElement;
  armForearm: HTMLImageElement;
  hoodMask: HTMLImageElement;
  shinBoot: HTMLImageElement;
  legUpper: HTMLImageElement;
  legLower: HTMLImageElement;
  neckCowl: HTMLImageElement;
}

let cachedCostume: ForgedDoomCostume | null = null;
let cachedRealAssets: RealCosplayAssets | null = null;
let realAssetsPromise: Promise<RealCosplayAssets> | null = null;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load cosplay asset: ${src}`));
    img.src = src;
  });
}

/** Preloads (and caches) studio-photographed and 3D PBR Doctor Doom cosplay PNG layers. */
export function loadRealCosplayAssets(): Promise<RealCosplayAssets> {
  if (cachedRealAssets) return Promise.resolve(cachedRealAssets);
  if (realAssetsPromise) return realAssetsPromise;

  realAssetsPromise = Promise.all([
    loadImageElement('/doom/torso-cape.png'),
    loadImageElement('/doom/arm-upper.png'),
    loadImageElement('/doom/arm-forearm.png'),
    loadImageElement('/doom/hood-mask.png'),
    loadImageElement('/doom/shin-boot.png'),
    loadImageElement('/doom/leg-upper.png'),
    loadImageElement('/doom/leg-lower.png'),
    loadImageElement('/doom/neck-cowl.png'),
  ])
    .then(([torsoCape, armUpper, armForearm, hoodMask, shinBoot, legUpper, legLower, neckCowl]) => {
      cachedRealAssets = { torsoCape, armUpper, armForearm, hoodMask, shinBoot, legUpper, legLower, neckCowl };
      return cachedRealAssets;
    })
    .catch((err) => {
      realAssetsPromise = null;
      throw err;
    });

  return realAssetsPromise;
}

/** Synchronously returns preloaded real cosplay assets if already resolved. */
export function getLoadedRealCosplayAssets(): RealCosplayAssets | null {
  return cachedRealAssets;
}

/** Forges (and caches) all high-detail Doctor Doom costume pieces on demand. */
export function forgeDoctorDoomCostume(): ForgedDoomCostume {
  if (cachedCostume) return cachedCostume;
  cachedCostume = {
    cloakBack: forgeCloakBack(),
    tunicTorso: forgeTunicTorso(),
    shoulderCollar: forgeShoulderCollar(),
    shoulderPauldron: forgeShoulderPauldron(),
    armSegment: forgeArmPlate(false),
    forearmGauntlet: forgeArmPlate(true),
    legGreave: forgeLegGreave(),
    leatherBelt: forgeLeatherBelt(),
    goldClasp: forgeGoldClasp(),
  };
  return cachedCostume;
}
