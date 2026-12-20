import type { BodyScanFrame } from '@/lib/doom/bodyTracker';
import type { DoomBodyFit, Pt } from '@/lib/doom/bodyFit';
import type { IronManSuit } from '@/lib/ironman/ironManCostume';
import { clamp } from '@/lib/utils';
import { getShadedPiece, drawJointAO, fuseRoomLighting } from '@/lib/doom/shading';

const HELMET_EYE_Y = 0.41;
const TORSO_SHOULDER_Y = 0.14;
const TORSO_CORE_Y = 0.36;
export const SCAN_PASS_LABELS = ['SILHOUETTE', 'SKELETON', 'ARMOR FIT', 'SUIT LOCK'] as const;

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function smoother(t: number) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function spriteSize(src: CanvasImageSource): { w: number; h: number } {
  const img = src as HTMLImageElement;
  if (img.naturalWidth) return { w: img.naturalWidth, h: img.naturalHeight };
  const cvs = src as HTMLCanvasElement;
  return { w: cvs.width || 1, h: cvs.height || 1 };
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
}

function drawShieldHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy - ry * 0.65);
  ctx.lineTo(cx + rx * 0.84, cy + ry * 0.32);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx * 0.84, cy + ry * 0.32);
  ctx.lineTo(cx - rx, cy - ry * 0.65);
  ctx.closePath();
}

function torsoDrawMetrics(fit: DoomBodyFit, isSide: boolean) {
  const sw = fit.shoulderWidth;
  const widthScale = isSide ? 0.96 : 1.56;
  const drawW = clamp(sw * widthScale, fit.width * 0.16, fit.width * 0.90);
  const hipSpan = fit.hasHips
    ? Math.max(sw * 0.56, Math.hypot(fit.hipMid.x - fit.shoulderMid.x, fit.hipMid.y - fit.shoulderMid.y))
    : fit.torsoHeight;
  const drawH = clamp(hipSpan / 0.72, drawW * 0.68, drawW * 1.38);
  return { drawW, drawH, topOffset: -drawH * TORSO_SHOULDER_Y };
}

function drawArticulatedSprite(
  ctx: CanvasRenderingContext2D,
  sprite: CanvasImageSource,
  jointA: Pt,
  jointB: Pt,
  thickness: number,
  topOverhang = 0.08,
  bottomOverhang = 0.08,
  flipX = false,
  lightBiasX = 0,
) {
  const len = dist(jointA, jointB);
  if (len < 12) return;
  const angle = Math.atan2(jointB.y - jointA.y, jointB.x - jointA.x) - Math.PI * 0.5;
  const totalH = len * (1 + topOverhang + bottomOverhang);
  const { w, h } = spriteSize(sprite);
  const aspect = h / Math.max(1, w);
  const drawW = clamp(totalH / Math.max(1.15, aspect), thickness * 0.88, thickness * 1.48);
  const shaded = getShadedPiece(sprite as HTMLImageElement | HTMLCanvasElement, lightBiasX, true, 0.52);
  ctx.save();
  ctx.translate(jointA.x, jointA.y);
  ctx.rotate(angle);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(shaded, -drawW * 0.5, -len * topOverhang, drawW, totalH);
  ctx.restore();
}

function skeletonLinks(fit: DoomBodyFit): Array<[Pt, Pt]> {
  const links: Array<[Pt, Pt]> = [
    [fit.sL, fit.sR],
    [fit.sL, fit.hL],
    [fit.sR, fit.hR],
    [fit.hL, fit.hR],
    [fit.sL, fit.armLeft.elbow],
    [fit.armLeft.elbow, fit.armLeft.wrist],
    [fit.sR, fit.armRight.elbow],
    [fit.armRight.elbow, fit.armRight.wrist],
    [fit.eyeL, fit.eyeR],
    [fit.eyeMid, fit.nose],
  ];
  if (fit.hasLegs) {
    links.push(
      [fit.hL, fit.legLeft.knee],
      [fit.legLeft.knee, fit.legLeft.ankle],
      [fit.hR, fit.legRight.knee],
      [fit.legRight.knee, fit.legRight.ankle],
    );
  }
  return links;
}

export class IronManOverlayRenderer {
  private layerCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private lowFreqCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private suitCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private finalCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private fusionCanvas: HTMLCanvasElement | null = null;
  private grainTile: HTMLCanvasElement | null = null;
  private cachedSource: HTMLCanvasElement | null = null;
  private cachedScan: BodyScanFrame | null = null;
  private cachedSuit: IronManSuit | null = null;
  private cachedWidth = 0;
  private cachedHeight = 0;

