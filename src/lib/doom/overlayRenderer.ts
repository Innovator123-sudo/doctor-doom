import type { BodyScanFrame } from './bodyTracker';
import { forgeRealisticCosplayMask, type ForgedDoomCostume, type RealCosplayAssets } from './costumeForger';
import type { BodyClothMeasurements, DoomBodyFit, Pt } from '@/lib/doom/bodyFit';
import { clamp } from '@/lib/utils';
import { getShadedPiece, drawJointAO, fuseRoomLighting } from './shading';

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mid(a: { x: number; y: number }, b: { x: number; y: number }) {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}

function smoother(t: number) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

// Normalised eye-hole line & horizontal centre inside the 460 × 560 hood/mask plate.
const MASK_EYE_X = 0.5;
const MASK_EYE_Y = 0.48;

function drawLimbSprite(
  ctx: CanvasRenderingContext2D,
  sprite: CanvasImageSource,
  a: Pt,
  b: Pt,
  thickness: number,
  stretch = 1.14,
  flipX = false,
) {
  const len = dist(a, b);
  if (len < 10) return;
  const center = mid(a, b);
  const angle = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI * 0.5;
  const h = len * stretch;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(angle);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -thickness * 0.5, -h * 0.5, thickness, h);
  ctx.restore();
}

/**
 * Draws real studio-photographed articulated arm armor / gauntlets anchored directly by shoulder/elbow/wrist joints.
 */
function drawArmPhotoPiece(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLImageElement,
  jointA: Pt,
  jointB: Pt,
  thickness: number,
  topOverhangFrac: number,
  botOverhangFrac: number,
  flipX: boolean,
  lightBiasX = 0,
) {
  const len = dist(jointA, jointB);
  if (len < 12) return;
  const angle = Math.atan2(jointB.y - jointA.y, jointB.x - jointA.x) - Math.PI * 0.5;
  const totalH = len * (1 + topOverhangFrac + botOverhangFrac);
  const effW = clamp(totalH * 0.48, thickness * 0.72, thickness * 1.18);
  const shaded = getShadedPiece(sprite, lightBiasX, true);
  ctx.save();
  ctx.translate(jointA.x, jointA.y);
  ctx.rotate(angle);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(shaded, -effW * 0.5, -len * topOverhangFrac, effW, totalH);
  ctx.restore();
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
}

/** Draws heavy antique forged angular gold cloak chain links connecting twin clasps (no circles). */
function drawGoldChainLinks(
  ctx: CanvasRenderingContext2D,
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  sw: number,
) {
  const sag = sw * 0.14;
  const ctrl = { x: (p0.x + p1.x) * 0.5, y: Math.max(p0.y, p1.y) + sag };
  const steps = Math.max(10, Math.round(dist(p0, p1) / 14));
  const linkRx = clamp(sw * 0.024, 3.5, 8);
  const linkRy = linkRx * 0.52;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.68)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const it = 1 - t;
    const x = it * it * p0.x + 2 * it * t * ctrl.x + t * t * p1.x;
    const y = it * it * p0.y + 2 * it * t * ctrl.y + t * t * p1.y;
    const dx = 2 * it * (ctrl.x - p0.x) + 2 * t * (p1.x - ctrl.x);
    const dy = 2 * it * (ctrl.y - p0.y) + 2 * t * (p1.y - ctrl.y);
    const ang = Math.atan2(dy, dx) + (i % 2 === 0 ? 0.16 : -0.16);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.strokeStyle = i % 2 === 0 ? '#d8b25a' : '#9c7526';
    ctx.lineWidth = Math.max(1.8, linkRx * 0.40);
    ctx.strokeRect(-linkRx, -linkRy, linkRx * 2, linkRy * 2);
    ctx.fillStyle = 'rgba(255, 245, 200, 0.42)';
    ctx.fillRect(-linkRx * 0.65, -linkRy * 0.65, linkRx * 0.7, linkRy * 0.35);
    ctx.restore();
  }
  ctx.restore();
}

export class DoomOverlayRenderer {
  private layerCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private lowFreqCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private suitCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private coverCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private fusionCanvas: HTMLCanvasElement | null = null;
  private curtainCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private grainTile: HTMLCanvasElement | null = null;
  private customMaskCanvas: HTMLCanvasElement | null = null;
  private customMaskKey = '';
  private cachedComposite: HTMLCanvasElement | null = null;
  private cachedSourceFrame: HTMLCanvasElement | null = null;
  private cachedScan: BodyScanFrame | null = null;
  private cachedCostume: ForgedDoomCostume | null = null;
  private cachedAssets: RealCosplayAssets | null | undefined;
  private cachedWidth = 0;
  private cachedHeight = 0;
  private prevShoulderX: number | null = null;
  private prevShoulderY: number | null = null;
  private clothSway = 0;
  private clothLift = 0;

  resetClothInertia() {
    this.prevShoulderX = null;
    this.prevShoulderY = null;
    this.clothSway = 0;
    this.clothLift = 0;
    this.cachedComposite = null;
  }

