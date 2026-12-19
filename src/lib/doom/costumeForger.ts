/**
 * Procedural photorealistic Doctor Doom cosplay synthesizer.
 * Renders 3D normal-mapped titanium armor plates, sculpted heightfield mask,
 * curved shoulder pauldrons, heavy draped Latverian wool folds, and antique gold clasps.
 */

import { clamp } from '@/lib/utils';

export interface ForgedDoomCostume {
  cloakBack: HTMLCanvasElement;
  /** Top slice of the cloak (mantle, clasps, chain) re-composited over the arms. */
  cloakMantle: HTMLCanvasElement;
  hoodBack: HTMLCanvasElement;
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
  const cx = w * 0.5;

  // Heavy floor-length cloak with a slightly scalloped hem.
  const cloak = new Path2D(
    `M84,10
     C152,36 388,36 456,10
     C486,74 500,160 506,262
     C512,370 516,502 524,646
     C486,630 450,640 410,628
     C370,618 334,646 290,640
     C250,634 218,616 178,632
     C138,646 92,636 16,646
     C24,502 28,370 34,262
     C40,160 54,74 84,10 Z`,
  );

  ctx.save();
  ctx.shadowColor = 'rgba(1, 6, 3, 0.9)';
  ctx.shadowBlur = 30;
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#1d4a38');
  base.addColorStop(0.24, '#143528');
  base.addColorStop(0.55, '#0c241b');
  base.addColorStop(0.82, '#06160f');
  base.addColorStop(1, '#030b07');
  ctx.fillStyle = base;
  ctx.fill(cloak);
  ctx.restore();

  ctx.save();
  ctx.clip(cloak);

