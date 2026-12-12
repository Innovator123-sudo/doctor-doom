import type { BodyScanFrame } from './bodyTracker';
import { forgeCustomFaceMask, type ForgedDoomCostume } from './costumeForger';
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

function drawLimbSprite(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  a: Pt,
  b: Pt,
  thickness: number,
  stretch = 1.16,
) {
  const len = dist(a, b);
  if (len < 10) return;
  const center = mid(a, b);
  const angle = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI * 0.5;
  const h = len * stretch;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.rotate(angle);
  ctx.drawImage(sprite, -thickness * 0.5, -h * 0.5, thickness, h);
  ctx.restore();
}

export class DoomOverlayRenderer {
  private layerCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private curtainCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private customMaskCanvas: HTMLCanvasElement | null = null;
  private customMaskKey = '';

  private getCustomMask(fit: DoomBodyFit, lightBiasX: number): HTMLCanvasElement {
    const yawBucket = Math.round(fit.faceYaw * 14);
    const aspectBucket = Math.round((fit.faceH / Math.max(1, fit.faceW)) * 12);
    const lightBucket = Math.round(lightBiasX * 6);
    const key = `${yawBucket}_${aspectBucket}_${lightBucket}`;
    if (!this.customMaskCanvas || this.customMaskKey !== key) {
      this.customMaskKey = key;
      this.customMaskCanvas = forgeCustomFaceMask({
        faceW: fit.faceW,
        faceH: fit.faceH,
        eyeDist: fit.eyeDist,
        faceYaw: fit.faceYaw,
        lightBiasX,
      });
    }
    return this.customMaskCanvas;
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

    // 1. Silhouette scan contour
    ctx.save();
    ctx.globalAlpha = 0.84;
    ctx.drawImage(scan.contourCanvas, 0, 0, w, h);

    // 2. Vertical emerald laser scan beam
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

    // 3. Tracked anatomical skeleton & face frame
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

    // Face measurement box
    ctx.save();
    ctx.translate(fit.eyeMid.x, fit.eyeMid.y);
    ctx.rotate(fit.headRoll);
    ctx.strokeStyle = 'rgba(232, 199, 123, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-fit.faceW * 0.55, -fit.faceH * 0.52, fit.faceW * 1.1, fit.faceH * 1.04);
    ctx.restore();

    // Joint ring markers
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

    // 4. Clean corner measurement telemetry
    ctx.fillStyle = 'rgba(4, 22, 13, 0.78)';
    ctx.beginPath();
    ctx.roundRect(12, 12, 186, 86, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(114, 255, 173, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#6dffae';
    ctx.fillText(`SCAN · ${scan.personFound ? 'BODY LOCKED' : 'LOCATING'}`, 22, 31);
    ctx.fillStyle = '#e6fff0';
    ctx.fillText(`HEIGHT EST: ~${measurements.estimatedHeightCm} cm`, 22, 48);
    ctx.fillText(`FACE / SHD: ${measurements.faceWidthPx}×${measurements.faceHeightPx} / ${measurements.shoulderSpanPx}px`, 22, 64);
    ctx.fillText(`CLOTH KEY:`, 22, 81);
    ctx.fillStyle = measurements.upperClothHex;
    ctx.fillRect(92, 72, 12, 11);
    ctx.fillStyle = measurements.lowerClothHex;
    ctx.fillRect(108, 72, 12, 11);
    ctx.strokeStyle = 'rgba(232, 199, 123, 0.7)';
    ctx.strokeRect(92, 72, 12, 11);
    ctx.strokeRect(108, 72, 12, 11);

    ctx.restore();
  }

  /**
   * Composites realistic face-tailored mask and wool/steel armor OVER the snapped body & clothing,
   * preserving natural room lighting & shadow folds on top of the wearer's clothes.
   */
  drawDoomSuitComposite(
    ctx: CanvasRenderingContext2D,
    sourceFrame: HTMLCanvasElement,
    scan: BodyScanFrame,
    costume: ForgedDoomCostume,
    elapsedMs: number,
  ) {
    const { fit, measurements, maskCanvas } = scan;
    const { width: w, height: h, sL, sR, shoulderMid, shoulderWidth: sw, torsoHeight: th, shoulderRoll } = fit;
    if (!this.layerCanvas) return;
    if (this.layerCanvas.width !== w || this.layerCanvas.height !== h) {
      this.layerCanvas.width = w;
      this.layerCanvas.height = h;
    }

    // Draw original snapped portrait first (so face eye cutouts show real shadowed eyes!)
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(sourceFrame, 0, 0, w, h);

    // Subtly darken eye-socket area on face before fitting the mask so eyes emerge ominously in cowl shadow
    ctx.save();
    const eyeGlowR = Math.max(fit.faceW * 0.44, fit.eyeDist * 0.9);
    const eyeShadow = ctx.createRadialGradient(fit.eyeMid.x, fit.eyeMid.y, eyeGlowR * 0.25, fit.eyeMid.x, fit.eyeMid.y, eyeGlowR);
    eyeShadow.addColorStop(0, 'rgba(0, 0, 0, 0.46)');
    eyeShadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = eyeShadow;
    ctx.beginPath();
    ctx.arc(fit.eyeMid.x, fit.eyeMid.y, eyeGlowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const brightness = clamp(0.68 + measurements.ambientLuma * 0.54, 0.72, 1.14);
    ctx.save();
    ctx.filter = `brightness(${brightness.toFixed(2)}) contrast(1.06)`;

    // 1. Flowing Emerald Cloak Back
    ctx.save();
    ctx.globalAlpha = 0.96;
    const cloakW = sw * 1.98;
    const cloakH = Math.max(th * 1.65, h - shoulderMid.y + sw * 0.16);
    ctx.translate(shoulderMid.x, shoulderMid.y - sw * 0.08);
    ctx.rotate(shoulderRoll);
    ctx.drawImage(costume.cloakBack, -cloakW * 0.5, 0, cloakW, cloakH);
    ctx.restore();

    // 2. Armored Greaves (full-body shots only)
    if (fit.hasLegs) {
      const gThigh = sw * 0.28;
      const gShin = sw * 0.25;
      drawLimbSprite(ctx, costume.legGreave, fit.legLeft.hip, fit.legLeft.knee, gThigh, 1.1);
      drawLimbSprite(ctx, costume.legGreave, fit.legLeft.knee, fit.legLeft.ankle, gShin, 1.14);
      drawLimbSprite(ctx, costume.legGreave, fit.legRight.hip, fit.legRight.knee, gThigh, 1.1);
      drawLimbSprite(ctx, costume.legGreave, fit.legRight.knee, fit.legRight.ankle, gShin, 1.14);
    }

    // 3. Upper + Lower Tunic & Leather Belt overlaid over real scanned cloth
    const lCtx = this.layerCanvas.getContext('2d');
    if (lCtx) {
      lCtx.clearRect(0, 0, w, h);
      lCtx.save();
      const tunicW = Math.max(sw * 1.5, fit.hipWidth * 1.58);
      const tunicH = th * 1.4;
      lCtx.translate(shoulderMid.x, shoulderMid.y - sw * 0.1);
      lCtx.rotate(shoulderRoll);
      lCtx.drawImage(costume.tunicTorso, -tunicW * 0.5, 0, tunicW, tunicH);
      const beltW = Math.max(sw * 1.16, fit.hipWidth * 1.24);
      const beltH = Math.max(24, th * 0.24);
      lCtx.drawImage(costume.leatherBelt, -beltW * 0.5, th * 0.68 - beltH * 0.2, beltW, beltH);
      lCtx.restore();

      // Transfer real cloth fold contrast & shadows smoothly onto the tunic overlay
      lCtx.save();
      lCtx.globalCompositeOperation = 'soft-light';
      lCtx.globalAlpha = 0.42;
      lCtx.drawImage(sourceFrame, 0, 0, w, h);
      lCtx.restore();

      // Mask cleanly to the wearer's real body silhouette
      lCtx.globalCompositeOperation = 'destination-in';
      lCtx.drawImage(maskCanvas, 0, 0, w, h);
      lCtx.globalCompositeOperation = 'source-over';

      ctx.drawImage(this.layerCanvas, 0, 0);
    }

    // 4. Articulated Titanium Gauntlets aligned onto scanned arms
    const upperW = sw * 0.30;
    const forearmW = sw * 0.27;
    [fit.armLeft, fit.armRight].forEach((arm) => {
      if (arm.shoulder.visible || arm.elbow.visible) {
        drawLimbSprite(ctx, costume.armSegment, arm.shoulder, arm.elbow, upperW, 1.12);
      }
      if (arm.elbow.visible || arm.wrist.visible) {
        drawLimbSprite(ctx, costume.forearmGauntlet, arm.elbow, arm.wrist, forearmW, 1.18);
      }
    });

    // 5. Cloak Shoulder Yoke & Twin Gold Medallions
    ctx.save();
    const collarW = sw * 1.58;
    const collarH = sw * 0.58;
    ctx.translate(shoulderMid.x, shoulderMid.y - sw * 0.14);
    ctx.rotate(shoulderRoll);
    ctx.drawImage(costume.shoulderCollar, -collarW * 0.5, 0, collarW, collarH);
    ctx.restore();

    const clL = { x: sL.x + (shoulderMid.x - sL.x) * 0.2, y: sL.y + sw * 0.04 };
    const clR = { x: sR.x + (shoulderMid.x - sR.x) * 0.2, y: sR.y + sw * 0.04 };
    const claspSize = clamp(sw * 0.26, 28, 92);
    ctx.drawImage(costume.goldClasp, clL.x - claspSize * 0.5, clL.y - claspSize * 0.5, claspSize, claspSize);
    ctx.drawImage(costume.goldClasp, clR.x - claspSize * 0.5, clR.y - claspSize * 0.5, claspSize, claspSize);

    // 6. Custom Face-Fitted Titanium Mask & Emerald Cowl
    const customMask = this.getCustomMask(fit, measurements.lightBiasX);
    const eyeScale = fit.eyeDist / 84;
    const widthScale = fit.faceW / 192;
    const maskScale = clamp(Math.max(widthScale, eyeScale), 0.26, 2.2);
    const drawW = 420 * maskScale;
    const drawH = 520 * maskScale;

    ctx.save();
    ctx.translate(fit.eyeMid.x, fit.eyeMid.y);
    ctx.rotate(fit.headRoll);
    ctx.drawImage(customMask, -drawW * 0.5, -drawH * 0.52, drawW, drawH);
    ctx.restore();

    ctx.restore(); // reset filter

    // Subtle Latverian arcane glow on visible gauntlets
    this.drawArcaneGauntletGlow(ctx, fit, elapsedMs);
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

    // 1. Compute darkness opacity ("black dim by dim")
    let darkness = 0.97;
    if (stage === 'dimming') {
      // Distinct cinematic step-by-step dimming feel with smooth transitions
      const stepCurve =
        progress01 < 0.33
          ? 0.35 * smoother(progress01 / 0.33)
          : progress01 < 0.66
            ? 0.35 + 0.33 * smoother((progress01 - 0.33) / 0.33)
            : 0.68 + 0.29 * smoother((progress01 - 0.66) / 0.34);
      darkness = stepCurve;
    } else if (stage === 'revealing') {
      // Keeps dark veil until final tail of lower-cloth reveal, then lifts gently
      const lift = smoother((progress01 - 0.78) / 0.22);
      darkness = 0.97 * (1 - lift * 0.92);
    }

    cCtx.clearRect(0, 0, w, h);
    cCtx.globalCompositeOperation = 'source-over';
    cCtx.fillStyle = `rgba(2, 4, 3, ${darkness.toFixed(3)})`;
    cCtx.fillRect(0, 0, w, h);

    // 2. Slow zone-by-zone spotlight carve out of the black darkness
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

      // Phase A (0.00 -> 0.38): Light FIRST on the FACE (mask & hood)
      const faceLight = smoother(progress01 / 0.32);
      carveLight(
        fit.eyeMid.x,
        fit.eyeMid.y,
        fit.faceW * (0.95 + faceLight * 0.45),
        fit.faceH * (0.95 + faceLight * 0.45),
        faceLight,
      );

      // Phase B (0.30 -> 0.70): Light NEXT on the UPPER CLOTH (clasps, chest tunic, gauntlets)
      const upperLight = smoother((progress01 - 0.30) / 0.34);
      carveLight(
        fit.shoulderMid.x,
        fit.shoulderMid.y + fit.torsoHeight * 0.32,
        fit.shoulderWidth * (0.9 + upperLight * 0.48),
        fit.torsoHeight * (0.55 + upperLight * 0.25),
        upperLight,
      );

      // Phase C (0.64 -> 1.00): Light LAST on the LOWER CLOTH (belt lower tunic, cape, greaves)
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

    // Subtle warm-emerald rim halo on active spotlight beam during reveal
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

    // 3. Synchronized Forked Lightning Strikes during the Thunder phase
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

          // Forked bolt path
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
