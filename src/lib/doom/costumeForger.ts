/**
 * Procedural forged Doctor Doom costume synthesizer.
 * Generates high-detail rasterized textures (woven Latverian emerald wool,
 * anisotropic brushed titanium steel, distressed leather, antique gold clasps)
 * during the "Creating Costume" step so real-time overlays render crisply at 60fps.
 */

export interface ForgedDoomCostume {
  cloakBack: HTMLCanvasElement;
  tunicTorso: HTMLCanvasElement;
  shoulderCollar: HTMLCanvasElement;
  armSegment: HTMLCanvasElement;
  forearmGauntlet: HTMLCanvasElement;
  legGreave: HTMLCanvasElement;
  hoodAndMask: HTMLCanvasElement;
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

/** Deterministic PRNG so metallic brush grain & wool texture look natural without flicker. */
function makeRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addClothWeave(ctx: CanvasRenderingContext2D, w: number, h: number, seed = 42, intensity = 0.08) {
  const rng = makeRng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  // Subtle twill weave threads
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = y % 6 === 0 ? `rgba(255,255,255,${intensity * 0.45})` : `rgba(0,0,0,${intensity * 0.85})`;
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? `rgba(180,255,210,${intensity * 0.25})` : `rgba(4,14,8,${intensity * 0.5})`;
    ctx.fillRect(x, 0, 1, h);
  }
  // Micro fiber speckles
  const specks = Math.min(2600, Math.round((w * h) / 60));
  for (let i = 0; i < specks; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? `rgba(140,210,165,${intensity * 0.45})` : `rgba(2,10,5,${intensity * 0.7})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.restore();
}

function addBrushedSteelGrain(ctx: CanvasRenderingContext2D, w: number, h: number, seed = 99) {
  const rng = makeRng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const lines = Math.min(900, Math.round(h * 2.2));
  for (let i = 0; i < lines; i += 1) {
    const y = rng() * h;
    const x = rng() * w * 0.5;
    const len = w * (0.2 + rng() * 0.7);
    const bright = rng() > 0.46;
    ctx.strokeStyle = bright
      ? `rgba(245, 252, 255, ${0.03 + rng() * 0.09})`
      : `rgba(15, 22, 26, ${0.04 + rng() * 0.1})`;
    ctx.lineWidth = 0.7 + rng() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rng() - 0.5) * 2);
    ctx.stroke();
  }
  // Subtle forged scratches
  for (let i = 0; i < 28; i += 1) {
    const x = rng() * w;
    const y = rng() * h;
    const dx = (rng() - 0.5) * 44;
    const dy = (rng() - 0.5) * 18;
    ctx.strokeStyle = `rgba(255,255,255,${0.06 + rng() * 0.1})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
  }
  ctx.restore();
}

function forgeGoldClasp(): HTMLCanvasElement {
  const s = 160;
  const [c, ctx] = makeCanvas(s, s);
  const cx = s / 2;
  const cy = s / 2;
  const r = 64;

  // Ambient drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.68)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;

  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, '#fff5cf');
  rim.addColorStop(0.24, '#e7c16c');
  rim.addColorStop(0.55, '#9d7427');
  rim.addColorStop(0.82, '#e4be67');
  rim.addColorStop(1, '#5d4211');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Concentric bevel grooves
  ctx.strokeStyle = 'rgba(54, 34, 6, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
  ctx.stroke();

  const innerDisc = ctx.createRadialGradient(cx - 12, cy - 12, 4, cx, cy, r - 14);
  innerDisc.addColorStop(0, '#5a4319');
  innerDisc.addColorStop(0.7, '#2a1d0b');
  innerDisc.addColorStop(1, '#142d1c');
  ctx.fillStyle = innerDisc;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 14, 0, Math.PI * 2);
  ctx.fill();

  // Embossed radial notches (12 compass rivets)
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const rx = cx + Math.cos(a) * (r - 10);
    const ry = cy + Math.sin(a) * (r - 10);
    ctx.fillStyle = '#fff0bc';
    ctx.beginPath();
    ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central Latverian crest & subtle emerald cabochon
  const gem = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, 22);
  gem.addColorStop(0, '#8bffbd');
  gem.addColorStop(0.45, '#1d824b');
  gem.addColorStop(1, '#092615');
  ctx.fillStyle = gem;
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8c77b';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Specular glint
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.ellipse(cx - 8, cy - 9, 6, 3.2, -0.6, 0, Math.PI * 2);
  ctx.fill();

  return c;
}