  // Broad key light from the upper left, deep right-hand falloff.
  const key = ctx.createLinearGradient(60, 0, 500, 520);
  key.addColorStop(0, 'rgba(198, 235, 206, 0.18)');
  key.addColorStop(0.3, 'rgba(120, 180, 145, 0.06)');
  key.addColorStop(0.62, 'rgba(0, 8, 4, 0.16)');
  key.addColorStop(1, 'rgba(0, 4, 2, 0.62)');
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, w, h);

  // Broad volumetric light and shadow lobes give the wool weight.
  const litLobe = ctx.createRadialGradient(196, 300, 20, 210, 360, 330);
  litLobe.addColorStop(0, 'rgba(170, 220, 185, 0.16)');
  litLobe.addColorStop(0.5, 'rgba(90, 160, 120, 0.05)');
  litLobe.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = litLobe;
  ctx.fillRect(0, 150, w, 510);

  const sideShade = ctx.createLinearGradient(0, 0, w, 0);
  sideShade.addColorStop(0, 'rgba(0, 5, 2, 0.34)');
  sideShade.addColorStop(0.16, 'rgba(0, 5, 2, 0.04)');
  sideShade.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  sideShade.addColorStop(0.84, 'rgba(0, 5, 2, 0.14)');
  sideShade.addColorStop(1, 'rgba(0, 4, 2, 0.5)');
  ctx.fillStyle = sideShade;
  ctx.fillRect(0, 0, w, h);

  // Irregular deep folds so the cloth never reads as repeating corduroy.
  const foldDefs = [
    { topX: 126, bottomX: 46, c1: 64, c2: 28, width: 21, start: 50, end: 644, dark: 0.52, warm: true },
    { topX: 172, bottomX: 104, c1: 18, c2: 8, width: 12, start: 60, end: 640, dark: 0.34, warm: false },
    { topX: 214, bottomX: 168, c1: -8, c2: -26, width: 16, start: 44, end: 648, dark: 0.42, warm: true },
    { topX: 258, bottomX: 230, c1: 6, c2: 12, width: 10, start: 70, end: 636, dark: 0.3, warm: false },
    { topX: 300, bottomX: 300, c1: 18, c2: -18, width: 18, start: 48, end: 650, dark: 0.44, warm: true },
    { topX: 340, bottomX: 366, c1: -10, c2: 24, width: 11, start: 62, end: 642, dark: 0.3, warm: false },
    { topX: 382, bottomX: 424, c1: 8, c2: -14, width: 15, start: 52, end: 646, dark: 0.4, warm: true },
    { topX: 424, bottomX: 480, c1: 20, c2: 32, width: 20, start: 58, end: 650, dark: 0.48, warm: false },
    { topX: 462, bottomX: 520, c1: -6, c2: 18, width: 12, start: 64, end: 640, dark: 0.34, warm: true },
  ];

  foldDefs.forEach((fold) => {
    const dx = fold.bottomX - fold.topX;
    const ctrl1X = fold.topX + dx * 0.3 + fold.c1;
    const ctrl1Y = 200 + fold.start * 0.4;
    const ctrl2X = fold.topX + dx * 0.7 + fold.c2;
    const ctrl2Y = 420 + fold.start * 0.25;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(1, 8, 4, ${fold.dark * 0.42})`;
    ctx.lineWidth = fold.width + 16;
    ctx.beginPath();
    ctx.moveTo(fold.topX, fold.start);
    ctx.bezierCurveTo(ctrl1X, ctrl1Y, ctrl2X, ctrl2Y, fold.bottomX, fold.end);
    ctx.stroke();

    ctx.strokeStyle = `rgba(0, 5, 3, ${fold.dark})`;
    ctx.lineWidth = fold.width;
    ctx.beginPath();
    ctx.moveTo(fold.topX + 3, fold.start + 4);
    ctx.bezierCurveTo(ctrl1X + 3, ctrl1Y, ctrl2X + 3, ctrl2Y, fold.bottomX + 3, fold.end);
    ctx.stroke();

    ctx.strokeStyle = fold.warm ? 'rgba(158, 214, 176, 0.16)' : 'rgba(108, 168, 132, 0.1)';
    ctx.lineWidth = Math.max(2, fold.width * 0.22);
    ctx.beginPath();
    ctx.moveTo(fold.topX - fold.width * 0.55, fold.start + 10);
    ctx.bezierCurveTo(
      ctrl1X - fold.width * 0.55,
      ctrl1Y,
      ctrl2X - fold.width * 0.55,
      ctrl2Y,
      fold.bottomX - fold.width * 0.55,
      fold.end - 6,
    );
    ctx.stroke();
    ctx.restore();
  });

  // A couple of diagonal creases in the lower third break the vertical flow.
  [
    { x0: 120, y0: 520, cx: 160, cy: 596, x1: 230, y1: 642, w: 12, a: 0.32 },
    { x0: 424, y0: 512, cx: 382, cy: 590, x1: 318, y1: 640, w: 10, a: 0.28 },
  ].forEach((crease) => {
    ctx.strokeStyle = `rgba(1, 8, 4, ${crease.a})`;
    ctx.lineWidth = crease.w;
    ctx.beginPath();
    ctx.moveTo(crease.x0, crease.y0);
    ctx.quadraticCurveTo(crease.cx, crease.cy, crease.x1, crease.y1);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150, 208, 170, 0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(crease.x0 - 5, crease.y0 - 6);
    ctx.quadraticCurveTo(crease.cx - 5, crease.cy - 6, crease.x1 - 5, crease.y1 - 4);
    ctx.stroke();
  });

  // Small tension creases near the shoulder yoke.
  for (let i = 0; i < 7; i += 1) {
    const sx = cx - 160 + i * 54;
    ctx.strokeStyle = 'rgba(2, 10, 6, 0.4)';
    ctx.lineWidth = 3 + (i % 2) * 2;
    ctx.beginPath();
    ctx.moveTo(sx, 170);
    ctx.quadraticCurveTo(sx + 22, 214, sx + 8, 268);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(140, 200, 160, 0.09)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(sx - 4, 172);
    ctx.quadraticCurveTo(sx + 16, 214, sx + 2, 264);
    ctx.stroke();
  }

  // Shoulder mantle / capelet with a heavy folded edge.
  const mantle = new Path2D(
    `M68,26
     C132,68 408,68 472,26
     C490,84 494,134 492,180
     C404,212 136,212 48,180
     C46,134 50,84 68,26 Z`,
  );
  const mantleFill = ctx.createLinearGradient(0, 20, 0, 200);
  mantleFill.addColorStop(0, 'rgba(61, 112, 82, 0.92)');
  mantleFill.addColorStop(0.42, 'rgba(30, 72, 48, 0.95)');
  mantleFill.addColorStop(0.8, 'rgba(15, 42, 27, 0.97)');
  mantleFill.addColorStop(1, 'rgba(5, 18, 11, 0.99)');
  ctx.fillStyle = mantleFill;
  ctx.fill(mantle);

  for (let i = 0; i < 8; i += 1) {
    const fx = 92 + i * 51;
    ctx.strokeStyle = 'rgba(2, 9, 5, 0.46)';
    ctx.lineWidth = 5 + (i % 2) * 3;
    ctx.beginPath();
    ctx.moveTo(fx, 56);
    ctx.quadraticCurveTo(fx + 12, 126, fx - 6, 196);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(158, 214, 178, 0.1)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(fx - 5, 58);
    ctx.quadraticCurveTo(fx + 6, 126, fx - 12, 194);
    ctx.stroke();
  }

  // Mantle hem shadow + stitched edge.
  ctx.strokeStyle = 'rgba(1, 7, 4, 0.68)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(54, 186);
  ctx.bezierCurveTo(140, 214, 400, 214, 486, 186);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190, 160, 92, 0.3)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([6, 7]);
  ctx.beginPath();
  ctx.moveTo(56, 182);
  ctx.bezierCurveTo(140, 210, 400, 210, 484, 182);
  ctx.stroke();
  ctx.setLineDash([]);

  // Gathering shadow beneath the mantle.
  const gather = ctx.createLinearGradient(0, 190, 0, 300);
  gather.addColorStop(0, 'rgba(0, 5, 3, 0.55)');
  gather.addColorStop(0.55, 'rgba(0, 4, 2, 0.18)');
  gather.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gather;
  ctx.fillRect(0, 190, w, 110);

  // Antique gold cloak clasps with a slack chain across the upper back.
  [cx - 172, cx + 172].forEach((bx) => {
    const clasp = ctx.createRadialGradient(bx - 5, 132, 1, bx, 138, 20);
    clasp.addColorStop(0, '#fff0b4');
    clasp.addColorStop(0.32, '#d1a54b');
    clasp.addColorStop(0.72, '#75500f');
    clasp.addColorStop(1, '#2b1a03');
    ctx.fillStyle = clasp;
    ctx.beginPath();
    ctx.arc(bx, 138, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18241b';
    ctx.beginPath();
    ctx.arc(bx, 138, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 190, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bx, 138, 12, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.strokeStyle = 'rgba(208, 170, 86, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 158, 140);
  ctx.quadraticCurveTo(cx, 166, cx + 158, 140);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(50, 32, 4, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 158, 142);
  ctx.quadraticCurveTo(cx, 168, cx + 158, 142);
  ctx.stroke();

  // Embroidered hem band with a subtle repeating motif.
  const hemY = 604;
  const hem = ctx.createLinearGradient(0, hemY - 30, 0, 650);
  hem.addColorStop(0, 'rgba(2, 10, 6, 0)');
  hem.addColorStop(0.5, 'rgba(2, 9, 5, 0.4)');
  hem.addColorStop(1, 'rgba(0, 3, 2, 0.78)');
  ctx.fillStyle = hem;
  ctx.fillRect(0, hemY - 30, w, 80);

  ctx.save();
  ctx.strokeStyle = 'rgba(197, 163, 88, 0.34)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const dx = 40 + i * 30;
    const dy = 610 + Math.sin(i * 0.9) * 5;
    if (i === 0) ctx.moveTo(dx, dy);
    else ctx.lineTo(dx, dy);
  }
  ctx.stroke();
  for (let i = 0; i < 15; i += 1) {
    const dx = 55 + i * 30;
    const dy = 626 + Math.sin(i * 1.1) * 4;
    ctx.beginPath();
    ctx.moveTo(dx - 4, dy);
    ctx.lineTo(dx, dy + 5);
    ctx.lineTo(dx + 4, dy);
    ctx.stroke();
  }
  ctx.restore();

  // Latverian royal sigil embroidered across the upper back: gold ring, crossed
  // lightning chevrons and a dark emerald core, stitched with worn thread.
  const sigY = 300;
  const sigR = 62;
  ctx.save();
  ctx.translate(cx, sigY);
  ctx.globalAlpha = 0.88;
  const sigRing = ctx.createLinearGradient(-sigR, -sigR, sigR, sigR);
  sigRing.addColorStop(0, '#e8cf8b');
  sigRing.addColorStop(0.4, '#a8813a');
  sigRing.addColorStop(0.75, '#6b4c16');
  sigRing.addColorStop(1, '#c9a458');
  ctx.strokeStyle = sigRing;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, sigR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30, 20, 4, 0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, sigR - 5, 0, Math.PI * 2);
  ctx.stroke();
  // Crossed chevrons.
  [-1, 1].forEach((s) => {
    ctx.strokeStyle = sigRing;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s * 34, -34);
    ctx.quadraticCurveTo(s * 6, 0, s * 34, 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20, 12, 2, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(s * 34, -34);
    ctx.quadraticCurveTo(s * 6, 0, s * 34, 34);
    ctx.stroke();
  });
  // Emerald core disc.
  const core = ctx.createRadialGradient(-5, -6, 2, 0, 0, 22);
  core.addColorStop(0, '#3f9e68');
  core.addColorStop(0.6, '#14472b');
  core.addColorStop(1, '#061c10');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 186, 106, 0.7)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
  // Stitch grain over the sigil so it reads as embroidery, not a sticker.
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.strokeStyle = 'rgba(1, 8, 4, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i += 1) {
    const yy = sigY - sigR + i * 5;
    ctx.beginPath();
    ctx.moveTo(cx - sigR, yy);
    ctx.lineTo(cx + sigR, yy);
    ctx.stroke();
  }
  ctx.restore();

  // Left rim light, right cool edge and a deep floor shadow.
  ctx.strokeStyle = 'rgba(230, 245, 225, 0.2)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(70, 34);
  ctx.bezierCurveTo(30, 180, 22, 400, 34, 616);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(100, 160, 130, 0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(470, 34);
  ctx.bezierCurveTo(506, 190, 510, 410, 500, 620);
  ctx.stroke();

  ctx.restore();

  addHeavyWoolTexture(ctx, w, h, 17, 0.2);
  return c;
}

/**
 * Extracts the cloak's shoulder mantle (upper back, clasps and chain) with a
 * soft lower fade. Re-drawing it after the arms makes the capelet sit on top
 * of the shoulders instead of disappearing behind the sleeves.
 */
function forgeCloakMantle(cloak: HTMLCanvasElement): HTMLCanvasElement {
  const cropH = 268;
  const [c, ctx] = makeCanvas(cloak.width, cropH);
  ctx.drawImage(cloak, 0, 0, cloak.width, cropH, 0, 0, cloak.width, cropH);

  ctx.globalCompositeOperation = 'destination-in';
  const fade = ctx.createLinearGradient(0, 176, 0, cropH);
  fade.addColorStop(0, 'rgba(0, 0, 0, 1)');
  fade.addColorStop(0.52, 'rgba(0, 0, 0, 0.94)');
  fade.addColorStop(0.82, 'rgba(0, 0, 0, 0.42)');
  fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, cloak.width, cropH);
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

/** Rear view of the raised Latverian wool hood — no mask, just heavy folded fabric. */
function forgeHoodBack(): HTMLCanvasElement {
  const w = 460;
  const h = 560;
  const [c, ctx] = makeCanvas(w, h);
  const cx = w * 0.5;

  const hood = new Path2D(
    `M${cx},8
     C264,8 292,24 310,56
     C332,94 344,148 346,206
     C348,264 352,316 368,370
     C384,424 374,472 344,506
     C314,538 272,552 230,554
     C188,552 146,538 116,506
     C86,472 76,424 92,370
     C108,316 112,264 114,206
     C116,148 128,94 150,56
     C168,24 196,8 ${cx},8 Z`,
  );

  ctx.save();
  ctx.shadowColor = 'rgba(0, 5, 2, 0.85)';
  ctx.shadowBlur = 22;
  const grad = ctx.createLinearGradient(60, 0, 400, h);
  grad.addColorStop(0, '#24523c');
  grad.addColorStop(0.28, '#163a29');
  grad.addColorStop(0.56, '#0e2a1b');
  grad.addColorStop(0.8, '#081c11');
  grad.addColorStop(1, '#030d07');
  ctx.fillStyle = grad;
  ctx.fill(hood);
  ctx.restore();

  ctx.save();
  ctx.clip(hood);

  // Soft key light from upper left; cool shadow on the right.
  const key = ctx.createRadialGradient(150, 90, 10, 170, 190, 330);
  key.addColorStop(0, 'rgba(190, 230, 200, 0.2)');
  key.addColorStop(0.4, 'rgba(110, 175, 138, 0.05)');
  key.addColorStop(0.75, 'rgba(0, 6, 3, 0.2)');
  key.addColorStop(1, 'rgba(0, 4, 2, 0.66)');
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, w, h);

  // Central sewn ridge running from crown to cowl.
  ctx.strokeStyle = 'rgba(1, 8, 4, 0.72)';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(cx, 18);
  ctx.bezierCurveTo(cx + 6, 160, cx - 4, 340, cx + 2, 544);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(2, 10, 6, 0.5)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx + 2, 18);
  ctx.bezierCurveTo(cx + 8, 160, cx - 2, 340, cx + 4, 544);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(166, 220, 184, 0.13)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 5, 26);
  ctx.bezierCurveTo(cx + 1, 166, cx - 9, 340, cx - 3, 538);
  ctx.stroke();

  // Fan folds radiating from the crown.
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 5; i += 1) {
      const startX = cx + side * (8 + i * 7);
      const startY = 44 + i * 12;
      const controlX = cx + side * (58 + i * 28);
      const controlY = 190 + i * 18;
      const endX = cx + side * (72 + i * 36);
      const endY = 520 + (i % 2) * 8;
      const width = 7 + (i % 3) * 4;

      ctx.strokeStyle = `rgba(1, 9, 5, ${0.28 + (i % 2) * 0.1})`;
      ctx.lineWidth = width + 5;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(controlX, controlY, endX - side * 16, 400, endX, endY);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 5, 3, 0.5)';
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(startX + side * 3, startY + 4);
      ctx.bezierCurveTo(controlX + side * 3, controlY, endX - side * 13, 402, endX + side * 3, endY);
      ctx.stroke();

      ctx.strokeStyle = i % 2 === 0 ? 'rgba(150, 212, 174, 0.14)' : 'rgba(96, 160, 124, 0.1)';
      ctx.lineWidth = Math.max(1.6, width * 0.24);
      ctx.beginPath();
      ctx.moveTo(startX - side * width * 0.5, startY + 10);
      ctx.bezierCurveTo(
        controlX - side * width * 0.5,
        controlY,
        endX - side * (16 + width * 0.5),
        402,
        endX - side * width * 0.5,
        endY - 6,
      );
      ctx.stroke();
    }
  });

  // Cowl folds gathering at the base of the hood.
  [430, 466, 500].forEach((y, row) => {
    ctx.strokeStyle = `rgba(1, 8, 4, ${0.4 + row * 0.08})`;
    ctx.lineWidth = 12 - row * 2;
    ctx.beginPath();
    ctx.moveTo(72 + row * 10, y);
    ctx.bezierCurveTo(150, y + 26, 310, y + 26, 388 - row * 10, y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150, 210, 170, 0.12)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(78 + row * 10, y - 8);
    ctx.bezierCurveTo(154, y + 18, 306, y + 18, 382 - row * 10, y - 8);
    ctx.stroke();
  });

  // Deep shadow where the cowl meets the shoulders.
  const inner = ctx.createLinearGradient(0, 430, 0, 560);
  inner.addColorStop(0, 'rgba(0, 5, 3, 0)');
  inner.addColorStop(0.6, 'rgba(0, 5, 3, 0.5)');
  inner.addColorStop(1, 'rgba(0, 2, 1, 0.92)');
  ctx.fillStyle = inner;
  ctx.fillRect(0, 420, w, 140);

  // Side contour shadows and left rim light.
  const left = ctx.createLinearGradient(70, 0, 210, 0);
  left.addColorStop(0, 'rgba(0, 4, 2, 0.55)');
  left.addColorStop(0.4, 'rgba(0, 4, 2, 0.12)');
  left.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = left;
  ctx.fillRect(60, 0, 160, h);
  const right = ctx.createLinearGradient(250, 0, 400, 0);
  right.addColorStop(0, 'rgba(0, 0, 0, 0)');
  right.addColorStop(0.55, 'rgba(0, 4, 2, 0.18)');
  right.addColorStop(1, 'rgba(0, 3, 1, 0.6)');
  ctx.fillStyle = right;
  ctx.fillRect(250, 0, 160, h);

  ctx.strokeStyle = 'rgba(226, 244, 226, 0.26)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(150, 42);
  ctx.bezierCurveTo(106, 132, 96, 300, 112, 470);
  ctx.stroke();

  // Crown highlight.
  const crown = ctx.createRadialGradient(196, 46, 2, 206, 74, 120);
  crown.addColorStop(0, 'rgba(228, 246, 228, 0.26)');
  crown.addColorStop(0.5, 'rgba(160, 214, 178, 0.08)');
  crown.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = crown;
  ctx.fillRect(80, 0, 300, 190);

  // Stitched side seams.
  ctx.strokeStyle = 'rgba(196, 162, 88, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(118, 210);
  ctx.bezierCurveTo(112, 330, 98, 430, 132, 512);
  ctx.moveTo(342, 210);
  ctx.bezierCurveTo(350, 330, 364, 430, 330, 512);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();

  addHeavyWoolTexture(ctx, w, h, 515, 0.22);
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
    g.addColorStop(0, '#20262a');
    g.addColorStop(0.28, '#5a646b');
    g.addColorStop(0.5, '#aab6bd');
    g.addColorStop(0.76, '#4a545a');
    g.addColorStop(1, '#1a2023');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, yOff + 48, hw, 34, 0, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx + hw * 0.7, yOff + 68, cx, yOff + 72);
    ctx.quadraticCurveTo(cx - hw * 0.7, yOff + 68, cx - hw, yOff + 48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(16, 21, 24, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Gold beaded rim along each pauldron plate edge.
    ctx.fillStyle = 'rgba(214, 176, 98, 0.9)';
    for (let a = Math.PI * 1.02; a <= Math.PI * 1.98; a += 0.16) {
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * hw * 0.96, yOff + 48 + Math.sin(a) * 32, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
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

  // Heavy weathered gunmetal titanium armor cylinder with gold-trimmed plate edges
  const metal = ctx.createLinearGradient(28, 0, 142, 0);
  metal.addColorStop(0, '#1c2124');
  metal.addColorStop(0.22, '#4d565c');
  metal.addColorStop(0.46, '#9aa7ae');
  metal.addColorStop(0.68, '#525d64');
  metal.addColorStop(0.88, '#2b3236');
  metal.addColorStop(1, '#161a1d');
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
    shadeGrad.addColorStop(0, 'rgba(10, 13, 15, 0.8)');
    shadeGrad.addColorStop(0.55, 'rgba(226, 234, 240, 0.24)');
    shadeGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(32, by - 4, 106, 14);
    // Gold riveted trim line under each cuff seam.
    ctx.fillStyle = 'rgba(212, 172, 92, 0.85)';
    for (let rx = 40; rx <= 130; rx += 18) {
      ctx.beginPath();
      ctx.arc(rx, by + 9, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(60, 40, 8, 0.5)';
    for (let rx = 40; rx <= 130; rx += 18) {
      ctx.beginPath();
      ctx.arc(rx, by + 10, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  ctx.fillStyle = '#2e363b';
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
  metal.addColorStop(0, '#1c2124');
  metal.addColorStop(0.24, '#4d565c');
  metal.addColorStop(0.46, '#9ba8af');
  metal.addColorStop(0.7, '#515c63');
  metal.addColorStop(1, '#15191c');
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
    ctx.fillStyle = 'rgba(10, 14, 17, 0.74)';
    ctx.fillRect(30, by, 110, 5);
    ctx.fillStyle = 'rgba(230, 238, 244, 0.26)';
    ctx.fillRect(34, by + 5, 102, 2);
    // Gold riveted trim under each shin seam.
    ctx.fillStyle = 'rgba(212, 172, 92, 0.85)';
    for (let rx = 40; rx <= 128; rx += 18) {
      ctx.beginPath();
      ctx.arc(rx, by + 10, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(60, 40, 8, 0.5)';
    for (let rx = 40; rx <= 128; rx += 18) {
      ctx.beginPath();
      ctx.arc(rx, by + 11, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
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
  hoodGrad.addColorStop(0, lightX < 0 ? '#1f4d37' : '#0d2618');
  hoodGrad.addColorStop(0.45, '#123020');
  hoodGrad.addColorStop(1, lightX < 0 ? '#05120a' : '#1a4229');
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

      // Gold crown/brow crest trim: warm brass tint where the sculpted brow ridge peaks.
      const vN = (y - ey) / hh;
      const uN = (x - cx) / hw;
      const browBand = Math.abs(vN - (-0.14 - 0.08 * Math.abs(uN)));
      const goldTrim = browBand < 0.05 && Math.abs(uN) < 0.8 ? clamp(1 - browBand / 0.05, 0, 1) : 0;

      let r = clamp(metallicLum + rShift, 12, 248);
      let g = clamp(metallicLum + 3, 14, 248);
      let b = clamp(metallicLum + bShift, 16, 250);
      if (goldTrim > 0) {
        const goldLum = clamp(metallicLum * 0.92 + 26, 0, 250);
        r = clamp(r * (1 - goldTrim) + goldLum * 1.06 * goldTrim, 12, 250);
        g = clamp(g * (1 - goldTrim) + goldLum * 0.82 * goldTrim, 12, 250);
        b = clamp(b * (1 - goldTrim) + goldLum * 0.4 * goldTrim, 10, 240);
      }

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
  torsoBack: HTMLImageElement;
  torsoSide: HTMLImageElement;
  armUpper: HTMLImageElement;
  armForearm: HTMLImageElement;
  hoodMask: HTMLImageElement;
  hoodMaskSide: HTMLImageElement;
  hoodBack: HTMLImageElement;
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
    loadImageElement('/doom/torso-back.png'),
    loadImageElement('/doom/torso-side.png'),
    loadImageElement('/doom/arm-upper.png'),
    loadImageElement('/doom/arm-forearm.png'),
    loadImageElement('/doom/hood-mask.png'),
    loadImageElement('/doom/hood-mask-side.png'),
    loadImageElement('/doom/hood-back.png'),
    loadImageElement('/doom/shin-boot.png'),
    loadImageElement('/doom/leg-upper.png'),
    loadImageElement('/doom/leg-lower.png'),
    loadImageElement('/doom/neck-cowl.png'),
  ])
    .then(
      ([
        torsoCape,
        torsoBack,
        torsoSide,
        armUpper,
        armForearm,
        hoodMask,
        hoodMaskSide,
        hoodBack,
        shinBoot,
        legUpper,
        legLower,
        neckCowl,
      ]) => {
        cachedRealAssets = {
          torsoCape,
          torsoBack,
          torsoSide,
          armUpper,
          armForearm,
          hoodMask,
          hoodMaskSide,
          hoodBack,
          shinBoot,
          legUpper,
          legLower,
          neckCowl,
        };
        return cachedRealAssets;
      },
    )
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
    cloakMantle: forgeCloakBack(),
    hoodBack: forgeHoodBack(),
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
