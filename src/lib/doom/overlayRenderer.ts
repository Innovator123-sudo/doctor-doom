import type { BodyScanFrame } from './bodyTracker';
import { forgeRealisticCosplayMask, type ForgedDoomCostume, type RealCosplayAssets } from './costumeForger';
import type { DoomBodyFit, Pt } from '@/lib/doom/bodyFit';
import { clamp } from '@/lib/utils';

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
) {
  const len = dist(jointA, jointB);
  if (len < 12) return;
  const angle = Math.atan2(jointB.y - jointA.y, jointB.x - jointA.x) - Math.PI * 0.5;
  const totalH = len * (1 + topOverhangFrac + botOverhangFrac);
  ctx.save();
  ctx.translate(jointA.x, jointA.y);
  ctx.rotate(angle);
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(sprite, -thickness * 0.5, -len * topOverhangFrac, thickness, totalH);
  ctx.restore();
}

/** Draws heavy antique 3D gold cloak chain links connecting twin clasps. */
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
  const linkRy = linkRx * 0.58;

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
    const ang = Math.atan2(dy, dx) + (i % 2 === 0 ? 0.18 : -0.18);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.strokeStyle = i % 2 === 0 ? '#d8b25a' : '#9c7526';
    ctx.lineWidth = Math.max(1.8, linkRx * 0.42);
    ctx.beginPath();
    ctx.ellipse(0, 0, linkRx, linkRy, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 245, 200, 0.5)';
    ctx.beginPath();
    ctx.arc(-linkRx * 0.25, -linkRy * 0.3, linkRx * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export class DoomOverlayRenderer {
  private layerCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private lowFreqCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private suitCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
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
        ctx.fillStyle = '#e8c77b';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#45ff96';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6.8, 0, Math.PI * 2);
        ctx.stroke();
      },
    );

    // Latverian visor telemetry readout (bottom-left of 16:9 frame, clear of top & center HUD buttons)
    const panelX = 20;
    const panelY = Math.max(82, h - 116);
    ctx.fillStyle = 'rgba(2, 16, 9, 0.80)';
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, 248, 94, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(101, 255, 168, 0.44)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = scan.personFound ? '#6dffae' : '#e8c77b';
    ctx.fillText(
      `DOOM VISOR · ${scan.personFound ? 'BODY & FACE LOCKED' : 'CALIBRATING SUBJECT'}`,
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
      const er = Math.max(fit.faceW * 0.24, fit.eyeDist * 0.48);
      const eyeShadow = ctx.createRadialGradient(eyePt.x, eyePt.y, er * 0.10, eyePt.x, eyePt.y, er);
      eyeShadow.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
      eyeShadow.addColorStop(0.62, 'rgba(0, 0, 0, 0.34)');
      eyeShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = eyeShadow;
      ctx.beginPath();
      ctx.arc(eyePt.x, eyePt.y, er, 0, Math.PI * 2);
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
  ) {
    const { fit, measurements, maskCanvas } = scan;
    const { width: w, height: h, sL, sR, shoulderMid, shoulderWidth: sw, torsoHeight: th, shoulderRoll } = fit;
    if (!this.layerCanvas || !this.lowFreqCanvas || !this.suitCanvas) return;

    // The storm/reveal stages hold a single snapped frame and scan, so the suit composite
    // is static apart from the gauntlet pulse. Reuse it instead of redrawing every frame.
    if (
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
      this.drawEyeSocketShadows(ctx, fit);
      ctx.drawImage(this.suitCanvas, 0, 0);
      this.drawArcaneGauntletGlow(ctx, fit, elapsedMs);
      return;
    }

    [this.layerCanvas, this.lowFreqCanvas, this.suitCanvas].forEach((cvs) => {
      if (cvs.width !== w || cvs.height !== h) {
        cvs.width = w;
        cvs.height = h;
      }
    });

    // Build low-frequency blurred body shading map (keeps macro shadows, removes printed shirt logos)
    const lfCtx = this.lowFreqCanvas.getContext('2d');
    if (lfCtx) {
      lfCtx.clearRect(0, 0, w, h);
      lfCtx.filter = 'blur(18px)';
      lfCtx.drawImage(sourceFrame, 0, 0, w, h);
      lfCtx.filter = 'none';
    }

    // 0. Draw original snapped photo + hide user's clothing cleanly below chin inside segmented body mask
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(sourceFrame, 0, 0, w, h);

    const chinY = fit.eyeMid.y + fit.faceH * 0.36;
    const lCtxCover = this.layerCanvas.getContext('2d');
    if (lCtxCover) {
      lCtxCover.clearRect(0, 0, w, h);
      // Dark shadowed Latverian undersuit base (conceals casual clothes/prints under armor & cape edge slivers)
      const clothFade = lCtxCover.createLinearGradient(0, chinY - 12, 0, chinY + 34);
      clothFade.addColorStop(0, 'rgba(6, 20, 12, 0)');
      clothFade.addColorStop(0.55, 'rgba(6, 20, 12, 0.78)');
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
      ctx.drawImage(this.layerCanvas, 0, 0);
    }

    // Deepen eye-socket shadow slightly like cosplay eye-black so real eyes glint cleanly through mask slits
    this.drawEyeSocketShadows(ctx, fit);

    const sCtx = this.suitCanvas.getContext('2d');
    if (!sCtx) return;
    sCtx.clearRect(0, 0, w, h);

    const brightness = clamp(0.76 + measurements.ambientLuma * 0.42, 0.76, 1.12);
    sCtx.save();
    sCtx.filter = `brightness(${brightness.toFixed(2)}) contrast(1.04) blur(0.35px)`;

    if (realAssets) {
      // 1. Studio-Photographed Articulated Titanium Thighs, Knees, Shins & Sabaton Boots
      if (fit.hasLegs || fit.hasHips) {
        const gLegUpper = clamp(sw * 0.36, 36, 160);
        const gLegLower = clamp(sw * 0.34, 34, 150);
        const legsConfig = [
          { leg: fit.legLeft, flipX: false },
          { leg: fit.legRight, flipX: true },
        ];
        legsConfig.forEach(({ leg, flipX }) => {
          drawArmPhotoPiece(sCtx, realAssets.legUpper, leg.hip, leg.knee, gLegUpper, 0.14, 0.24, flipX);
          drawArmPhotoPiece(sCtx, realAssets.legLower, leg.knee, leg.ankle, gLegLower, 0.20, 0.30, flipX);
        });
      }

      // 2. Studio-Photographed Green Wool Cloak, Tunic, Twin Brass Clasps, Chains & Stitched Leather Belt
      // Inside torso-cape.png (599x780), shoulders span u = 0.19..0.81 (0.62) and clavicles sit at v = 0.16
      const torsoDrawW = Math.max(sw / 0.62, fit.hipWidth * 1.66, sw * 1.56);
      const torsoDrawH = clamp(th * 2.52, torsoDrawW * 1.24, torsoDrawW * 1.54);
      const torsoOffsetY = -torsoDrawH * 0.16;

      const hoodScaleRaw = Math.max(
        fit.eyeDist / (0.21465 * 460),
        ((fit.faceW * 0.84) / (0.4982 * 460)) * 0.95,
      );
      const hoodScale = clamp(Math.min(hoodScaleRaw, (sw * 1.14) / 460), 0.20, 2.3);
      const hoodBotYEst = fit.eyeMid.y + 0.34 * 560 * hoodScale;
      const collarOpeningY = shoulderMid.y - torsoDrawH * 0.04;

      const lCtx = this.layerCanvas.getContext('2d');
      if (lCtx) {
        lCtx.clearRect(0, 0, w, h);
        lCtx.save();
        lCtx.translate(shoulderMid.x, shoulderMid.y);
        lCtx.rotate(shoulderRoll);
        lCtx.drawImage(realAssets.torsoCape, -torsoDrawW * 0.5, torsoOffsetY, torsoDrawW, torsoDrawH);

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
          // Subtle color warmth calibration matching ambient room light temperature across real armor & hood
      if (Math.abs(measurements.ambientWarmth) > 0.06) {
        sCtx.fillStyle =
          measurements.ambientWarmth > 0
            ? `rgba(255, 224, 178, ${clamp(measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`
            : `rgba(176, 220, 255, ${clamp(-measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`;
        sCtx.globalCompositeOperation = 'source-atop';
        sCtx.fillRect(0, 0, w, h);
        sCtx.globalCompositeOperation = 'source-over';
      }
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
        // Subtle color warmth calibration matching ambient room light temperature across real armor & hood
      if (Math.abs(measurements.ambientWarmth) > 0.06) {
        sCtx.fillStyle =
          measurements.ambientWarmth > 0
            ? `rgba(255, 224, 178, ${clamp(measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`
            : `rgba(176, 220, 255, ${clamp(-measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`;
        sCtx.globalCompositeOperation = 'source-atop';
        sCtx.fillRect(0, 0, w, h);
        sCtx.globalCompositeOperation = 'source-over';
      }
    } else {
        sCtx.save();
        sCtx.translate(shoulderMid.x, shoulderMid.y);
        sCtx.rotate(shoulderRoll);
        sCtx.drawImage(realAssets.torsoCape, -torsoDrawW * 0.5, torsoOffsetY, torsoDrawW, torsoDrawH);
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
        sCtx.rotate((fit.headRoll + shoulderRoll) * 0.5);
        sCtx.drawImage(realAssets.neckCowl, -cowlW * 0.5, -cowlH * 0.5, cowlW, cowlH);
        sCtx.restore();
      }

      // 3. Full Articulated Brushed Titanium Arms & Gauntlets (continuous shoulder-to-hand like Schematic 01)
      const shVecX = (sR.x - sL.x) / Math.max(1, sw);
      const shVecY = (sR.y - sL.y) / Math.max(1, sw);
      const armOutShift = sw * 0.045;
      const armUpperW = clamp(sw * 0.34, 34, 152);
      const armForearmW = clamp(sw * 0.32, 32, 144);
      const armsConfig = [
        { arm: fit.armLeft, flipX: false, outSign: -1 },
        { arm: fit.armRight, flipX: true, outSign: 1 },
      ];
      sCtx.save();
      sCtx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      sCtx.shadowBlur = 10;
      armsConfig.forEach(({ arm, flipX, outSign }) => {
        const sh = {
          ...arm.shoulder,
          x: arm.shoulder.x + shVecX * armOutShift * outSign,
          y: arm.shoulder.y + shVecY * armOutShift * outSign,
        };
        if (arm.shoulder.visible || arm.elbow.visible) {
          drawArmPhotoPiece(sCtx, realAssets.armUpper, sh, arm.elbow, armUpperW, 0.18, 0.16, flipX);
        }
        if (arm.elbow.visible || arm.wrist.visible) {
          drawArmPhotoPiece(sCtx, realAssets.armForearm, arm.elbow, arm.wrist, armForearmW, 0.12, 0.44, flipX);
        }
      });
      sCtx.restore();

      // 4. Sleek 3D Emerald Wool Hood & Forged Titanium Mask (aligned strictly to eyeMid, clasp-safe cowl depth)
      const yawShrink = 1 - Math.abs(fit.faceYaw) * 0.14;
      const hoodDrawW = 460 * hoodScale * yawShrink;
      const hoodDrawH = 560 * hoodScale;
      const maskOffsetX = -MASK_EYE_X * hoodDrawW;
      const maskOffsetY = -MASK_EYE_Y * hoodDrawH;

      if (lCtxCover) {
        lCtxCover.clearRect(0, 0, w, h);
        lCtxCover.save();
        lCtxCover.translate(fit.eyeMid.x + fit.faceYaw * fit.faceW * 0.04, fit.eyeMid.y);
        lCtxCover.rotate(fit.headRoll);
        lCtxCover.drawImage(realAssets.hoodMask, maskOffsetX, maskOffsetY, hoodDrawW, hoodDrawH);

        // Room directional key light + subtle ambient warmth balance across hood & titanium mask
        const mGrad = lCtxCover.createLinearGradient(-hoodDrawW * 0.4, 0, hoodDrawW * 0.4, 0);
        if (measurements.lightBiasX < 0) {
          mGrad.addColorStop(0, 'rgba(255, 248, 236, 0.12)');
          mGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
          mGrad.addColorStop(1, 'rgba(4, 12, 8, 0.22)');
          // Subtle color warmth calibration matching ambient room light temperature across real armor & hood
      if (Math.abs(measurements.ambientWarmth) > 0.06) {
        sCtx.fillStyle =
          measurements.ambientWarmth > 0
            ? `rgba(255, 224, 178, ${clamp(measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`
            : `rgba(176, 220, 255, ${clamp(-measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`;
        sCtx.globalCompositeOperation = 'source-atop';
        sCtx.fillRect(0, 0, w, h);
        sCtx.globalCompositeOperation = 'source-over';
      }
    } else {
          mGrad.addColorStop(0, 'rgba(4, 12, 8, 0.22)');
          mGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
          mGrad.addColorStop(1, 'rgba(255, 248, 236, 0.12)');
        }
        lCtxCover.globalCompositeOperation = 'source-atop';
        lCtxCover.fillStyle = mGrad;
        lCtxCover.fillRect(maskOffsetX, maskOffsetY, hoodDrawW, hoodDrawH);
        lCtxCover.restore();

        sCtx.save();
        sCtx.shadowColor = 'rgba(0, 0, 0, 0.72)';
        sCtx.shadowBlur = 14;
        sCtx.shadowOffsetY = 6;
        sCtx.drawImage(this.layerCanvas, 0, 0);
        sCtx.restore();
        // Subtle color warmth calibration matching ambient room light temperature across real armor & hood
      if (Math.abs(measurements.ambientWarmth) > 0.06) {
        sCtx.fillStyle =
          measurements.ambientWarmth > 0
            ? `rgba(255, 224, 178, ${clamp(measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`
            : `rgba(176, 220, 255, ${clamp(-measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`;
        sCtx.globalCompositeOperation = 'source-atop';
        sCtx.fillRect(0, 0, w, h);
        sCtx.globalCompositeOperation = 'source-over';
      }
    } else {
        sCtx.save();
        sCtx.translate(fit.eyeMid.x + fit.faceYaw * fit.faceW * 0.04, fit.eyeMid.y);
        sCtx.rotate(fit.headRoll);
        sCtx.drawImage(realAssets.hoodMask, maskOffsetX, maskOffsetY, hoodDrawW, hoodDrawH);
        sCtx.restore();
      }
      // Subtle color warmth calibration matching ambient room light temperature across real armor & hood
      if (Math.abs(measurements.ambientWarmth) > 0.06) {
        sCtx.fillStyle =
          measurements.ambientWarmth > 0
            ? `rgba(255, 224, 178, ${clamp(measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`
            : `rgba(176, 220, 255, ${clamp(-measurements.ambientWarmth * 0.08, 0, 0.08).toFixed(3)})`;
        sCtx.globalCompositeOperation = 'source-atop';
        sCtx.fillRect(0, 0, w, h);
        sCtx.globalCompositeOperation = 'source-over';
      }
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

    // Match room camera sensor noise subtly across the armor composite so it fuses into the photo
    const pattern = this.getGrainPattern(sCtx);
    if (pattern) {
      sCtx.save();
      sCtx.globalCompositeOperation = 'source-atop';
      sCtx.fillStyle = pattern;
      sCtx.fillRect(0, 0, w, h);
      sCtx.restore();
    }

    // Paint finished cosplay composite onto main canvas
    ctx.drawImage(this.suitCanvas, 0, 0);

    // Subtle Latverian arcane glow on visible gauntlets
    this.drawArcaneGauntletGlow(ctx, fit, elapsedMs);

    this.cachedComposite = this.suitCanvas;
    this.cachedSourceFrame = sourceFrame;
    this.cachedScan = scan;
    this.cachedCostume = costume;
    this.cachedAssets = realAssets;
    this.cachedWidth = w;
    this.cachedHeight = h;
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
      const carveLight = (cx: number, cy: number, rx: number, ry: number, intensity: number) => {
        if (intensity <= 0.01) return;
        cCtx.save();
        cCtx.globalCompositeOperation = 'destination-out';
        cCtx.translate(cx, cy);
        cCtx.scale(1, ry / Math.max(1, rx));
        const g = cCtx.createRadialGradient(0, 0, rx * 0.16, 0, 0, rx);
        g.addColorStop(0, `rgba(0,0,0,${clamp(intensity, 0, 1)})`);
        g.addColorStop(0.62, `rgba(0,0,0,${clamp(intensity * 0.78, 0, 1)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        cCtx.fillStyle = g;
        cCtx.beginPath();
        cCtx.arc(0, 0, rx, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.restore();
      };

      const faceLight = smoother(progress01 / 0.32);
      carveLight(
        fit.eyeMid.x,
        fit.eyeMid.y,
        fit.faceW * (0.95 + faceLight * 0.45),
        fit.faceH * (0.95 + faceLight * 0.45),
        faceLight,
      );

      const upperLight = smoother((progress01 - 0.30) / 0.34);
      carveLight(
        fit.shoulderMid.x,
        fit.shoulderMid.y + fit.torsoHeight * 0.32,
        fit.shoulderWidth * (0.9 + upperLight * 0.48),
        fit.torsoHeight * (0.55 + upperLight * 0.25),
        upperLight,
      );

      const lowerLight = smoother((progress01 - 0.64) / 0.34);
      carveLight(
        fit.hipMid.x,
        Math.min(h * 0.85, fit.hipMid.y + fit.torsoHeight * 0.42),
        Math.max(fit.hipWidth, fit.shoulderWidth) * (1.05 + lowerLight * 0.6),
        fit.torsoHeight * (0.7 + lowerLight * 0.55),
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

  private drawArcaneGauntletGlow(ctx: CanvasRenderingContext2D, fit: DoomBodyFit, elapsedMs: number) {
    const pulse = 0.75 + 0.25 * Math.sin(elapsedMs * 0.006);
    const hands = [fit.armLeft.wrist, fit.armRight.wrist].filter(
      (pt) => pt.visible && pt.x > 10 && pt.x < fit.width - 10 && pt.y > 10 && pt.y < fit.height - 10,
    );
    if (!hands.length) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    hands.forEach((hand, hIdx) => {
      const r = clamp(fit.shoulderWidth * 0.21, 20, 58) * pulse;
      const g = ctx.createRadialGradient(hand.x, hand.y, 0, hand.x, hand.y, r);
      g.addColorStop(0, 'rgba(180, 255, 215, 0.36)');
      g.addColorStop(0.45, 'rgba(69, 255, 150, 0.26)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, r, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < 3; k += 1) {
        const ang = elapsedMs * 0.005 + hIdx * 1.4 + (k * Math.PI * 2) / 3;
        const sx = hand.x + Math.cos(ang) * r * 0.56;
        const sy = hand.y + Math.sin(ang) * r * 0.56;
        ctx.fillStyle = k % 2 === 0 ? '#8affbd' : '#e8c77b';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }
}