function forgeCloakBack(): HTMLCanvasElement {
  const w = 520;
  const h = 640;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(2, 10, 5, 0.72)';
  ctx.shadowBlur = 22;

  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#275c3c');
  base.addColorStop(0.42, '#173c26');
  base.addColorStop(0.85, '#0e2819');
  base.addColorStop(1, '#07170d');
  ctx.fillStyle = base;
  ctx.beginPath();
  ctx.moveTo(96, 16);
  ctx.quadraticCurveTo(260, 42, 424, 16);
  ctx.bezierCurveTo(466, 210, 496, 440, 504, 620);
  ctx.quadraticCurveTo(260, 588, 16, 620);
  ctx.bezierCurveTo(24, 440, 54, 210, 96, 16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Deep hanging vertical wool folds
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const folds = [
    { x: 64, w: 72, dark: 0.75 },
    { x: 148, w: 46, dark: 0.42 },
    { x: 256, w: 58, dark: 0.34 },
    { x: 368, w: 48, dark: 0.46 },
    { x: 452, w: 76, dark: 0.78 },
  ];
  folds.forEach((fold) => {
    const g = ctx.createLinearGradient(fold.x - fold.w, 0, fold.x + fold.w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.48, `rgba(3, 12, 7, ${fold.dark})`);
    g.addColorStop(0.62, 'rgba(130, 210, 165, 0.1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(fold.x - fold.w, 0, fold.w * 2, h);
  });
  ctx.restore();

  addClothWeave(ctx, w, h, 17, 0.11);
  return c;
}

function forgeTunicTorso(): HTMLCanvasElement {
  const w = 420;
  const h = 540;
  const [c, ctx] = makeCanvas(w, h);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#2e6e48');
  grad.addColorStop(0.32, '#1f4f33');
  grad.addColorStop(0.75, '#133421');
  grad.addColorStop(1, '#0c2315');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 18);
  ctx.lineTo(210, 92);
  ctx.lineTo(356, 18);
  ctx.bezierCurveTo(368, 170, 354, 300, 396, 514);
  ctx.quadraticCurveTo(210, 536, 24, 514);
  ctx.bezierCurveTo(66, 300, 52, 170, 64, 18);
  ctx.closePath();
  ctx.fill();

  // Contoured torso muscle/chest drape shadows
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const chestShadow = ctx.createRadialGradient(210, 175, 24, 210, 210, 210);
  chestShadow.addColorStop(0, 'rgba(120, 200, 150, 0.16)');
  chestShadow.addColorStop(0.6, 'rgba(0,0,0,0)');
  chestShadow.addColorStop(1, 'rgba(3, 12, 7, 0.65)');
  ctx.fillStyle = chestShadow;
  ctx.fillRect(0, 0, w, h);

  // Tunic skirt pleats below waist
  [125, 210, 295].forEach((px, idx) => {
    const pg = ctx.createLinearGradient(px - 22, 340, px + 22, 520);
    pg.addColorStop(0, 'rgba(0,0,0,0)');
    pg.addColorStop(0.5, `rgba(4, 14, 8, ${idx === 1 ? 0.42 : 0.56})`);
    pg.addColorStop(0.7, 'rgba(155, 225, 180, 0.08)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pg;
    ctx.fillRect(px - 28, 330, 56, 210);
  });

  // Heavy tailored edge seam
  ctx.strokeStyle = 'rgba(7, 22, 13, 0.72)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  addClothWeave(ctx, w, h, 33, 0.12);
  return c;
}

function forgeLeatherBelt(): HTMLCanvasElement {
  const w = 420;
  const h = 110;
  const [c, ctx] = makeCanvas(w, h);

  // Leather strap
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;

  const leather = ctx.createLinearGradient(0, 26, 0, 84);
  leather.addColorStop(0, '#5a3826');
  leather.addColorStop(0.25, '#6b4530');
  leather.addColorStop(0.7, '#3f2518');
  leather.addColorStop(1, '#24140d');
  ctx.fillStyle = leather;
  ctx.beginPath();
  ctx.roundRect(16, 30, w - 32, 50, 8);
  ctx.fill();
  ctx.restore();

  // Top/bottom saddle stitching & wear creases
  ctx.strokeStyle = 'rgba(218, 178, 128, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(24, 37);
  ctx.lineTo(w - 24, 37);
  ctx.moveTo(24, 73);
  ctx.lineTo(w - 24, 73);
  ctx.stroke();
  ctx.setLineDash([]);

  // Heavy antique gold buckle
  const bx = w / 2 - 44;
  const by = 14;
  const bw = 88;
  const bh = 82;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 12;
  const gold = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
  gold.addColorStop(0, '#fff2c2');
  gold.addColorStop(0.28, '#e3be68');
  gold.addColorStop(0.6, '#8f6922');
  gold.addColorStop(0.88, '#dbb45d');
  gold.addColorStop(1, '#5e4312');
  ctx.fillStyle = gold;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 10);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#2d1a10';
  ctx.beginPath();
  ctx.roundRect(bx + 15, by + 15, bw - 30, bh - 30, 5);
  ctx.fill();

  // Buckle prong & center plate
  ctx.fillStyle = '#d7b058';
  ctx.fillRect(w / 2 - 4, by + 14, 8, bh - 28);
  ctx.strokeStyle = 'rgba(56, 36, 8, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx + 2, by + 2, bw - 4, bh - 4, 9);
  ctx.stroke();

  return c;
}

function forgeShoulderCollar(): HTMLCanvasElement {
  const w = 440;
  const h = 190;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  const cowl = ctx.createLinearGradient(0, 10, w, h);
  cowl.addColorStop(0, '#2a6643');
  cowl.addColorStop(0.5, '#19432b');
  cowl.addColorStop(1, '#0e2919');
  ctx.fillStyle = cowl;
  ctx.beginPath();
  ctx.moveTo(14, 34);
  ctx.quadraticCurveTo(220, 74, 426, 34);
  ctx.bezierCurveTo(400, 128, 326, 152, 220, 166);
  ctx.bezierCurveTo(114, 152, 40, 128, 14, 34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Soft fold ridges + gold clasp chain arc
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const foldShade = ctx.createRadialGradient(220, 48, 30, 220, 90, 210);
  foldShade.addColorStop(0, 'rgba(6,18,11,0.75)');
  foldShade.addColorStop(0.55, 'rgba(130,210,165,0.12)');
  foldShade.addColorStop(1, 'rgba(5,16,9,0.58)');
  ctx.fillStyle = foldShade;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // Gold chain links bridging clasps
  ctx.strokeStyle = '#d7b25c';
  ctx.lineWidth = 5;
  ctx.setLineDash([7, 3]);
  ctx.beginPath();
  ctx.moveTo(106, 78);
  ctx.quadraticCurveTo(220, 134, 334, 78);
  ctx.stroke();
  ctx.setLineDash([]);

  addClothWeave(ctx, w, h, 77, 0.11);
  return c;
}

function forgeArmPlate(isGauntlet: boolean): HTMLCanvasElement {
  const w = 160;
  const h = 280;
  const [c, ctx] = makeCanvas(w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 10;

  // Cylindrical 3D metallic lighting horizontally across arm
  const metal = ctx.createLinearGradient(22, 0, 138, 0);
  metal.addColorStop(0, '#363e43');
  metal.addColorStop(0.22, '#7d8890');
  metal.addColorStop(0.45, '#e7eff3');
  metal.addColorStop(0.68, '#95a1a9');
  metal.addColorStop(0.88, '#535d64');
  metal.addColorStop(1, '#2b3236');
  ctx.fillStyle = metal;

  ctx.beginPath();
  if (isGauntlet) {
    // Tapered segmented forearm gauntlet + flared cuff + knuckle plate
    ctx.moveTo(26, 20);
    ctx.lineTo(134, 20);
    ctx.lineTo(124, 185);
    ctx.lineTo(130, 244);
    ctx.quadraticCurveTo(80, 266, 30, 244);
    ctx.lineTo(36, 185);
  } else {
    // Rounded upper arm steel sleeve + dark elbow joint strap
    ctx.moveTo(22, 16);
    ctx.lineTo(138, 16);
    ctx.lineTo(128, 250);
    ctx.quadraticCurveTo(80, 268, 32, 250);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Articulated steel armor bands & dark seam lines
  const bands = isGauntlet ? [58, 108, 158, 198] : [68, 132, 194];
  bands.forEach((by) => {
    ctx.fillStyle = 'rgba(20, 26, 30, 0.65)';
    ctx.fillRect(26, by, 108, 6);
    ctx.fillStyle = 'rgba(244, 250, 255, 0.35)';
    ctx.fillRect(30, by + 6, 100, 2.5);
  });

  // Edge rivets
  ctx.fillStyle = '#424b50';
  [40, 84, 132, 178].forEach((ry) => {
    ctx.beginPath();
    ctx.arc(38, ry, 3, 0, Math.PI * 2);
    ctx.arc(122, ry, 3, 0, Math.PI * 2);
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
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 10;
  const metal = ctx.createLinearGradient(25, 0, 145, 0);
  metal.addColorStop(0, '#343c41');
  metal.addColorStop(0.24, '#7a858d');
  metal.addColorStop(0.46, '#e5edf2');
  metal.addColorStop(0.7, '#8e9aa2');
  metal.addColorStop(1, '#2b3237');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(26, 20);
  ctx.lineTo(144, 20);
  ctx.lineTo(132, 232);
  ctx.lineTo(146, 276);
  ctx.quadraticCurveTo(85, 290, 24, 276);
  ctx.lineTo(38, 232);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  [72, 134, 196, 234].forEach((by) => {
    ctx.fillStyle = 'rgba(18, 24, 28, 0.65)';
    ctx.fillRect(28, by, 114, 6);
    ctx.fillStyle = 'rgba(244, 250, 255, 0.34)';
    ctx.fillRect(32, by + 6, 106, 2);
  });

  addBrushedSteelGrain(ctx, w, h, 211);
  return c;
}

/**
 * Forges realistic Doctor Doom Hood + Brushed Titanium Faceplate.
 * The coordinate system places eye-line center at (w * 0.5, h * 0.52) so eye apertures
 * align accurately onto real detected human eyes, with recessed shadowed cutouts
 * allowing the wearer's real eyes/brows to peek through darkly!
 */
function forgeHoodAndMask(): HTMLCanvasElement {
  const w = 420;
  const h = 520;
  const [c, ctx] = makeCanvas(w, h);
  const cx = w * 0.5;
  const ey = h * 0.52;

  // 1. Sculpted Heavy Latverian Emerald Cowl Hood
  ctx.save();
  ctx.shadowColor = 'rgba(2, 10, 6, 0.78)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  const hoodGrad = ctx.createLinearGradient(40, 20, w - 40, h - 20);
  hoodGrad.addColorStop(0, '#2e6b48');
  hoodGrad.addColorStop(0.35, '#1b472e');
  hoodGrad.addColorStop(0.75, '#0f2c1b');
  hoodGrad.addColorStop(1, '#091b10');
  ctx.fillStyle = hoodGrad;
  ctx.beginPath();
  ctx.moveTo(cx, 18); // Classic pointed Doctor Doom cowl peak
  ctx.bezierCurveTo(cx + 108, 70, cx + 190, 174, cx + 178, 310);
  ctx.bezierCurveTo(cx + 168, 418, cx + 98, 476, cx, 492);
  ctx.bezierCurveTo(cx - 98, 476, cx - 168, 418, cx - 178, 310);
  ctx.bezierCurveTo(cx - 190, 174, cx - 108, 70, cx, 18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Hood drape crease & edge highlights
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const hoodDepth = ctx.createRadialGradient(cx, ey, 40, cx, ey, 220);
  hoodDepth.addColorStop(0, 'rgba(3, 10, 6, 0.96)');
  hoodDepth.addColorStop(0.62, 'rgba(6, 20, 12, 0.52)');
  hoodDepth.addColorStop(0.88, 'rgba(130, 210, 165, 0.14)');
  hoodDepth.addColorStop(1, 'rgba(2, 8, 5, 0.68)');
  ctx.fillStyle = hoodDepth;
  ctx.fillRect(0, 0, w, h);

  // Subtle top hood peak seam
  ctx.strokeStyle = 'rgba(155, 228, 180, 0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, 22);
  ctx.quadraticCurveTo(cx - 8, 80, cx, 134);
  ctx.stroke();
  ctx.restore();

  addClothWeave(ctx, w, h, 313, 0.12);

  // 2. Deep Cowl Shadow Opening framing the Titanium Mask
  ctx.fillStyle = '#040a07';
  ctx.beginPath();
  ctx.moveTo(cx, 104);
  ctx.bezierCurveTo(cx + 92, 126, cx + 128, 198, cx + 122, 314);
  ctx.bezierCurveTo(cx + 114, 406, cx + 62, 444, cx, 452);
  ctx.bezierCurveTo(cx - 62, 444, cx - 114, 406, cx - 122, 314);
  ctx.bezierCurveTo(cx - 128, 198, cx - 92, 126, cx, 104);
  ctx.closePath();
  ctx.fill();

  // 3. Forged Titanium-Steel Doctor Doom Faceplate
  const maskPath = () => {
    ctx.beginPath();
    ctx.moveTo(cx, 136);
    ctx.lineTo(cx + 96, 174);
    ctx.lineTo(cx + 92, 336);
    ctx.lineTo(cx + 52, 412);
    ctx.lineTo(cx, 428);
    ctx.lineTo(cx - 52, 412);
    ctx.lineTo(cx - 92, 336);
    ctx.lineTo(cx - 96, 174);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 16;
  const steelGrad = ctx.createLinearGradient(cx - 96, 140, cx + 96, 420);
  steelGrad.addColorStop(0, '#727e86');
  steelGrad.addColorStop(0.24, '#d3dde3');
  steelGrad.addColorStop(0.46, '#96a2aa');
  steelGrad.addColorStop(0.62, '#f0f5f8');
  steelGrad.addColorStop(0.84, '#6b777f');
  steelGrad.addColorStop(1, '#394248');
  ctx.fillStyle = steelGrad;
  maskPath();
  ctx.fill();
  ctx.restore();

  // Sculpted 3D metallic faceplate planes & brow/cheek shadows
  ctx.save();
  maskPath();
  ctx.clip();

  // Forehead brow highlight
  const brow = ctx.createLinearGradient(cx, 136, cx, ey - 10);
  brow.addColorStop(0, 'rgba(18, 24, 28, 0.35)');
  brow.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
  brow.addColorStop(1, 'rgba(22, 28, 32, 0.42)');
  ctx.fillStyle = brow;
  ctx.fillRect(cx - 105, 136, 210, ey - 140);

  // Scowl brow crease + angled nose bridge plane
  ctx.strokeStyle = '#333b40';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 78, ey - 32);
  ctx.lineTo(cx - 14, ey - 14);
  ctx.lineTo(cx, ey - 22);
  ctx.lineTo(cx + 14, ey - 14);
  ctx.lineTo(cx + 78, ey - 32);
  ctx.stroke();

  // Cheek armor bevel lines + angular nose bridge shadow
  ctx.fillStyle = 'rgba(24, 30, 34, 0.24)';
  ctx.beginPath();
  ctx.moveTo(cx, ey - 12);
  ctx.lineTo(cx + 18, ey + 64);
  ctx.lineTo(cx, ey + 70);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(250, 253, 255, 0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 2, ey - 10);
  ctx.lineTo(cx - 10, ey + 62);
  ctx.lineTo(cx + 12, ey + 66);
  ctx.stroke();

  // Jaw & cheekbone armor plate seams
  ctx.strokeStyle = 'rgba(42, 50, 56, 0.68)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 90, ey + 52);
  ctx.lineTo(cx - 44, ey + 34);
  ctx.moveTo(cx + 90, ey + 52);
  ctx.lineTo(cx + 44, ey + 34);
  ctx.stroke();

  // Mouth / Respirator Steel Grille
  const mx = cx - 44;
  const my = ey + 86;
  const mw = 88;
  const mh = 34;
  ctx.fillStyle = '#252c31';
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 5);
  ctx.fill();
  ctx.strokeStyle = '#d4dee3';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  for (let gx = mx + 12; gx < mx + mw - 8; gx += 12) {
    ctx.fillStyle = '#6c777e';
    ctx.fillRect(gx, my + 4, 3, mh - 8);
  }

  // Steel chin & temple rivets
  const rivets: [number, number][] = [
    [cx - 76, 190],
    [cx + 76, 190],
    [cx - 74, 336],
    [cx + 74, 336],
    [cx - 46, 396],
    [cx + 46, 396],
  ];
  rivets.forEach(([rx, ry]) => {
    ctx.fillStyle = '#2c3438';
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef4f7';
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  });

  addBrushedSteelGrain(ctx, w, h, 507);
  ctx.restore();

  // Outer forged plate bevel stroke
  ctx.strokeStyle = '#232a2e';
  ctx.lineWidth = 3;
  maskPath();
  ctx.stroke();

  // 4. Cut Out Recessed Eye Slits (lets user's real eyes show through inside deep cowl shadow!)
  const drawEyeCutout = (sign: -1 | 1) => {
    const ex = cx + sign * 42;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(ex - sign * 24, ey - 10);
    ctx.lineTo(ex + sign * 24, ey - 16);
    ctx.lineTo(ex + sign * 20, ey + 13);
    ctx.lineTo(ex - sign * 20, ey + 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Dark recessed steel rim around each eye aperture
    ctx.strokeStyle = '#181e21';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ex - sign * 24, ey - 10);
    ctx.lineTo(ex + sign * 24, ey - 16);
    ctx.lineTo(ex + sign * 20, ey + 13);
    ctx.lineTo(ex - sign * 20, ey + 11);
    ctx.closePath();
    ctx.stroke();
  };
  drawEyeCutout(-1);
  drawEyeCutout(1);

  return c;
}

let cachedCostume: ForgedDoomCostume | null = null;

/**
 * Forges a custom titanium mask + heavy emerald cowl tailored directly to the user's
 * scanned face proportions, horizontal perspective yaw, and room key-light direction.
 */
export function forgeCustomFaceMask(options: {
  faceW: number;
  faceH: number;
  eyeDist: number;
  faceYaw: number;
  lightBiasX: number;
}): HTMLCanvasElement {
  const w = 420;
  const h = 520;
  const [c, ctx] = makeCanvas(w, h);
  const cx = w * 0.5;
  const ey = h * 0.52;
  const yawShift = Math.max(-0.4, Math.min(0.4, options.faceYaw)) * 34;
  const lightX = Math.max(-1, Math.min(1, options.lightBiasX));
  const aspectRatio = Math.max(1.12, Math.min(1.52, options.faceH / Math.max(1, options.faceW)));
  const yScale = aspectRatio / 1.32;

  // 1. Heavy Sculpted Latverian Cowl Hood
  ctx.save();
  ctx.shadowColor = 'rgba(2, 10, 6, 0.85)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  const hx0 = lightX < 0 ? 40 : 120;
  const hx1 = lightX < 0 ? w - 120 : w - 40;
  const hoodGrad = ctx.createLinearGradient(hx0, 24, hx1, h - 20);
  hoodGrad.addColorStop(0, lightX < 0 ? '#31734d' : '#163824');
  hoodGrad.addColorStop(0.45, '#1b472e');
  hoodGrad.addColorStop(1, lightX < 0 ? '#091b10' : '#2b6745');
  ctx.fillStyle = hoodGrad;
  ctx.beginPath();
  ctx.moveTo(cx + yawShift * 0.25, 16);
  ctx.bezierCurveTo(cx + 112, 68, cx + 192, 174, cx + 180, 314);
  ctx.bezierCurveTo(cx + 168, 422 * yScale, cx + 96, 480 * yScale, cx + yawShift * 0.2, 496 * yScale);
  ctx.bezierCurveTo(cx - 96, 480 * yScale, cx - 168, 422 * yScale, cx - 180, 314);
  ctx.bezierCurveTo(cx - 192, 174, cx - 112, 68, cx + yawShift * 0.25, 16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const hoodDepth = ctx.createRadialGradient(cx + yawShift * 0.4, ey, 38, cx, ey, 224);
  hoodDepth.addColorStop(0, 'rgba(3, 9, 6, 0.98)');
  hoodDepth.addColorStop(0.62, 'rgba(6, 20, 12, 0.56)');
  hoodDepth.addColorStop(0.9, 'rgba(135, 215, 168, 0.14)');
  hoodDepth.addColorStop(1, 'rgba(2, 8, 5, 0.72)');
  ctx.fillStyle = hoodDepth;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  addClothWeave(ctx, w, h, 313, 0.13);

  // 2. Deep Cowl Interior Shadow Framing the Titanium Mask
  ctx.fillStyle = '#030805';
  ctx.beginPath();
  ctx.moveTo(cx + yawShift * 0.4, 102);
  ctx.bezierCurveTo(cx + 96, 124, cx + 132, 198, cx + 124, 316);
  ctx.bezierCurveTo(cx + 114, 410 * yScale, cx + 62, 448 * yScale, cx + yawShift * 0.35, 456 * yScale);
  ctx.bezierCurveTo(cx - 62, 448 * yScale, cx - 114, 410 * yScale, cx - 124, 316);
  ctx.bezierCurveTo(cx - 132, 198, cx - 96, 124, cx + yawShift * 0.4, 102);
  ctx.closePath();
  ctx.fill();

  // 3. Perspective-Warped, Room-Lit Forged Titanium Faceplate
  const plateTop = 136;
  const plateJawY = 336 * yScale;
  const plateChinY = 432 * yScale;
  const maskPath = () => {
    ctx.beginPath();
    ctx.moveTo(cx + yawShift * 0.45, plateTop);
    ctx.lineTo(cx + 96 + yawShift * 0.25, 174);
    ctx.lineTo(cx + 92 + yawShift * 0.2, plateJawY);
    ctx.lineTo(cx + 52 + yawShift * 0.35, 412 * yScale);
    ctx.lineTo(cx + yawShift * 0.4, plateChinY);
    ctx.lineTo(cx - 52 + yawShift * 0.35, 412 * yScale);
    ctx.lineTo(cx - 92 + yawShift * 0.2, plateJawY);
    ctx.lineTo(cx - 96 + yawShift * 0.25, 174);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.88)';
  ctx.shadowBlur = 18;
  // Directional 3D metallic reflection matching real light side in user's room
  const hiStop = Math.max(0.18, Math.min(0.82, 0.5 + lightX * 0.28));
  const steelGrad = ctx.createLinearGradient(cx - 102, 140, cx + 102, plateChinY);
  steelGrad.addColorStop(0, lightX < -0.2 ? '#d7e2e8' : '#535e65');
  steelGrad.addColorStop(Math.max(0.08, hiStop - 0.18), '#88949c');
  steelGrad.addColorStop(hiStop, '#f4f9fb');
  steelGrad.addColorStop(Math.min(0.92, hiStop + 0.22), '#7f8b93');
  steelGrad.addColorStop(1, lightX > 0.2 ? '#b8c4cb' : '#353d42');
  ctx.fillStyle = steelGrad;
  maskPath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  maskPath();
  ctx.clip();

  // Brow & cheekbone volumetric bevels
  const brow = ctx.createLinearGradient(cx, plateTop, cx, ey - 10);
  brow.addColorStop(0, 'rgba(15, 21, 25, 0.38)');
  brow.addColorStop(0.56, 'rgba(255, 255, 255, 0.26)');
  brow.addColorStop(1, 'rgba(18, 24, 28, 0.45)');
  ctx.fillStyle = brow;
  ctx.fillRect(cx - 110, plateTop, 220, ey - plateTop);

  // Scowl brow arch
  ctx.strokeStyle = '#2d353a';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 78, ey - 31);
  ctx.lineTo(cx - 14 + yawShift * 0.6, ey - 13);
  ctx.lineTo(cx + yawShift * 0.7, ey - 22);
  ctx.lineTo(cx + 14 + yawShift * 0.6, ey - 13);
  ctx.lineTo(cx + 78, ey - 31);
  ctx.stroke();

  // Contoured metallic nose bridge aligned to faceYaw
  const nx = cx + yawShift * 0.82;
  ctx.fillStyle = lightX > 0 ? 'rgba(20, 26, 30, 0.34)' : 'rgba(245, 250, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(nx, ey - 12);
  ctx.lineTo(nx - 18, ey + 64 * yScale);
  ctx.lineTo(nx, ey + 70 * yScale);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = lightX > 0 ? 'rgba(245, 250, 255, 0.28)' : 'rgba(20, 26, 30, 0.32)';
  ctx.beginPath();
  ctx.moveTo(nx, ey - 12);
  ctx.lineTo(nx + 18, ey + 64 * yScale);
  ctx.lineTo(nx, ey + 70 * yScale);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(42, 50, 56, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx - 88, ey + 52 * yScale);
  ctx.lineTo(cx - 42 + yawShift * 0.4, ey + 34 * yScale);
  ctx.moveTo(cx + 88, ey + 52 * yScale);
  ctx.lineTo(cx + 42 + yawShift * 0.4, ey + 34 * yScale);
  ctx.stroke();

  // Steel respirator mouth grille
  const mx = cx + yawShift * 0.7 - 44;
  const my = ey + 86 * yScale;
  const mw = 88;
  const mh = 34;
  ctx.fillStyle = '#20272c';
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 5);
  ctx.fill();
  ctx.strokeStyle = '#d4dee3';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  for (let gx = mx + 12; gx < mx + mw - 8; gx += 12) {
    ctx.fillStyle = '#6c777e';
    ctx.fillRect(gx, my + 4, 3, mh - 8);
  }

  // Forge rivets
  const rivets: [number, number][] = [
    [cx - 76, 190],
    [cx + 76, 190],
    [cx - 74, plateJawY],
    [cx + 74, plateJawY],
    [cx - 46 + yawShift * 0.3, 396 * yScale],
    [cx + 46 + yawShift * 0.3, 396 * yScale],
  ];
  rivets.forEach(([rx, ry]) => {
    ctx.fillStyle = '#2c3438';
    ctx.beginPath();
    ctx.arc(rx, ry, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef4f7';
    ctx.beginPath();
    ctx.arc(rx - 1, ry - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  });

  addBrushedSteelGrain(ctx, w, h, 507);
  ctx.restore();

  ctx.strokeStyle = '#1e2428';
  ctx.lineWidth = 3;
  maskPath();
  ctx.stroke();

  // 4. Feathered Dark Orbital Eye Apertures exposing real shadowed wearer eyes
  const eyeScale = Math.max(0.78, Math.min(1.22, (options.eyeDist / Math.max(1, options.faceW)) / 0.34));
  const ew = 24 * eyeScale;
  const drawEyeCutout = (sign: -1 | 1) => {
    const ex = cx + sign * (42 * eyeScale) + yawShift * 0.65;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.moveTo(ex - sign * ew, ey - 10);
    ctx.lineTo(ex + sign * ew, ey - 16);
    ctx.lineTo(ex + sign * (ew * 0.85), ey + 13);
    ctx.lineTo(ex - sign * (ew * 0.85), ey + 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#161b1e';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(ex - sign * ew, ey - 10);
    ctx.lineTo(ex + sign * ew, ey - 16);
    ctx.lineTo(ex + sign * (ew * 0.85), ey + 13);
    ctx.lineTo(ex - sign * (ew * 0.85), ey + 11);
    ctx.closePath();
    ctx.stroke();
  };
  drawEyeCutout(-1);
  drawEyeCutout(1);

  return c;
}

/** Forges (and caches) all high-detail Doctor Doom costume pieces on demand. */
export function forgeDoctorDoomCostume(): ForgedDoomCostume {
  if (cachedCostume) return cachedCostume;
  cachedCostume = {
    cloakBack: forgeCloakBack(),
    tunicTorso: forgeTunicTorso(),
    shoulderCollar: forgeShoulderCollar(),
    armSegment: forgeArmPlate(false),
    forearmGauntlet: forgeArmPlate(true),
    legGreave: forgeLegGreave(),
    hoodAndMask: forgeHoodAndMask(),
    leatherBelt: forgeLeatherBelt(),
    goldClasp: forgeGoldClasp(),
  };
  return cachedCostume;
}