  private getCustomMask(fit: DoomBodyFit, lightBiasX: number, roomWarmth: number): HTMLCanvasElement {
    const yawBucket = Math.round(fit.faceYaw * 12);
    const aspectBucket = Math.round((fit.faceH / Math.max(1, fit.faceW)) * 10);
    const lightBucket = Math.round(lightBiasX * 5);
    const warmBucket = Math.round(roomWarmth * 6);
    const key = `${yawBucket}_${aspectBucket}_${lightBucket}_${warmBucket}`;
    if (!this.customMaskCanvas || this.customMaskKey !== key) {
      this.customMaskKey = key;
      this.customMaskCanvas = forgeRealisticCosplayMask({
        faceW: fit.faceW,
        faceH: fit.faceH,
        eyeDist: fit.eyeDist,
        faceYaw: fit.faceYaw,
        lightBiasX,
        roomWarmth,
      });
    }
    return this.customMaskCanvas;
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
        let seed = 1337;
        for (let i = 0; i < img.data.length; i += 4) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          const v = 128 + ((seed & 31) - 16);
          img.data[i] = v;
          img.data[i + 1] = v;
          img.data[i + 2] = v;
          img.data[i + 3] = 28;
        }
        tCtx.putImageData(img, 0, 0);
      }
      this.grainTile = tile;
    }
    return ctx.createPattern(this.grainTile, 'repeat');
  }

  /**
   * Live camera scan HUD: renders body silhouette contour, laser sweep, tracked skeleton,
   * and body/cloth measurement callouts directly over the live camera feed.
   */
  drawBodyScanHud(ctx: CanvasRenderingContext2D, scan: BodyScanFrame, elapsedMs: number) {
    const { fit, measurements } = scan;
    const { width: w, height: h } = fit;
    const sweep = 0.5 - 0.45 * Math.cos(elapsedMs * 0.0038);
    const beamY = sweep * h;

    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.drawImage(scan.contourCanvas, 0, 0, w, h);

    const beamGrad = ctx.createLinearGradient(0, beamY - 48, 0, beamY + 12);
    beamGrad.addColorStop(0, 'rgba(69, 255, 150, 0)');
    beamGrad.addColorStop(0.84, 'rgba(69, 255, 150, 0.25)');
    beamGrad.addColorStop(1, 'rgba(180, 255, 214, 0.85)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, beamY - 48, w, 60);

    ctx.strokeStyle = '#9effc8';
    ctx.shadowColor = '#45ff96';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, beamY);
    ctx.lineTo(w, beamY);
    ctx.stroke();
    ctx.restore();

    const links: [Pt, Pt][] = [
      [fit.sL, fit.sR],
      [fit.sL, fit.hL],
      [fit.sR, fit.hR],
      [fit.hL, fit.hR],
      [fit.armLeft.shoulder, fit.armLeft.elbow],
      [fit.armLeft.elbow, fit.armLeft.wrist],
      [fit.armRight.shoulder, fit.armRight.elbow],
      [fit.armRight.elbow, fit.armRight.wrist],
      [fit.eyeL, fit.eyeR],
    ];
    if (fit.hasLegs) {
      links.push(
        [fit.legLeft.hip, fit.legLeft.knee],
        [fit.legLeft.knee, fit.legLeft.ankle],
        [fit.legRight.hip, fit.legRight.knee],
        [fit.legRight.knee, fit.legRight.ankle],
      );
    }

    ctx.save();
    ctx.strokeStyle = 'rgba(69, 255, 150, 0.8)';
    ctx.shadowColor = 'rgba(69, 255, 150, 0.65)';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 1.9;
    ctx.setLineDash([5, 4]);
    links.forEach(([a, b]) => {
      if (!a.visible && !b.visible) return;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    ctx.save();
    ctx.translate(fit.eyeMid.x, fit.eyeMid.y);
    ctx.rotate(fit.headRoll);
    ctx.strokeStyle = 'rgba(232, 199, 123, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-fit.faceW * 0.55, -fit.faceH * 0.52, fit.faceW * 1.1, fit.faceH * 1.04);
    ctx.restore();

    [fit.eyeL, fit.eyeR, fit.nose, fit.sL, fit.sR, fit.armLeft.elbow, fit.armRight.elbow, fit.armLeft.wrist, fit.armRight.wrist, fit.hL, fit.hR].forEach(
      (pt) => {
        if (!pt.visible) return;
        drawDiamond(ctx, pt.x, pt.y, 4.2);
        ctx.fillStyle = '#e8c77b';
        ctx.fill();
        drawDiamond(ctx, pt.x, pt.y, 8.2);
        ctx.strokeStyle = '#45ff96';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      },
    );

    // Live webcam hand-snap model overlay: thumb tip (4) <-> middle fingertip (12) collision line!
    if (scan.handSnapDebug?.handDetected) {
      const { thumbTip, middleTip, collided, ratio } = scan.handSnapDebug;
      const stroke = collided ? '#8dffb8' : ratio <= 0.68 ? '#e8c77b' : '#45ff96';
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = collided ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(thumbTip.x, thumbTip.y);
      ctx.lineTo(middleTip.x, middleTip.y);
      ctx.stroke();
      [thumbTip, middleTip].forEach((pt) => {
        drawDiamond(ctx, pt.x, pt.y, collided ? 8.5 : 6);
        ctx.fillStyle = stroke;
        ctx.fill();
        drawDiamond(ctx, pt.x, pt.y, collided ? 13 : 10);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
      ctx.restore();
    }

    // Latverian visor telemetry readout (bottom-left of 16:9 frame, clear of top & center HUD buttons)
    const panelX = 20;
    const panelY = Math.max(82, h - 116);
    ctx.fillStyle = 'rgba(2, 16, 9, 0.80)';
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, 266, 94, 8);
    ctx.fill();
    ctx.strokeStyle = scan.handSnapDebug?.collided
      ? 'rgba(141, 255, 184, 0.85)'
      : 'rgba(101, 255, 168, 0.44)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = scan.handSnapDebug?.collided ? '#9effc8' : scan.personFound ? '#6dffae' : '#e8c77b';
    ctx.fillText(
      !scan.handModelReady
        ? 'SNAP MODEL · LOADING…'
        : scan.handSnapDebug?.collided
          ? 'THUMB + MIDDLE · COLLIDED!'
          : scan.handSnapDebug?.handDetected
            ? `HAND LIVE · DIST ${scan.handSnapDebug.ratio.toFixed(2)}`
            : `DOOM VISOR · ${scan.personFound ? 'JOIN THUMB+MID' : 'CALIBRATING'}`,
      panelX + 12,
      panelY + 21,
    );
    ctx.fillStyle = '#e6fff0';
    ctx.fillText(`HEIGHT EST: ~${measurements.estimatedHeightCm} cm (${measurements.heightCoveragePct}%)`, panelX + 12, panelY + 40);
    ctx.fillText(
      `FACE / SHD: ${measurements.faceWidthPx}×${measurements.faceHeightPx} · ${measurements.shoulderSpanPx}px`,
      panelX + 12,
      panelY + 58,
    );
    ctx.fillText('CLOTH SCAN:', panelX + 12, panelY + 77);
    ctx.fillStyle = measurements.upperClothHex;
    ctx.fillRect(panelX + 104, panelY + 67, 16, 13);
    ctx.fillStyle = measurements.lowerClothHex;
    ctx.fillRect(panelX + 126, panelY + 67, 16, 13);
    ctx.strokeStyle = 'rgba(232, 199, 123, 0.78)';
    ctx.strokeRect(panelX + 104, panelY + 67, 16, 13);
    ctx.strokeRect(panelX + 126, panelY + 67, 16, 13);
    ctx.restore();
  }

  private drawEyeSocketShadows(ctx: CanvasRenderingContext2D, fit: DoomBodyFit) {
    [fit.eyeL, fit.eyeR].forEach((eyePt) => {
      ctx.save();
      ctx.translate(eyePt.x, eyePt.y);
      ctx.rotate(fit.headRoll);
      const rx = Math.max(fit.faceW * 0.22, fit.eyeDist * 0.44);
      const ry = rx * 0.56;
      const eyeShadow = ctx.createLinearGradient(0, -ry, 0, ry);
      eyeShadow.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
      eyeShadow.addColorStop(0.5, 'rgba(0, 0, 0, 0.42)');
      eyeShadow.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
      ctx.fillStyle = eyeShadow;
      ctx.beginPath();
      ctx.moveTo(-rx, 0);
      ctx.lineTo(-rx * 0.45, -ry);
      ctx.lineTo(rx * 0.45, -ry);
      ctx.lineTo(rx, 0);
      ctx.lineTo(rx * 0.45, ry);
      ctx.lineTo(-rx * 0.45, ry);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  /**
   * Composites realistic 3D Doctor Doom cosplay onto the wearer's snapped body:
   * - Masks & hides the user's underlying casual clothes (shirt text, hoodies, bare neck) inside the segmented person contour
   * - Layers studio-photographed heavy wool cape/tunic/clasps/belt + brushed titanium arm gauntlets + 3D PBR hood/mask/greaves
   * - Aligns transparent beveled eye cutouts directly to the wearer's real shadowed eyes
   * - Matches room exposure, lighting angle, and camera sensor grain so the suit reads as real wearable cosplay
   */
  drawDoomSuitComposite(
    ctx: CanvasRenderingContext2D,
    sourceFrame: HTMLCanvasElement,
    scan: BodyScanFrame,
    costume: ForgedDoomCostume,
    elapsedMs: number,
    realAssets?: RealCosplayAssets | null,
    freezeCache = false,
  ) {
    const { fit, measurements, maskCanvas } = scan;
    const { width: w, height: h, sL, sR, shoulderMid, shoulderWidth: sw, torsoHeight: th, shoulderRoll } = fit;
    if (!this.layerCanvas || !this.lowFreqCanvas || !this.suitCanvas) return;

    // The storm/reveal stages hold a single snapped frame and scan, so the suit composite
    // is static apart from the gauntlet pulse. Reuse it when freezeCache is true.
    if (
      freezeCache &&
      this.cachedComposite === this.suitCanvas &&
      this.cachedSourceFrame === sourceFrame &&
      this.cachedScan === scan &&
      this.cachedCostume === costume &&
      this.cachedAssets === realAssets &&
      this.cachedWidth === w &&
      this.cachedHeight === h
    ) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(sourceFrame, 0, 0, w, h);
      if (this.coverCanvas) ctx.drawImage(this.coverCanvas, 0, 0);
      if (!scan.facingAway) this.drawEyeSocketShadows(ctx, fit);
      ctx.drawImage(this.suitCanvas, 0, 0);
      this.drawArcaneGauntletGlow(ctx, fit, elapsedMs);
      return;
    }

    const lfW = Math.max(64, Math.round(w * 0.25));
    const lfH = Math.max(64, Math.round(h * 0.25));
    [this.layerCanvas, this.suitCanvas, this.coverCanvas].forEach((cvs) => {
      if (cvs && (cvs.width !== w || cvs.height !== h)) {
        cvs.width = w;
        cvs.height = h;
      }
    });
    if (this.lowFreqCanvas.width !== lfW || this.lowFreqCanvas.height !== lfH) {
      this.lowFreqCanvas.width = lfW;
      this.lowFreqCanvas.height = lfH;
    }

    // Track smooth cloth sway & jump bounce inertia from shoulder movement (real wearable cloth feel)
    if (this.prevShoulderX !== null && this.prevShoulderY !== null) {
      const dx = shoulderMid.x - this.prevShoulderX;
      const dy = shoulderMid.y - this.prevShoulderY;
      if (Math.hypot(dx, dy) < w * 0.25) {
        const targetSway = clamp(-dx * 0.0045, -0.14, 0.14);
        const targetLift = clamp(-dy * 0.36, -18, 18);
        this.clothSway = this.clothSway * 0.72 + targetSway * 0.28;
        this.clothLift = this.clothLift * 0.72 + targetLift * 0.28;
      } else {
        this.clothSway *= 0.5;
        this.clothLift *= 0.5;
      }
    }
    this.prevShoulderX = shoulderMid.x;
    this.prevShoulderY = shoulderMid.y;

    // Build fast 1/4-res blurred body shading map (smooth 60fps tracking, removes T-shirt prints)
    const lfCtx = this.lowFreqCanvas.getContext('2d');
    if (lfCtx) {
      lfCtx.clearRect(0, 0, lfW, lfH);
      lfCtx.filter = 'blur(4px)';
      lfCtx.drawImage(sourceFrame, 0, 0, lfW, lfH);
      lfCtx.filter = 'none';
    }

    // 0. Draw original snapped photo + hide user's clothing cleanly below chin inside segmented body mask
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(sourceFrame, 0, 0, w, h);

    const chinY = fit.eyeMid.y + fit.faceH * 0.36;
    const coverCanvas = this.coverCanvas;
    const lCtxCover = coverCanvas?.getContext('2d');
    if (lCtxCover && coverCanvas) {
      lCtxCover.clearRect(0, 0, w, h);
      // Dark shadowed Latverian undersuit base (conceals casual clothes/prints under armor & cape edge slivers)
      const clothFade = lCtxCover.createLinearGradient(0, chinY - 12, 0, chinY + 34);
      clothFade.addColorStop(0, 'rgba(6, 20, 12, 0)');
      clothFade.addColorStop(0.55, 'rgba(6, 20, 12, 0.82)');
      clothFade.addColorStop(1, '#07170e');
      lCtxCover.fillStyle = clothFade;
      lCtxCover.fillRect(0, Math.max(0, chinY - 14), w, h);

      lCtxCover.save();
      lCtxCover.globalCompositeOperation = 'soft-light';
      lCtxCover.globalAlpha = 0.35;
      lCtxCover.drawImage(this.lowFreqCanvas, 0, 0, w, h);
      lCtxCover.restore();

      lCtxCover.globalCompositeOperation = 'destination-in';
      lCtxCover.drawImage(maskCanvas, 0, 0, w, h);
      lCtxCover.globalCompositeOperation = 'source-over';
      ctx.drawImage(coverCanvas, 0, 0);
    }

    // Deepen eye-socket shadow slightly like cosplay eye-black so real eyes glint cleanly through mask slits
    if (!scan.facingAway) this.drawEyeSocketShadows(ctx, fit);

    const sCtx = this.suitCanvas.getContext('2d');
    if (!sCtx) return;
    sCtx.clearRect(0, 0, w, h);

    sCtx.save();
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';

    if (scan.facingAway) {
      this.drawDoomBack(sCtx, scan, costume, realAssets ?? null, w, h);
    } else if (realAssets) {
      const isSide = (scan.facingView === 'left' || scan.facingView === 'right') && Math.abs(fit.bodyYaw) > 0.56;
      const flipSide = isSide && scan.facingView === 'right';
      // 1. Studio-Photographed Articulated Titanium Thighs, Knees, Shins & Boots (strictly when full legs are visible!)
      if (fit.hasLegs) {
        const gLegUpper = clamp(sw * 0.36, 36, 150);
        const gLegLower = clamp(sw * 0.34, 34, 140);
        const legsConfig = [
          { leg: fit.legLeft, flipX: false },
          { leg: fit.legRight, flipX: true },
        ];
        legsConfig.forEach(({ leg, flipX }) => {
          drawArmPhotoPiece(sCtx, realAssets.legUpper, leg.hip, leg.knee, gLegUpper, 0.14, 0.24, flipX, measurements.lightBiasX);
          drawArmPhotoPiece(sCtx, realAssets.legLower, leg.knee, leg.ankle, gLegLower, 0.20, 0.30, flipX, measurements.lightBiasX);
        });
      }

      // 2. Studio-Photographed Green Wool Cloak, Tunic (switches to anatomical side profile when turning sideways!)
      const activeTorso = isSide ? realAssets.torsoSide : realAssets.torsoCape;
      const torsoDrawW = isSide
        ? Math.max(sw * 1.18, fit.hipWidth * 1.24)
        : Math.max(sw / 0.62, fit.hipWidth * 1.56, sw * 1.54);
      const torsoDrawH = clamp(th * 2.48, torsoDrawW * 1.22, torsoDrawW * (isSide ? 1.82 : 1.48));
      const torsoOffsetY = -torsoDrawH * 0.16 + this.clothLift * 0.45;
      const capeAngle = shoulderRoll + this.clothSway * 0.7;

      const hoodScaleRaw = Math.max(
        fit.eyeDist / (0.21465 * 460),
        ((fit.faceW * 0.92) / (0.4982 * 460)),
      );
      const hoodScale = clamp(Math.min(hoodScaleRaw, (sw * 1.18) / 460), 0.20, 2.3);
      const hoodBotYEst = fit.eyeMid.y + 0.34 * 560 * hoodScale;
      const collarOpeningY = shoulderMid.y - torsoDrawH * 0.04;

      const lCtx = this.layerCanvas.getContext('2d');
      if (lCtx) {
        lCtx.clearRect(0, 0, w, h);
        lCtx.save();
        lCtx.translate(shoulderMid.x, shoulderMid.y);
        lCtx.rotate(capeAngle);
        if (flipSide) lCtx.scale(-1, 1);
        lCtx.drawImage(activeTorso, -torsoDrawW * 0.5, torsoOffsetY, torsoDrawW, torsoDrawH);

        // Apply gentle directional room lighting gradient across the wool cape (no texture bleed)
        const dirGrad = lCtx.createLinearGradient(
          -torsoDrawW * 0.5,
          torsoOffsetY,
          torsoDrawW * 0.5,
          torsoOffsetY + torsoDrawH * 0.6,
        );
        if (measurements.lightBiasX < 0) {
          dirGrad.addColorStop(0, 'rgba(255, 250, 236, 0.10)');
          dirGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
          dirGrad.addColorStop(1, 'rgba(2, 10, 5, 0.24)');
        } else {
          dirGrad.addColorStop(0, 'rgba(2, 10, 5, 0.24)');
          dirGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
          dirGrad.addColorStop(1, 'rgba(255, 250, 236, 0.10)');
        }
        lCtx.globalCompositeOperation = 'source-atop';
        lCtx.fillStyle = dirGrad;
        lCtx.fillRect(-torsoDrawW * 0.5, torsoOffsetY, torsoDrawW, torsoDrawH);
        lCtx.restore();
        sCtx.drawImage(this.layerCanvas, 0, 0);
      } else {
        sCtx.save();
        sCtx.translate(shoulderMid.x, shoulderMid.y);
        sCtx.rotate(capeAngle);
        if (flipSide) sCtx.scale(-1, 1);
        sCtx.drawImage(activeTorso, -torsoDrawW * 0.5, torsoOffsetY, torsoDrawW, torsoDrawH);
        sCtx.restore();
      }

      // Sculpted folded wool neck cowl tucking into hollow collar cleanly above brass clasps
      if (collarOpeningY > hoodBotYEst - 10) {
        sCtx.save();
        const cowlW = clamp(fit.faceW * 1.18, sw * 0.42, torsoDrawW * 0.44);
        const cowlTopY = hoodBotYEst - 28;
        const cowlBotY = collarOpeningY + 18;
        const cowlH = Math.max(40, cowlBotY - cowlTopY);
        const cowlX = (fit.eyeMid.x + shoulderMid.x) * 0.5;
        sCtx.translate(cowlX, cowlTopY + cowlH * 0.5);
        sCtx.rotate((fit.headRoll + capeAngle) * 0.5);
        sCtx.drawImage(realAssets.neckCowl, -cowlW * 0.5, -cowlH * 0.5, cowlW, cowlH);
        sCtx.restore();
      }

      // 3. Full Articulated Brushed Titanium Arms & Gauntlets auto-scaled to real arm + hand span
      const shVecX = (sR.x - sL.x) / Math.max(1, sw);
      const shVecY = (sR.y - sL.y) / Math.max(1, sw);
      const armOutShift = sw * 0.05;
      const baseUpperW = clamp(sw * 0.40, 42, 220);
      const armsConfig = [
        { arm: fit.armLeft, flipX: false, outSign: -1 },
        { arm: fit.armRight, flipX: true, outSign: 1 },
      ];
      sCtx.save();
      sCtx.shadowColor = 'rgba(0, 0, 0, 0.62)';
      sCtx.shadowBlur = 12;
      armsConfig.forEach(({ arm, flipX, outSign }) => {
        const sh = {
          ...arm.shoulder,
          x: arm.shoulder.x + shVecX * armOutShift * outSign,
          y: arm.shoulder.y + shVecY * armOutShift * outSign,
        };
        const elbowVisible = arm.elbow.visible && arm.elbow.y < h * 1.06;
        const wristVisible = arm.wrist.visible && arm.wrist.y < h * 1.06;
        // If lower arm is off-camera or folded tightly inward onto chest, hang upper arm cleanly outside torso
        const tuckedInward =
          elbowVisible && Math.abs(arm.elbow.x - shoulderMid.x) < sw * 0.26 && arm.elbow.y > sh.y + sw * 0.1;
        const elbowTarget =
          elbowVisible && !tuckedInward
            ? arm.elbow
            : { x: sh.x + outSign * sw * 0.12, y: sh.y + th * 0.50, visible: arm.shoulder.visible };

        const upperLen = Math.max(20, dist(sh, elbowTarget));
        const armUpperW = clamp(Math.max(baseUpperW, upperLen * 0.50), 42, 250);

        if (arm.shoulder.visible || elbowVisible) {
          drawArmPhotoPiece(sCtx, realAssets.armUpper, sh, elbowTarget, armUpperW, 0.18, 0.18, flipX, measurements.lightBiasX);
        }
        if ((elbowVisible || wristVisible) && !tuckedInward) {
          const foreLen = Math.max(24, dist(elbowTarget, arm.wrist));
          const targetHandLen = Math.max(arm.handLength * 1.18, foreLen * 0.62);
          const botOverhang = clamp(targetHandLen / foreLen, 0.56, 1.48);
          const armForearmW = clamp(Math.max(sw * 0.36, foreLen * 0.52, arm.handSpan * 1.06), 42, 280);
          const aimPt = arm.handTip.visible
            ? {
                x: arm.wrist.x + (arm.handTip.x - arm.wrist.x) * 0.45,
                y: arm.wrist.y + (arm.handTip.y - arm.wrist.y) * 0.45,
                visible: true,
              }
            : arm.wrist;
          drawArmPhotoPiece(sCtx, realAssets.armForearm, elbowTarget, aimPt, armForearmW, 0.14, botOverhang, flipX, measurements.lightBiasX);
        }
      });
      sCtx.restore();

      // Grounding contact shadow pools at shoulder cowl and beneath hood
      drawJointAO(
        sCtx,
        [
          { x: sL.x, y: sL.y + sw * 0.04, r: sw * 0.18, angle: shoulderRoll },
          { x: sR.x, y: sR.y + sw * 0.04, r: sw * 0.18, angle: shoulderRoll },
          { x: fit.eyeMid.x, y: fit.eyeMid.y + fit.faceH * 0.52, r: fit.faceW * 0.62, angle: fit.headRoll },
        ],
        0.34,
      );

      // 4. Sleek 3D Emerald Wool Hood & Forged Titanium Mask (switches to side profile on turn!)
      const activeHood = isSide ? realAssets.hoodMaskSide : realAssets.hoodMask;
      const yawShrink = isSide ? 1.0 : 1 - Math.abs(fit.faceYaw) * 0.14;
      const pitchShrink = 1 - Math.abs(fit.facePitch) * 0.12;
      const hoodDrawW = 460 * hoodScale * yawShrink;
      const hoodDrawH = 560 * hoodScale * pitchShrink;
      const maskOffsetX = -MASK_EYE_X * hoodDrawW;
      const maskOffsetY = -MASK_EYE_Y * hoodDrawH;
      const eyeAnchorX = fit.eyeMid.x + fit.faceYaw * fit.faceW * 0.06;
      const eyeAnchorY = fit.eyeMid.y + fit.facePitch * fit.faceH * 0.04 + this.clothLift * 0.04;

      if (lCtx) {
        lCtx.clearRect(0, 0, w, h);
        lCtx.save();
        lCtx.translate(eyeAnchorX, eyeAnchorY);
        lCtx.rotate(fit.headRoll);
        if (flipSide) lCtx.scale(-1, 1);
        lCtx.drawImage(activeHood, maskOffsetX, maskOffsetY, hoodDrawW, hoodDrawH);

        // Directional room key light + yaw side-cheek depth shadow
        const effectiveLight = clamp(measurements.lightBiasX - fit.faceYaw * 0.45, -1, 1);
        const mGrad = lCtx.createLinearGradient(-hoodDrawW * 0.4, 0, hoodDrawW * 0.4, 0);
        if (effectiveLight < 0) {
          mGrad.addColorStop(0, 'rgba(255, 248, 236, 0.13)');
          mGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
          mGrad.addColorStop(1, 'rgba(2, 10, 6, 0.30)');
        } else {
          mGrad.addColorStop(0, 'rgba(2, 10, 6, 0.30)');
          mGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
          mGrad.addColorStop(1, 'rgba(255, 248, 236, 0.13)');
        }
        lCtx.globalCompositeOperation = 'source-atop';
        lCtx.fillStyle = mGrad;
        lCtx.fillRect(maskOffsetX, maskOffsetY, hoodDrawW, hoodDrawH);
        lCtx.restore();

        sCtx.save();
        sCtx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        sCtx.shadowBlur = 16;
        sCtx.shadowOffsetY = 6;
        sCtx.drawImage(this.layerCanvas, 0, 0);
        sCtx.restore();
      } else {
        sCtx.save();
        sCtx.translate(eyeAnchorX, eyeAnchorY);
        sCtx.rotate(fit.headRoll);
        if (flipSide) sCtx.scale(-1, 1);
        sCtx.drawImage(activeHood, maskOffsetX, maskOffsetY, hoodDrawW, hoodDrawH);
        sCtx.restore();
      }

      this.applyRoomCalibration(sCtx, measurements, w, h);
    } else {
      // Fallback procedural layer when PNG assets are still preloading
      sCtx.save();
      const cloakW = sw * 2.04;
      const cloakH = Math.max(th * 1.7, h - shoulderMid.y + sw * 0.2);
      sCtx.translate(shoulderMid.x, shoulderMid.y - sw * 0.14);
      sCtx.rotate(shoulderRoll);
      sCtx.drawImage(costume.cloakBack, -cloakW * 0.5, 0, cloakW, cloakH);
      sCtx.restore();

      if (fit.hasLegs) {
        const gThigh = sw * 0.28;
        const gShin = sw * 0.25;
        drawLimbSprite(sCtx, costume.legGreave, fit.legLeft.hip, fit.legLeft.knee, gThigh, 1.1);
        drawLimbSprite(sCtx, costume.legGreave, fit.legLeft.knee, fit.legLeft.ankle, gShin, 1.14);
        drawLimbSprite(sCtx, costume.legGreave, fit.legRight.hip, fit.legRight.knee, gThigh, 1.1);
        drawLimbSprite(sCtx, costume.legGreave, fit.legRight.knee, fit.legRight.ankle, gShin, 1.14);
      }

      const lCtx = this.layerCanvas.getContext('2d');
      if (lCtx) {
        lCtx.clearRect(0, 0, w, h);
        lCtx.save();
        const tunicW = Math.max(sw * 1.54, fit.hipWidth * 1.62);
        const tunicH = th * 1.42;
        lCtx.translate(shoulderMid.x, shoulderMid.y - sw * 0.14);
        lCtx.rotate(shoulderRoll);
        lCtx.drawImage(costume.tunicTorso, -tunicW * 0.5, 0, tunicW, tunicH);
        const beltW = Math.max(sw * 1.18, fit.hipWidth * 1.26);
        const beltH = Math.max(24, th * 0.24);
        lCtx.drawImage(costume.leatherBelt, -beltW * 0.5, th * 0.68 - beltH * 0.2, beltW, beltH);
        lCtx.restore();

        lCtx.save();
        lCtx.globalCompositeOperation = 'soft-light';
        lCtx.globalAlpha = 0.55;
        lCtx.drawImage(this.lowFreqCanvas, 0, 0, w, h);
        lCtx.restore();

        lCtx.globalCompositeOperation = 'destination-in';
        lCtx.drawImage(maskCanvas, 0, 0, w, h);
        lCtx.globalCompositeOperation = 'source-over';
        sCtx.drawImage(this.layerCanvas, 0, 0);
      }

      const upperW = sw * 0.29;
      const forearmW = sw * 0.26;
      [fit.armLeft, fit.armRight].forEach((arm) => {
        if (arm.shoulder.visible || arm.elbow.visible) {
          drawLimbSprite(sCtx, costume.armSegment, arm.shoulder, arm.elbow, upperW, 1.12);
        }
        if (arm.elbow.visible || arm.wrist.visible) {
          drawLimbSprite(sCtx, costume.forearmGauntlet, arm.elbow, arm.wrist, forearmW, 1.18);
        }
      });

      const pauldronW = sw * 0.42;
      const pauldronH = sw * 0.36;
      [
        { pt: sL, dir: -1 },
        { pt: sR, dir: 1 },
      ].forEach(({ pt, dir }) => {
        sCtx.save();
        sCtx.translate(pt.x + dir * sw * 0.04, pt.y + sw * 0.02);
        sCtx.rotate(shoulderRoll + dir * 0.22);
        sCtx.drawImage(costume.shoulderPauldron, -pauldronW * 0.5, -pauldronH * 0.36, pauldronW, pauldronH);
        sCtx.restore();
      });

      sCtx.save();
      const collarW = sw * 1.66;
      const collarH = sw * 0.64;
      const neckBridgeY = Math.min(shoulderMid.y - sw * 0.22, fit.eyeMid.y + fit.faceH * 0.42);
      sCtx.translate(shoulderMid.x, neckBridgeY);
      sCtx.rotate(shoulderRoll);
      sCtx.drawImage(costume.shoulderCollar, -collarW * 0.5, 0, collarW, collarH);
      sCtx.restore();

      const customMask = this.getCustomMask(fit, measurements.lightBiasX, measurements.ambientWarmth);
      const eyeScale = fit.eyeDist / 78;
      const widthScale = fit.faceW / 168;
      const maskScale = clamp(Math.max(widthScale, eyeScale), 0.26, 2.2);
      const drawW = 360 * maskScale;
      const distEyeToCollar = Math.max(fit.faceH * 0.72, neckBridgeY + collarH * 0.34 - fit.eyeMid.y);
      const drawH = Math.max(440 * maskScale, distEyeToCollar * 2.02);

      sCtx.save();
      sCtx.translate(fit.eyeMid.x, fit.eyeMid.y);
      sCtx.rotate(fit.headRoll);
      sCtx.drawImage(customMask, -drawW * 0.5, -drawH * 0.50, drawW, drawH);
      sCtx.restore();

      const clL = { x: sL.x + (shoulderMid.x - sL.x) * 0.20, y: neckBridgeY + collarH * 0.30 };
      const clR = { x: sR.x + (shoulderMid.x - sR.x) * 0.20, y: neckBridgeY + collarH * 0.30 };
      drawGoldChainLinks(sCtx, clL, clR, sw);
      const claspSize = clamp(sw * 0.24, 26, 84);
      sCtx.drawImage(costume.goldClasp, clL.x - claspSize * 0.5, clL.y - claspSize * 0.5, claspSize, claspSize);
      sCtx.drawImage(costume.goldClasp, clR.x - claspSize * 0.5, clR.y - claspSize * 0.5, claspSize, claspSize);
    }

    sCtx.restore(); // reset filter

    // Match room exposure + fuse real room lighting so Doom armor sits inside the webcam scene
    if (!this.fusionCanvas) this.fusionCanvas = document.createElement('canvas');
    fuseRoomLighting(sCtx, this.fusionCanvas, this.lowFreqCanvas, w, h, 0.22);

    const pattern = this.getGrainPattern(sCtx);
    if (pattern) {
      sCtx.save();
      sCtx.globalCompositeOperation = 'source-atop';
      sCtx.fillStyle = pattern;
      sCtx.fillRect(0, 0, w, h);
      sCtx.restore();
    }
    {
      const shift = clamp(fit.bodyYaw * 0.35 + measurements.lightBiasX * 0.25, -0.5, 0.5);
      const bandX = w * (0.48 - shift * 0.40);
      const specSweep = sCtx.createLinearGradient(bandX - w * 0.16, 0, bandX + w * 0.16, h * 0.22);
      specSweep.addColorStop(0, 'rgba(255, 255, 255, 0)');
      specSweep.addColorStop(0.45, 'rgba(180, 245, 206, 0.07)');
      specSweep.addColorStop(0.55, 'rgba(255, 252, 242, 0.11)');
      specSweep.addColorStop(1, 'rgba(255, 255, 255, 0)');
      sCtx.save();
      sCtx.globalCompositeOperation = 'source-atop';
      sCtx.fillStyle = specSweep;
      sCtx.fillRect(0, 0, w, h);
      sCtx.restore();
    }

    // Paint finished cosplay composite onto main canvas
    ctx.drawImage(this.suitCanvas, 0, 0);

    // Subtle Latverian arcane glow on visible gauntlets
    this.drawArcaneGauntletGlow(ctx, fit, elapsedMs);

    if (freezeCache) {
      this.cachedComposite = this.suitCanvas;
      this.cachedSourceFrame = sourceFrame;
      this.cachedScan = scan;
      this.cachedCostume = costume;
      this.cachedAssets = realAssets;
      this.cachedWidth = w;
      this.cachedHeight = h;
    } else {
      this.cachedComposite = null;
    }
  }

  /** Room exposure, warmth and key-light calibration shared by front/back suits. */
  private applyRoomCalibration(
    ctx: CanvasRenderingContext2D,
    measurements: BodyClothMeasurements,
    w: number,
    h: number,
  ) {
    const darknessAlpha = clamp(0.48 - measurements.ambientLuma * 0.88, 0, 0.40);
    if (darknessAlpha > 0.02 || Math.abs(measurements.ambientWarmth) > 0.06) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      if (darknessAlpha > 0.02) {
        ctx.fillStyle = `rgba(2, 8, 5, ${darknessAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
      if (Math.abs(measurements.ambientWarmth) > 0.06) {
        ctx.fillStyle =
          measurements.ambientWarmth > 0
            ? `rgba(255, 224, 178, ${clamp(measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`
            : `rgba(176, 220, 255, ${clamp(-measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  /**
   * Back-facing Doom: a floor-length Latverian cloak and rear hood replace the
   * front tunic/mask, so turning around never exposes everyday clothes or a
   * floating faceplate. Arms remain articulated over the cloak.
   */
  private drawDoomBack(
    sCtx: CanvasRenderingContext2D,
    scan: BodyScanFrame,
    costume: ForgedDoomCostume,
    realAssets: RealCosplayAssets | null,
    w: number,
    h: number,
  ) {
    const { fit, measurements } = scan;
    const { sL, sR, shoulderMid, shoulderWidth: sw, torsoHeight: th, shoulderRoll } = fit;
    const capeAngle = shoulderRoll + this.clothSway * 0.55;

    // Floor-length cloak centred on the spine (uses photoreal PBR rear armor plate + wool cape, NO circular sigil!).
    const capeSprite = realAssets ? realAssets.torsoBack : costume.cloakBack;
    const capeW = clamp(Math.max(sw * 2.15, fit.hipWidth * 2.55), w * 0.36, w * 1.02);
    const capeTop = shoulderMid.y - th * 0.18 + this.clothLift * 0.35;
    const capeH = Math.max(h - capeTop + 34, th * 2.55);

    sCtx.save();
    sCtx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    sCtx.shadowBlur = 14;
    sCtx.translate(shoulderMid.x, capeTop);
    sCtx.rotate(capeAngle);
    sCtx.drawImage(capeSprite, -capeW * 0.5, 0, capeW, capeH);
    sCtx.restore();

    // Cloak key light + deep outer falloff.
    sCtx.save();
    sCtx.globalCompositeOperation = 'source-atop';
    const cloakLight = sCtx.createLinearGradient(shoulderMid.x - capeW * 0.5, 0, shoulderMid.x + capeW * 0.5, 0);
    if (measurements.lightBiasX < 0) {
      cloakLight.addColorStop(0, 'rgba(255, 250, 234, 0.13)');
      cloakLight.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      cloakLight.addColorStop(1, 'rgba(0, 5, 2, 0.3)');
    } else {
      cloakLight.addColorStop(0, 'rgba(0, 5, 2, 0.3)');
      cloakLight.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      cloakLight.addColorStop(1, 'rgba(255, 250, 234, 0.13)');
    }
    sCtx.fillStyle = cloakLight;
    sCtx.fillRect(0, 0, w, h);
    sCtx.restore();

    // Arms draped over the cloak.
    const shVecX = (sR.x - sL.x) / Math.max(1, sw);
    const shVecY = (sR.y - sL.y) / Math.max(1, sw);
    const outShift = sw * 0.05;
    const upperW = clamp(sw * 0.36, 40, 210);
    [
      { arm: fit.armLeft, flipX: false, outSign: -1 },
      { arm: fit.armRight, flipX: true, outSign: 1 },
    ].forEach(({ arm, flipX, outSign }) => {
      const shoulder = {
        ...arm.shoulder,
        x: arm.shoulder.x + shVecX * outShift * outSign,
        y: arm.shoulder.y + shVecY * outShift * outSign,
      };
      const elbowVisible = arm.elbow.visible && arm.elbow.y < h * 1.06;
      const wristVisible = arm.wrist.visible && arm.wrist.y < h * 1.06;
      const elbowTarget = elbowVisible
        ? arm.elbow
        : { x: shoulder.x + outSign * sw * 0.12, y: shoulder.y + th * 0.50, visible: arm.shoulder.visible };

      const foreLen = Math.max(24, dist(elbowTarget, arm.wrist));
      const botOverhang = clamp(Math.max(arm.handLength * 1.18, foreLen * 0.62) / foreLen, 0.56, 1.48);
      const forearmW = clamp(Math.max(sw * 0.34, foreLen * 0.50, arm.handSpan * 1.04), 40, 260);
      const aimPt = arm.handTip.visible
        ? {
            x: arm.wrist.x + (arm.handTip.x - arm.wrist.x) * 0.45,
            y: arm.wrist.y + (arm.handTip.y - arm.wrist.y) * 0.45,
            visible: true,
          }
        : arm.wrist;

      if (realAssets) {
        drawArmPhotoPiece(sCtx, realAssets.armUpper, shoulder, elbowTarget, upperW, 0.18, 0.18, flipX, measurements.lightBiasX);
        if (elbowVisible || wristVisible) {
          drawArmPhotoPiece(sCtx, realAssets.armForearm, elbowTarget, aimPt, forearmW, 0.14, botOverhang, flipX, measurements.lightBiasX);
        }
      } else {
        drawLimbSprite(sCtx, costume.armSegment, shoulder, elbowTarget, upperW * 0.86, 1.12, flipX);
        if (elbowVisible || wristVisible) {
          drawLimbSprite(sCtx, costume.forearmGauntlet, elbowTarget, aimPt, forearmW * 0.86, 1.35, flipX);
        }
      }
    });

    // Rear hood: weighty wool, no mask or eye slits.
    const hoodSprite = realAssets ? realAssets.hoodBack : costume.hoodBack;
    const hoodW = clamp(Math.max(fit.faceW * 2.08, sw * 0.9), sw * 0.68, sw * 1.38);
    const hAspect =
      hoodSprite instanceof HTMLImageElement
        ? hoodSprite.naturalHeight / Math.max(1, hoodSprite.naturalWidth)
        : hoodSprite.height / Math.max(1, hoodSprite.width);
    const hoodH = hoodW * hAspect;
    const anchorX = fit.eyeMid.x + fit.faceYaw * fit.faceW * 0.05;
    const anchorY = fit.eyeMid.y + fit.facePitch * fit.faceH * 0.04;

    sCtx.save();
    sCtx.shadowColor = 'rgba(0, 0, 0, 0.82)';
    sCtx.shadowBlur = 18;
    sCtx.shadowOffsetY = 7;
    sCtx.translate(anchorX, anchorY);
    sCtx.rotate(fit.headRoll * 0.65);
    sCtx.drawImage(hoodSprite, -hoodW * 0.5, -hoodH * 0.42, hoodW, hoodH);
    sCtx.restore();

    // Subtle green rim catch so the cloak reads against dark rooms.
    const rim = sCtx.createRadialGradient(
      fit.eyeMid.x,
      fit.eyeMid.y + fit.faceH * 0.6,
      sw * 0.2,
      fit.eyeMid.x,
      fit.eyeMid.y + fit.faceH * 0.6,
      sw * 1.15,
    );
    rim.addColorStop(0, 'rgba(74, 210, 140, 0.09)');
    rim.addColorStop(0.6, 'rgba(28, 130, 82, 0.04)');
    rim.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.save();
    sCtx.globalCompositeOperation = 'source-atop';
    sCtx.fillStyle = rim;
    sCtx.fillRect(0, 0, w, h);
    sCtx.restore();

    this.applyRoomCalibration(sCtx, measurements, w, h);
  }

  /**
   * Renders the dramatic Dim-by-Dim -> Realistic Thunder/Lightning -> Zone Light Reveal:
   * slowly opens light FIRST on the FACE, then UPPER CLOTH, then LOWER CLOTH.
   */
  drawDramaticStormAndReveal(
    ctx: CanvasRenderingContext2D,
    scan: BodyScanFrame,
    stage: 'dimming' | 'thunder' | 'revealing',
    progress01: number,
  ) {
    const { fit } = scan;
    const { width: w, height: h } = fit;
    if (!this.curtainCanvas) return;
    if (this.curtainCanvas.width !== w || this.curtainCanvas.height !== h) {
      this.curtainCanvas.width = w;
      this.curtainCanvas.height = h;
    }
    const cCtx = this.curtainCanvas.getContext('2d');
    if (!cCtx) return;

    let darkness = 0.97;
    if (stage === 'dimming') {
      darkness =
        progress01 < 0.33
          ? 0.35 * smoother(progress01 / 0.33)
          : progress01 < 0.66
            ? 0.35 + 0.33 * smoother((progress01 - 0.33) / 0.33)
            : 0.68 + 0.29 * smoother((progress01 - 0.66) / 0.34);
    } else if (stage === 'revealing') {
      const lift = smoother((progress01 - 0.78) / 0.22);
      darkness = 0.97 * (1 - lift * 0.92);
    }

    cCtx.clearRect(0, 0, w, h);
    cCtx.globalCompositeOperation = 'source-over';
    cCtx.fillStyle = `rgba(2, 4, 3, ${darkness.toFixed(3)})`;
    cCtx.fillRect(0, 0, w, h);

    if (stage === 'revealing') {
      // Anatomical body-zone light reveals: hood aperture -> trapezoidal upper chest -> sweeping lower cloak (no circles!)
      const carveZone = (cx: number, cy: number, topW: number, botW: number, hh: number, intensity: number) => {
        if (intensity <= 0.01) return;
        cCtx.save();
        cCtx.globalCompositeOperation = 'destination-out';
        cCtx.filter = 'blur(34px)';
        cCtx.fillStyle = `rgba(0,0,0,${clamp(intensity, 0, 1)})`;
        cCtx.beginPath();
        cCtx.moveTo(cx - topW * 0.5, cy - hh * 0.5);
        cCtx.lineTo(cx + topW * 0.5, cy - hh * 0.5);
        cCtx.lineTo(cx + botW * 0.5, cy + hh * 0.5);
        cCtx.lineTo(cx - botW * 0.5, cy + hh * 0.5);
        cCtx.closePath();
        cCtx.fill();
        cCtx.filter = 'none';
        cCtx.restore();
      };

      const faceLight = smoother(progress01 / 0.32);
      carveZone(
        fit.eyeMid.x,
        fit.eyeMid.y,
        fit.faceW * (1.2 + faceLight * 0.7),
        fit.faceW * (0.95 + faceLight * 0.6),
        fit.faceH * (1.35 + faceLight * 0.65),
        faceLight,
      );

      const upperLight = smoother((progress01 - 0.30) / 0.34);
      carveZone(
        fit.shoulderMid.x,
        fit.shoulderMid.y + fit.torsoHeight * 0.32,
        fit.shoulderWidth * (1.45 + upperLight * 0.65),
        fit.hipWidth * (1.2 + upperLight * 0.55),
        fit.torsoHeight * (0.95 + upperLight * 0.45),
        upperLight,
      );

      const lowerLight = smoother((progress01 - 0.64) / 0.34);
      carveZone(
        fit.hipMid.x,
        Math.min(h * 0.85, fit.hipMid.y + fit.torsoHeight * 0.42),
        Math.max(fit.hipWidth, fit.shoulderWidth) * (1.6 + lowerLight * 0.7),
        Math.max(fit.hipWidth, fit.shoulderWidth) * (2.1 + lowerLight * 0.9),
        fit.torsoHeight * (1.2 + lowerLight * 0.75),
        lowerLight,
      );
    }

    ctx.drawImage(this.curtainCanvas, 0, 0);

    if (stage === 'revealing') {
      const faceGlow = smoother(progress01 / 0.26) * (1 - smoother((progress01 - 0.36) / 0.25));
      if (faceGlow > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createRadialGradient(
          fit.eyeMid.x,
          fit.eyeMid.y,
          fit.faceW * 0.3,
          fit.eyeMid.x,
          fit.eyeMid.y,
          fit.faceW * 1.4,
        );
        fg.addColorStop(0, `rgba(92, 255, 165, ${0.14 * faceGlow})`);
        fg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    if (stage === 'thunder') {
      const strikes = [
        { at: 0.08, x0: w * 0.24, seed: 1 },
        { at: 0.40, x0: w * 0.76, seed: 2 },
        { at: 0.70, x0: w * 0.50, seed: 3 },
      ];
      strikes.forEach((strike) => {
        const dt = progress01 - strike.at;
        if (dt >= 0 && dt < 0.16) {
          const flash = dt < 0.04 ? 1 - dt / 0.04 : dt < 0.07 ? 0.55 : Math.max(0, 1 - (dt - 0.07) / 0.09) * 0.4;
          ctx.save();
          ctx.fillStyle = `rgba(175, 255, 212, ${flash * 0.42})`;
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = `rgba(225, 255, 240, ${Math.min(1, flash * 1.25)})`;
          ctx.shadowColor = '#45ff96';
          ctx.shadowBlur = 22;
          ctx.lineWidth = 3;
          ctx.beginPath();
          let bx = strike.x0;
          let by = 0;
          ctx.moveTo(bx, by);
          for (let seg = 1; seg <= 9; seg += 1) {
            const zig = ((seg * 37 + strike.seed * 19) % 52) - 26;
            bx = clamp(bx + zig, 24, w - 24);
            by = (seg / 9) * h * 0.85;
            ctx.lineTo(bx, by);
            if (seg === 4 || seg === 6) {
              ctx.lineTo(clamp(bx + zig * 1.8, 12, w - 12), by + 48);
              ctx.moveTo(bx, by);
            }
          }
          ctx.stroke();
          ctx.restore();
        }
      });
    }
  }

  /** Directional emerald aura hugging forearm/gauntlet bone axis (zero floating orbs!). */
  private drawArcaneGauntletGlow(ctx: CanvasRenderingContext2D, fit: DoomBodyFit, elapsedMs: number) {
    const pulse = 0.75 + 0.25 * Math.sin(elapsedMs * 0.006);
    const arms = [fit.armLeft, fit.armRight].filter(
      (a) =>
        a.wrist.visible &&
        a.elbow.visible &&
        a.wrist.x > 10 &&
        a.wrist.x < fit.width - 10 &&
        a.wrist.y > 10 &&
        a.wrist.y < fit.height - 10,
    );
    if (!arms.length) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    arms.forEach((arm) => {
      const ang = Math.atan2(arm.wrist.y - arm.elbow.y, arm.wrist.x - arm.elbow.x);
      const len = clamp(fit.shoulderWidth * 0.14, 14, 38) * pulse;
      ctx.save();
      ctx.translate(arm.wrist.x, arm.wrist.y);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(72, 236, 142, 0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-len * 0.75, 0);
      ctx.lineTo(len * 0.45, 0);
      ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }
}