  resetCache() {
    this.cachedSource = null;
    this.cachedScan = null;
    this.cachedSuit = null;
  }

  private getGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    if (typeof document === 'undefined') return null;
    if (!this.grainTile) {
      const tile = document.createElement('canvas');
      tile.width = 128;
      tile.height = 128;
      const tCtx = tile.getContext('2d');
      if (tCtx) {
        const img = tCtx.createImageData(128, 128);
        let seed = 7331;
        for (let i = 0; i < img.data.length; i += 4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const v = 128 + ((seed & 31) - 16);
          img.data[i] = v;
          img.data[i + 1] = v;
          img.data[i + 2] = v;
          img.data[i + 3] = 20;
        }
        tCtx.putImageData(img, 0, 0);
      }
      this.grainTile = tile;
    }
    return ctx.createPattern(this.grainTile, 'repeat');
  }

  private buildUndersuit(
    ctx: CanvasRenderingContext2D,
    scan: BodyScanFrame,
    w: number,
    h: number,
    lowFreq: HTMLCanvasElement,
  ) {
    const { fit, maskCanvas } = scan;
    const chinY = fit.eyeMid.y + fit.faceH * 0.34;

    ctx.clearRect(0, 0, w, h);

    const base = ctx.createLinearGradient(0, Math.max(0, chinY - 12), 0, h);
    base.addColorStop(0, 'rgba(6, 9, 13, 0)');
    base.addColorStop(0.18, 'rgba(7, 11, 16, 0.90)');
    base.addColorStop(0.55, '#0b1016');
    base.addColorStop(1, '#030508');
    ctx.fillStyle = base;
    ctx.fillRect(0, Math.max(0, chinY - 14), w, h);

    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = 'rgba(130, 175, 196, 0.25)';
    ctx.lineWidth = 1;
    const step = Math.max(16, fit.shoulderWidth * 0.05);
    for (let x = -h; x < w + h; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, Math.max(0, chinY));
      ctx.lineTo(x + h, h);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.38;
    ctx.drawImage(lowFreq, 0, 0, w, h);
    ctx.restore();

    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(maskCanvas, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawTorso(ctx: CanvasRenderingContext2D, sprite: CanvasImageSource, fit: DoomBodyFit, isSide: boolean) {
    const { drawW, drawH, topOffset } = torsoDrawMetrics(fit, isSide);
    ctx.save();
    ctx.translate(fit.shoulderMid.x, fit.shoulderMid.y);
    ctx.rotate(fit.shoulderRoll);
    ctx.drawImage(sprite, -drawW * 0.5, topOffset, drawW, drawH);
    ctx.restore();
  }

  private drawPelvis(ctx: CanvasRenderingContext2D, sprite: CanvasImageSource, fit: DoomBodyFit, isSide: boolean) {
    const hipW = fit.hasHips ? Math.max(fit.hipWidth, fit.shoulderWidth * 0.40) : fit.shoulderWidth * 0.52;
    const drawW = clamp(hipW * (isSide ? 1.05 : 1.44), fit.shoulderWidth * 0.48, fit.shoulderWidth * 0.90);
    const { w, h } = spriteSize(sprite);
    const drawH = drawW * (h / Math.max(1, w));
    ctx.save();
    ctx.translate(fit.hipMid.x, fit.hipMid.y - drawH * 0.54);
    ctx.rotate(fit.shoulderRoll * 0.6);
    ctx.drawImage(sprite, -drawW * 0.5, 0, drawW, drawH);
    ctx.restore();
  }

  private drawHelmet(ctx: CanvasRenderingContext2D, suit: IronManSuit, scan: BodyScanFrame) {
    const { fit, facingView } = scan;
    const isBack = facingView === 'back';
    // Only flip to side-profile helmet on a strong sideways turn (> ~0.62)
    const showSide = (facingView === 'left' || facingView === 'right') && Math.abs(fit.bodyYaw) > 0.56;
    const sprite = isBack
      ? suit.helmetBack
      : showSide
        ? suit.helmetSide
        : suit.helmetFront;
    const flipX = showSide && facingView === 'right';
    const { w, h } = spriteSize(sprite);
    const drawW = clamp(
      Math.max(fit.faceW * 1.46, fit.eyeDist * 2.45),
      fit.shoulderWidth * 0.30,
      fit.shoulderWidth * 0.78,
    );
    const drawH = drawW * (h / Math.max(1, w));

    // Tighter anatomical neck-seal anchor so helmet connects solidly into torso collar
    ctx.save();
    ctx.translate(
      fit.eyeMid.x + fit.faceYaw * fit.faceW * 0.045,
      fit.eyeMid.y + fit.facePitch * fit.faceH * 0.04 + drawH * 0.025,
    );
    ctx.rotate(fit.headRoll);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 8;
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(sprite, -drawW * 0.5, -drawH * HELMET_EYE_Y, drawW, drawH);
    ctx.restore();
  }

  private drawArms(ctx: CanvasRenderingContext2D, suit: IronManSuit, fit: DoomBodyFit, lightBiasX: number) {
    const sw = fit.shoulderWidth;
    const baseUpperW = clamp(sw * 0.42, 48, 250);
    const shVecX = (fit.sR.x - fit.sL.x) / Math.max(1, sw);
    const shVecY = (fit.sR.y - fit.sL.y) / Math.max(1, sw);
    const outShift = sw * 0.04;

    const arms = [
      { arm: fit.armLeft, flipX: false, outSign: -1 },
      { arm: fit.armRight, flipX: true, outSign: 1 },
    ];

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 12;
    arms.forEach(({ arm, flipX, outSign }) => {
      const shoulder = {
        ...arm.shoulder,
        x: arm.shoulder.x + shVecX * outShift * outSign,
        y: arm.shoulder.y + shVecY * outShift * outSign,
      };
      const elbowVisible = arm.elbow.visible && arm.elbow.y < fit.height * 1.06;
      const wristVisible = arm.wrist.visible && arm.wrist.y < fit.height * 1.06;
      const tuckedInward =
        elbowVisible && Math.abs(arm.elbow.x - fit.shoulderMid.x) < sw * 0.26 && arm.elbow.y > shoulder.y + sw * 0.1;
      const elbowTarget =
        elbowVisible && !tuckedInward
          ? arm.elbow
          : { x: shoulder.x + outSign * sw * 0.12, y: shoulder.y + fit.torsoHeight * 0.50, visible: false };

      const upperLen = Math.max(20, dist(shoulder, elbowTarget));
      const upperW = clamp(Math.max(baseUpperW, upperLen * 0.52), 48, 280);

      if (arm.shoulder.visible || elbowVisible) {
        drawArticulatedSprite(ctx, suit.armUpper, shoulder, elbowTarget, upperW, 0.14, 0.12, flipX, lightBiasX);
      }
      if ((elbowVisible || wristVisible) && !tuckedInward) {
        const foreLen = Math.max(24, dist(elbowTarget, arm.wrist));
        // Auto-grow forearm + glove dynamically to cover real tracked hand length & width (even raised close to webcam!)
        const targetHandLen = Math.max(arm.handLength * 1.18, foreLen * 0.62);
        const botOverhang = clamp(targetHandLen / foreLen, 0.56, 1.48);
        const forearmW = clamp(Math.max(sw * 0.38, foreLen * 0.54, arm.handSpan * 1.08), 46, 300);
        // Aim from elbow through wrist toward handTip so the gloved fingers track the raised hand angle cleanly
        const targetTip = arm.handTip.visible ? arm.handTip : arm.wrist;
        const aimAnglePt = arm.handTip.visible
          ? {
              x: arm.wrist.x + (targetTip.x - arm.wrist.x) * 0.45,
              y: arm.wrist.y + (targetTip.y - arm.wrist.y) * 0.45,
              visible: true,
            }
          : arm.wrist;
        drawArticulatedSprite(ctx, suit.forearm, elbowTarget, aimAnglePt, forearmW, 0.10, botOverhang, flipX, lightBiasX);
      }
    });
    ctx.restore();

    const aoPts: Array<{ x: number; y: number; r: number; angle?: number }> = [];
    arms.forEach(({ arm }) => {
      if (arm.elbow.visible) {
        const ang = Math.atan2(arm.wrist.y - arm.elbow.y, arm.wrist.x - arm.elbow.x);
        aoPts.push({ x: arm.elbow.x, y: arm.elbow.y, r: fit.shoulderWidth * 0.12, angle: ang });
      }
    });
    [fit.sL, fit.sR].forEach((pt) =>
      aoPts.push({ x: pt.x, y: pt.y + fit.shoulderWidth * 0.04, r: fit.shoulderWidth * 0.15, angle: fit.shoulderRoll }),
    );
    aoPts.push({ x: fit.eyeMid.x, y: fit.eyeMid.y + fit.faceH * 0.50, r: fit.faceW * 0.52, angle: fit.headRoll });
    drawJointAO(ctx, aoPts, 0.28);
  }

  private drawLegs(ctx: CanvasRenderingContext2D, suit: IronManSuit, fit: DoomBodyFit, lightBiasX: number) {
    if (!fit.hasLegs) return;
    const thighW = clamp(fit.shoulderWidth * 0.38, 48, 210);
    const shinW = clamp(fit.shoulderWidth * 0.34, 44, 190);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 10;
    [
      { leg: fit.legLeft, flipX: false },
      { leg: fit.legRight, flipX: true },
    ].forEach(({ leg, flipX }) => {
      drawArticulatedSprite(ctx, suit.thigh, leg.hip, leg.knee, thighW, 0.06, 0.08, flipX, lightBiasX);
      drawArticulatedSprite(ctx, suit.shinBoot, leg.knee, leg.ankle, shinW, 0.05, 0.26, flipX, lightBiasX);
    });
    ctx.restore();

    const aoPts: Array<{ x: number; y: number; r: number }> = [];
    [fit.legLeft, fit.legRight].forEach((leg) => {
      if (leg.knee.visible) aoPts.push({ x: leg.knee.x, y: leg.knee.y, r: fit.shoulderWidth * 0.12 });
    });
    drawJointAO(ctx, aoPts, 0.26);
  }

  private drawSuit(
    ctx: CanvasRenderingContext2D,
    suit: IronManSuit,
    scan: BodyScanFrame,
    w: number,
    h: number,
  ) {
    const { fit, measurements, facingView } = scan;
    const isBack = facingView === 'back';
    // Keep the rich 4K front torso & helmet locked for normal front/3-4 angles;
    // only swap to side profile when the wearer genuinely turns far sideways.
    const isSide = facingView === 'left' || facingView === 'right';

    this.drawLegs(ctx, suit, fit, measurements.lightBiasX);
    const activeTorso = isBack ? suit.torsoBack : isSide ? suit.torsoSide : suit.torsoFront;
    ctx.save();
    if (facingView === 'right') {
      ctx.translate(fit.shoulderMid.x * 2, 0);
      ctx.scale(-1, 1);
    }
    this.drawTorso(ctx, activeTorso, fit, isSide);
    ctx.restore();
    this.drawPelvis(ctx, suit.pelvis, fit, isSide);
    this.drawArms(ctx, suit, fit, measurements.lightBiasX);
    this.drawHelmet(ctx, suit, scan);

    // Dynamic ray-traced room reflection & specular sheen that glides across armor as you move!
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const shift = clamp(fit.bodyYaw * 0.35 + measurements.lightBiasX * 0.25, -0.5, 0.5);
    const light = ctx.createLinearGradient(w * (0.1 + shift * 0.2), 0, w * (0.9 + shift * 0.2), h);
    if (measurements.lightBiasX < 0) {
      light.addColorStop(0, 'rgba(255, 248, 232, 0.20)');
      light.addColorStop(0.32, 'rgba(255, 252, 244, 0.05)');
      light.addColorStop(0.62, 'rgba(0, 0, 0, 0)');
      light.addColorStop(1, 'rgba(0, 4, 12, 0.34)');
    } else {
      light.addColorStop(0, 'rgba(0, 4, 12, 0.34)');
      light.addColorStop(0.38, 'rgba(0, 0, 0, 0)');
      light.addColorStop(0.68, 'rgba(255, 252, 244, 0.05)');
      light.addColorStop(1, 'rgba(255, 248, 232, 0.20)');
    }
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);

    // Moving clearcoat HDR reflection band reacting live to body yaw & shoulder tilt (strictly clipped to armor!)
    const bandX = w * (0.46 - shift * 0.42);
    const band = ctx.createLinearGradient(bandX - w * 0.14, 0, bandX + w * 0.14, h * 0.18);
    band.addColorStop(0, 'rgba(255, 255, 255, 0)');
    band.addColorStop(0.45, 'rgba(255, 248, 236, 0.11)');
    band.addColorStop(0.55, 'rgba(210, 242, 255, 0.15)');
    band.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, w, h);

    const darkness = clamp(0.22 - measurements.ambientLuma * 0.32, 0, 0.20);
    if (darkness > 0.02) {
      ctx.fillStyle = `rgba(1, 4, 8, ${darkness.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    const pattern = this.getGrainPattern(ctx);
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  /** Angular shield-hex chest core glow (ZERO circles!). */
  private drawChestCoreGlow(ctx: CanvasRenderingContext2D, scan: BodyScanFrame, elapsedMs: number) {
    if (scan.facingView === 'back') return;
    const { fit, facingView } = scan;
    const isSide = facingView === 'left' || facingView === 'right';
    const { drawH } = torsoDrawMetrics(fit, isSide);
    const relY = (TORSO_CORE_Y - TORSO_SHOULDER_Y) * drawH;
    const cx = fit.shoulderMid.x - Math.sin(fit.shoulderRoll) * relY;
    const cy = fit.shoulderMid.y + Math.cos(fit.shoulderRoll) * relY;
    const pulse = 0.80 + 0.20 * Math.sin(elapsedMs * 0.007);
    const rx = clamp(fit.shoulderWidth * (isSide ? 0.08 : 0.115), 14, 52) * pulse;
    const ry = rx * 0.88;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(fit.shoulderRoll);
    ctx.globalCompositeOperation = 'lighter';
    drawShieldHex(ctx, 0, 0, rx * 1.45, ry * 1.45);
    ctx.fillStyle = 'rgba(72, 210, 255, 0.14)';
    ctx.fill();
    drawShieldHex(ctx, 0, 0, rx * 1.1, ry * 1.1);
    ctx.strokeStyle = `rgba(182, 244, 255, ${(0.28 + pulse * 0.20).toFixed(3)})`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
  }

  /** Crisp slanted blade-eye slit glows + linear forearm cuff strips (ZERO round orbs!). */
  private drawEyeAndCuffGlow(ctx: CanvasRenderingContext2D, scan: BodyScanFrame, elapsedMs: number) {
    if (scan.facingView === 'back') return;
    const { fit } = scan;
    const pulse = 0.84 + 0.16 * Math.sin(elapsedMs * 0.009);
    const slitW = clamp(fit.eyeDist * 0.42, 8, 34);
    const slitH = Math.max(2.5, slitW * 0.22);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    [
      { eye: fit.eyeL, slope: 0.12 },
      { eye: fit.eyeR, slope: -0.12 },
    ].forEach(({ eye, slope }) => {
      if (!eye.visible) return;
      ctx.save();
      ctx.translate(eye.x, eye.y);
      ctx.rotate(fit.headRoll + slope);
      ctx.shadowColor = '#66e2ff';
      ctx.shadowBlur = 12 * pulse;
      ctx.fillStyle = `rgba(218, 250, 255, ${(0.42 * pulse).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(-slitW * 0.52, -slitH * 0.4);
      ctx.lineTo(slitW * 0.52, -slitH * 0.5);
      ctx.lineTo(slitW * 0.44, slitH * 0.5);
      ctx.lineTo(-slitW * 0.46, slitH * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Linear gauntlet cuff glow aligned to wrist axis (no floating circle!)
    [fit.armLeft, fit.armRight].forEach((arm) => {
      if (!arm.wrist.visible || !arm.elbow.visible) return;
      const ang = Math.atan2(arm.wrist.y - arm.elbow.y, arm.wrist.x - arm.elbow.x);
      const len = clamp(fit.shoulderWidth * 0.085, 8, 26);
      ctx.save();
      ctx.translate(arm.wrist.x, arm.wrist.y);
      ctx.rotate(ang);
      ctx.strokeStyle = `rgba(116, 232, 255, ${(0.28 * pulse).toFixed(3)})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-len * 0.7, 0);
      ctx.lineTo(len * 0.5, 0);
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }

  drawIronManComposite(
    ctx: CanvasRenderingContext2D,
    sourceFrame: HTMLCanvasElement,
    scan: BodyScanFrame,
    suit: IronManSuit,
    elapsedMs: number,
    freezeCache = false,
  ) {
    if (!this.layerCanvas || !this.lowFreqCanvas || !this.suitCanvas || !this.finalCanvas) return;
    const { fit } = scan;
    const { width: w, height: h } = fit;

    const cacheValid =
      freezeCache &&
      this.cachedSource === sourceFrame &&
      this.cachedScan === scan &&
      this.cachedSuit === suit &&
      this.cachedWidth === w &&
      this.cachedHeight === h;

    if (cacheValid) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(this.finalCanvas, 0, 0);
      this.drawChestCoreGlow(ctx, scan, elapsedMs);
      this.drawEyeAndCuffGlow(ctx, scan, elapsedMs);
      return;
    }

    const lfW = Math.max(64, Math.round(w * 0.25));
    const lfH = Math.max(64, Math.round(h * 0.25));
    [this.layerCanvas, this.suitCanvas, this.finalCanvas].forEach((cvs) => {
      if (cvs.width !== w || cvs.height !== h) {
        cvs.width = w;
        cvs.height = h;
      }
    });
    if (this.lowFreqCanvas.width !== lfW || this.lowFreqCanvas.height !== lfH) {
      this.lowFreqCanvas.width = lfW;
      this.lowFreqCanvas.height = lfH;
    }

    const lfCtx = this.lowFreqCanvas.getContext('2d');
    if (lfCtx) {
      lfCtx.clearRect(0, 0, lfW, lfH);
      lfCtx.filter = 'blur(4px)';
      lfCtx.drawImage(sourceFrame, 0, 0, lfW, lfH);
      lfCtx.filter = 'none';
    }

    const layerCtx = this.layerCanvas.getContext('2d');
    const suitCtx = this.suitCanvas.getContext('2d');
    const finalCtx = this.finalCanvas.getContext('2d');
    if (!layerCtx || !suitCtx || !finalCtx) return;

    finalCtx.clearRect(0, 0, w, h);
    finalCtx.drawImage(sourceFrame, 0, 0, w, h);
    this.buildUndersuit(layerCtx, scan, w, h, this.lowFreqCanvas);
    finalCtx.drawImage(this.layerCanvas, 0, 0);

    suitCtx.clearRect(0, 0, w, h);
    suitCtx.save();
    suitCtx.imageSmoothingEnabled = true;
    suitCtx.imageSmoothingQuality = 'high';
    this.drawSuit(suitCtx, suit, scan, w, h);
    suitCtx.restore();

    if (!this.fusionCanvas) this.fusionCanvas = document.createElement('canvas');
    fuseRoomLighting(suitCtx, this.fusionCanvas, this.lowFreqCanvas, w, h, 0.20);
    finalCtx.drawImage(this.suitCanvas, 0, 0);

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.finalCanvas, 0, 0);
    this.drawChestCoreGlow(ctx, scan, elapsedMs);
    this.drawEyeAndCuffGlow(ctx, scan, elapsedMs);

    if (freezeCache) {
      this.cachedSource = sourceFrame;
      this.cachedScan = scan;
      this.cachedSuit = suit;
      this.cachedWidth = w;
      this.cachedHeight = h;
    } else {
      this.cachedSource = null;
      this.cachedScan = null;
      this.cachedSuit = null;
    }
  }

  /** Clean angular Stark-tech HUD: pure body skeleton + diamond joint ticks + shield-hex core (ZERO circles!). */
  drawIronManHud(ctx: CanvasRenderingContext2D, scan: BodyScanFrame, elapsedMs: number) {
    const { fit, measurements } = scan;
    const w = fit.width;
    const h = fit.height;
    const pulse = 0.72 + 0.28 * Math.sin(elapsedMs * 0.006);

    const links = skeletonLinks(fit);
    ctx.save();
    ctx.strokeStyle = 'rgba(116, 226, 255, 0.68)';
    ctx.shadowColor = 'rgba(88, 216, 255, 0.65)';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    links.forEach(([a, b]) => {
      if (!a.visible && !b.visible) return;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Angular corner brackets around body bounds
    const bx = clamp(fit.bounds.x, 8, w - 40);
    const by = clamp(fit.bounds.y, 8, h - 40);
    const bw = clamp(fit.bounds.w, 24, w - bx - 8);
    const bh = clamp(fit.bounds.h, 24, h - by - 8);
    const corner = Math.min(32, bw * 0.2, bh * 0.2);
    ctx.strokeStyle = 'rgba(255, 218, 132, 0.78)';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 0;
    [
      [bx, by, 1, 1],
      [bx + bw, by, -1, 1],
      [bx, by + bh, 1, -1],
      [bx + bw, by + bh, -1, -1],
    ].forEach(([x, y, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(x + sx * corner, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * corner);
      ctx.stroke();
    });

    // Crisp angular diamond joint markers (NO circular dots/rings!)
    const joints: Array<{ pt: Pt; key?: boolean }> = [
      { pt: fit.eyeMid, key: true },
      { pt: fit.sL, key: true },
      { pt: fit.sR, key: true },
      { pt: fit.hL, key: true },
      { pt: fit.hR, key: true },
      { pt: fit.armLeft.elbow },
      { pt: fit.armLeft.wrist },
      { pt: fit.armRight.elbow },
      { pt: fit.armRight.wrist },
    ];
    if (fit.hasLegs) {
      joints.push(
        { pt: fit.legLeft.knee },
        { pt: fit.legLeft.ankle },
        { pt: fit.legRight.knee },
        { pt: fit.legRight.ankle },
      );
    }
    joints.forEach(({ pt, key }) => {
      if (!pt.visible) return;
      drawDiamond(ctx, pt.x, pt.y, key ? 4.5 : 3.2);
      ctx.fillStyle = key ? '#ffd88a' : '#8ceaff';
      ctx.fill();
      drawDiamond(ctx, pt.x, pt.y, key ? 9 : 6.8);
      ctx.strokeStyle = 'rgba(150, 240, 255, 0.7)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // Shield-hex chest core reticle (ZERO circles!)
    if (scan.facingView !== 'back') {
      const rx = clamp(fit.shoulderWidth * 0.14, 18, 52);
      const ry = rx * 0.88;
      const coreY = fit.shoulderMid.y + fit.torsoHeight * 0.28;
      ctx.strokeStyle = `rgba(160, 238, 255, ${(0.32 + pulse * 0.28).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      drawShieldHex(ctx, fit.shoulderMid.x, coreY, rx, ry);
      ctx.stroke();
    }
    ctx.restore();

    // Live webcam hand-snap model overlay: thumb tip (4) <-> middle fingertip (12) collision line!
    if (scan.handSnapDebug?.handDetected) {
      const { thumbTip, middleTip, collided, ratio } = scan.handSnapDebug;
      const stroke = collided ? '#8dffb8' : ratio <= 0.68 ? '#ffd88a' : '#8ceaff';
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = collided ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(thumbTip.x, thumbTip.y);
      ctx.lineTo(middleTip.x, middleTip.y);
      ctx.stroke();
      [thumbTip, middleTip].forEach((pt) => {
        drawDiamond(ctx, pt.x, pt.y, collided ? 9 : 6.5);
        ctx.fillStyle = stroke;
        ctx.fill();
        drawDiamond(ctx, pt.x, pt.y, collided ? 14 : 10.5);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
      ctx.restore();
    }

    // Compact angular telemetry readout
    const panelX = 20;
    const panelW = 308;
    const panelH = 104;
    const panelY = Math.max(82, h - panelH - 22);
    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 18, 0.82)';
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.strokeStyle = scan.handSnapDebug?.collided
      ? 'rgba(141, 255, 184, 0.85)'
      : 'rgba(255, 210, 120, 0.44)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    const handText = !scan.handModelReady
      ? 'SNAP MODEL · LOADING'
      : scan.handSnapDebug?.collided
        ? 'THUMB + MIDDLE · COLLIDED!'
        : scan.handSnapDebug?.handDetected
          ? `HAND LOCKED · DIST ${scan.handSnapDebug.ratio.toFixed(2)}`
          : 'SHOW HAND · JOIN THUMB + MIDDLE';

    ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#ffdc8e';
    ctx.fillText('MARK LXXXV · ANATOMICAL ARMOR', panelX + 12, panelY + 20);
    ctx.fillStyle = scan.handSnapDebug?.collided ? '#8dffb8' : scan.handPinchArmed ? '#ffd88a' : '#8ceaff';
    ctx.fillText(handText, panelX + 12, panelY + 38);
    ctx.fillStyle = '#e9fbff';
    ctx.fillText(
      `LOCK ${(scan.confidence * 100).toFixed(0)}% · ${measurements.estimatedHeightCm} cm · ${scan.facingView.toUpperCase()}`,
      panelX + 12,
      panelY + 58,
    );
    ctx.fillStyle = 'rgba(140, 234, 255, 0.72)';
    ctx.fillText(`BODY FIT ${measurements.shoulderSpanPx}px`, panelX + 12, panelY + 76);

    const progress = scan.handSnapDebug?.handDetected
      ? clamp((0.95 - scan.handSnapDebug.ratio) / 0.56, 0.08, 1)
      : 0.14;
    ctx.fillStyle = 'rgba(90, 220, 255, 0.18)';
    ctx.fillRect(panelX + 12, panelY + 88, panelW - 24, 3);
    ctx.fillStyle = scan.handSnapDebug?.collided ? '#8dffb8' : scan.handPinchArmed ? '#ffd88a' : '#8ceaff';
    ctx.fillRect(panelX + 12, panelY + 88, (panelW - 24) * progress, 3);
    ctx.restore();
  }

  /** Clean linear & shield-hex scan passes over the snapped frame (ZERO circles!). */
  drawScanPass(
    ctx: CanvasRenderingContext2D,
    scan: BodyScanFrame,
    passIndex: number,
    passCount: number,
    progress01: number,
    elapsedMs: number,
  ) {
    const { fit } = scan;
    const w = fit.width;
    const h = fit.height;
    const p = clamp(progress01, 0, 1);
    const pass = clamp(passIndex, 0, Math.max(0, passCount - 1));

    ctx.save();
    ctx.fillStyle = 'rgba(0, 8, 14, 0.20)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#8ceaff';
    const rasterY = (elapsedMs * 0.12) % h;
    for (let y = rasterY; y < h; y += 5) {
      ctx.fillRect(0, y, w, 1);
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (pass === 3) {
      const rx = p * Math.max(w, h) * 0.45;
      const ry = rx * 0.9;
      ctx.strokeStyle = 'rgba(200, 250, 255, 0.85)';
      ctx.lineWidth = 2.2;
      drawShieldHex(ctx, fit.shoulderMid.x, fit.shoulderMid.y + fit.torsoHeight * 0.2, rx, ry);
      ctx.stroke();
    } else {
      const horizontal = pass % 2 === 0;
      const pos = horizontal ? (pass === 2 ? h - p * h : p * h) : p * w;
      const beam = ctx.createLinearGradient(
        horizontal ? 0 : pos - 70,
        horizontal ? pos - 70 : 0,
        horizontal ? 0 : pos,
        horizontal ? pos : 0,
      );
      beam.addColorStop(0, 'rgba(100, 230, 255, 0)');
      beam.addColorStop(0.84, 'rgba(100, 230, 255, 0.18)');
      beam.addColorStop(1, 'rgba(220, 255, 255, 0.78)');
      ctx.strokeStyle = beam;
      ctx.lineWidth = 56;
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(0, pos);
        ctx.lineTo(w, pos);
      } else {
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, h);
      }
      ctx.stroke();
    }
    ctx.restore();

    if (pass >= 1) {
      const links = skeletonLinks(fit);
      ctx.save();
      ctx.strokeStyle = `rgba(110, 255, 200, ${pass === 1 ? 0.9 : 0.55})`;
      ctx.lineWidth = 2;
      links.forEach(([a, b]) => {
        if (!a.visible && !b.visible) return;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });
      [fit.eyeMid, fit.sL, fit.sR, fit.hL, fit.hR].forEach((pt) => {
        if (!pt.visible) return;
        drawDiamond(ctx, pt.x, pt.y, 4.2);
        ctx.fillStyle = '#e9fff7';
        ctx.fill();
      });
      ctx.restore();
    }

    ctx.save();
    const title = `BODY SCAN ${pass + 1} / ${passCount} · ${SCAN_PASS_LABELS[pass] ?? 'LOCK'}`;
    ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(3, 13, 18, 0.78)';
    const tw = ctx.measureText(title).width + 36;
    ctx.fillRect(w * 0.5 - tw * 0.5, 24, tw, 34);
    ctx.strokeStyle = 'rgba(130, 230, 255, 0.5)';
    ctx.strokeRect(w * 0.5 - tw * 0.5, 24, tw, 34);
    ctx.fillStyle = '#dffbff';
    ctx.fillText(title, w * 0.5, 46);

    const barW = Math.min(w * 0.36, 360);
    const barX = w * 0.5 - barW * 0.5;
    const barY = h - 34;
    ctx.fillStyle = 'rgba(130, 230, 255, 0.18)';
    ctx.fillRect(barX, barY, barW, 4);
    ctx.fillStyle = '#8ceaff';
    ctx.fillRect(barX, barY, barW * ((pass + p) / passCount), 4);
    ctx.restore();
    ctx.restore();
  }

  /** Angular shield-hex snap flash (ZERO circles!). */
  drawSnapFlash(ctx: CanvasRenderingContext2D, scan: BodyScanFrame, progress01: number) {
    const { fit } = scan;
    const w = fit.width;
    const h = fit.height;
    const p = smoother(progress01);
    ctx.save();
    ctx.fillStyle = `rgba(210, 250, 255, ${0.42 * (1 - p)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = `rgba(255, 236, 180, ${0.8 * (1 - p)})`;
    ctx.lineWidth = 2;
    const cx = fit.shoulderMid.x;
    const cy = fit.eyeMid.y;
    const r = 40 + p * Math.max(w, h) * 0.55;
    drawShieldHex(ctx, cx, cy, r, r * 0.9);
    ctx.stroke();
    ctx.restore();
  }
}
