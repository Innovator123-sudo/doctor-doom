import type { BodyScanFrame } from './bodyTracker';
import type { ForgedDoomCostume } from './costumeForger';
import type { DoomBodyFit, Pt } from '@/lib/tryon/doomArmor';
import { clamp } from '@/lib/utils';

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mid(a: { x: number; y: number }, b: { x: number; y: number }) {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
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

  /**
   * Stage 1 visual: Sweeps biometric laser + renders glowing live pose skeleton
   * and body silhouette contour directly over the camera/photo body.
   */
  drawBodyScan(ctx: CanvasRenderingContext2D, scan: BodyScanFrame, elapsedMs: number) {
    const { width: w, height: h } = scan.fit;
    const sweep = 0.5 - 0.46 * Math.cos(elapsedMs * 0.0042);
    const beamY = sweep * h;

    // Detected body silhouette contour glow
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.drawImage(scan.contourCanvas, 0, 0, w, h);

    // Emerald laser scan beam & trailing light curtain
    const beamGrad = ctx.createLinearGradient(0, beamY - 54, 0, beamY + 12);
    beamGrad.addColorStop(0, 'rgba(69, 255, 150, 0)');
    beamGrad.addColorStop(0.84, 'rgba(69, 255, 150, 0.28)');
    beamGrad.addColorStop(1, 'rgba(180, 255, 214, 0.88)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, beamY - 54, w, 66);

    ctx.strokeStyle = '#9effc8';
    ctx.shadowColor = '#45ff96';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, beamY);
    ctx.lineTo(w, beamY);
    ctx.stroke();
    ctx.restore();

    // Anatomical pose wireframe & tracked joint rings
    const { fit } = scan;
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
    ctx.strokeStyle = 'rgba(69, 255, 150, 0.82)';
    ctx.shadowColor = 'rgba(69, 255, 150, 0.7)';
    ctx.shadowBlur = 8;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    links.forEach(([a, b]) => {
      if (!a.visible && !b.visible) return;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    const nodes = [
      fit.eyeL,
      fit.eyeR,
      fit.nose,
      fit.sL,
      fit.sR,
      fit.armLeft.elbow,
      fit.armRight.elbow,
      fit.armLeft.wrist,
      fit.armRight.wrist,
      fit.hL,
      fit.hR,
    ];
    nodes.forEach((pt) => {
      if (!pt.visible) return;
      ctx.fillStyle = '#e8c77b';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#45ff96';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7.2, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.restore();
  }

  /**
   * Stage 2 visual: Materializes Doctor Doom armor blueprints tailored to the scanned body
   * while realistic textures forge under the hood.
   */
  drawCostumeForge(ctx: CanvasRenderingContext2D, scan: BodyScanFrame, progress01: number, elapsedMs: number) {
    const { fit } = scan;
    const { width: w, height: h, sL, sR, shoulderMid, shoulderWidth: sw, torsoHeight: th, eyeMid, faceW, faceH, headRoll } = fit;

    ctx.save();
    // Subtle dark blueprint contrast wash
    ctx.fillStyle = 'rgba(4, 20, 12, 0.34)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 0.55;
    ctx.drawImage(scan.contourCanvas, 0, 0, w, h);
    ctx.globalAlpha = 1;

    const pulse = 0.72 + 0.28 * Math.sin(elapsedMs * 0.008);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Hood & Mask Blueprint (0 -> 0.4)
    const helmAlpha = clamp(progress01 / 0.32, 0, 1);
    if (helmAlpha > 0) {
      const hw = faceW * 0.5;
      const hh = faceH * 0.5;
      ctx.save();
      ctx.globalAlpha = helmAlpha * pulse;
      ctx.translate(eyeMid.x, eyeMid.y);
      ctx.rotate(headRoll);
      ctx.strokeStyle = '#6dffae';
      ctx.shadowColor = '#45ff96';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -hh * 1.46);
      ctx.bezierCurveTo(hw * 1.3, -hh * 0.9, hw * 1.5, -hh * 0.1, hw * 1.44, hh * 0.54);
      ctx.quadraticCurveTo(0, hh * 1.38, -hw * 1.44, hh * 0.54);
      ctx.bezierCurveTo(-hw * 1.5, -hh * 0.1, -hw * 1.3, -hh * 0.9, 0, -hh * 1.46);
      ctx.stroke();

      ctx.strokeStyle = '#e8c77b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -hh * 0.64);
      ctx.lineTo(hw * 0.84, -hh * 0.34);
      ctx.lineTo(hw * 0.8, hh * 0.52);
      ctx.lineTo(0, hh * 1.04);
      ctx.lineTo(-hw * 0.8, hh * 0.52);
      ctx.lineTo(-hw * 0.84, -hh * 0.34);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // 2. Cape & Gold Clasps + Belted Tunic Blueprint (0.25 -> 0.75)
    const torsoAlpha = clamp((progress01 - 0.2) / 0.35, 0, 1);
    if (torsoAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = torsoAlpha * pulse;
      ctx.strokeStyle = '#45ff96';
      ctx.shadowColor = '#45ff96';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(sL.x - sw * 0.32, sL.y - sw * 0.05);
      ctx.lineTo(sR.x + sw * 0.32, sR.y - sw * 0.05);
      ctx.lineTo(fit.hR.x + sw * 0.24, fit.hR.y + th * 0.3);
      ctx.lineTo(fit.hL.x - sw * 0.24, fit.hL.y + th * 0.3);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);

      // Twin clasp rings
      const r = clamp(sw * 0.09, 12, 32);
      const clL = { x: sL.x + (shoulderMid.x - sL.x) * 0.22, y: sL.y + sw * 0.04 };
      const clR = { x: sR.x + (shoulderMid.x - sR.x) * 0.22, y: sR.y + sw * 0.04 };
      ctx.strokeStyle = '#e8c77b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(clL.x, clL.y, r, 0, Math.PI * 2);
      ctx.moveTo(clR.x + r, clR.y);
      ctx.arc(clR.x, clR.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Gauntlets & Greaves Wireframe (0.55 -> 1)
    const limbAlpha = clamp((progress01 - 0.5) / 0.38, 0, 1);
    if (limbAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = limbAlpha * pulse;
      ctx.strokeStyle = '#b4e6ff';
      ctx.shadowColor = '#45ff96';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.4;
      [fit.armLeft, fit.armRight].forEach((arm) => {
        if (!arm.shoulder.visible && !arm.elbow.visible) return;
        ctx.beginPath();
        ctx.moveTo(arm.shoulder.x, arm.shoulder.y);
        ctx.lineTo(arm.elbow.x, arm.elbow.y);
        ctx.lineTo(arm.wrist.x, arm.wrist.y);
        ctx.stroke();
      });
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Stage 3 + Live AR Overlay: Renders photorealistic forged Doctor Doom costume pieces
   * directly fitted onto the scanned body, matched to room luminance, with progressive
   * piece-by-piece reveal & arcane gauntlet sparks!
   */
  drawDoomOverlay(
    ctx: CanvasRenderingContext2D,
    scan: BodyScanFrame,
    costume: ForgedDoomCostume,
    reveal01 = 1,
    elapsedMs = 0,
  ) {
    const { fit, maskCanvas, ambientLuma } = scan;
    const { width: w, height: h, sL, sR, shoulderMid, shoulderWidth: sw, torsoHeight: th, shoulderRoll } = fit;
    if (!this.layerCanvas) return;
    if (this.layerCanvas.width !== w || this.layerCanvas.height !== h) {
      this.layerCanvas.width = w;
      this.layerCanvas.height = h;
    }

    // Adapt costume brightness smoothly to match the room's ambient light
    const brightness = clamp(0.68 + ambientLuma * 0.55, 0.72, 1.15);
    const bodyAlpha = clamp(reveal01 / 0.36, 0, 1);
    const armsAlpha = clamp((reveal01 - 0.25) / 0.4, 0, 1);
    const helmAlpha = clamp((reveal01 - 0.52) / 0.42, 0, 1);

    ctx.save();
    ctx.filter = `brightness(${brightness.toFixed(2)}) contrast(1.05)`;

    // --- Layer 1: Back Emerald Cloak ---
    if (bodyAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = bodyAlpha * 0.96;
      const cloakW = sw * 1.95;
      const cloakH = Math.max(th * 1.65, h - shoulderMid.y + sw * 0.15);
      ctx.translate(shoulderMid.x, shoulderMid.y - sw * 0.08);
      ctx.rotate(shoulderRoll);
      ctx.drawImage(costume.cloakBack, -cloakW * 0.5, 0, cloakW, cloakH);
      ctx.restore();
    }

    // --- Layer 2: Siege Boots / Greaves (only if full-body legs visible) ---
    if (bodyAlpha > 0 && fit.hasLegs) {
      ctx.save();
      ctx.globalAlpha = bodyAlpha * 0.96;
      const gThigh = sw * 0.28;
      const gShin = sw * 0.25;
      drawLimbSprite(ctx, costume.legGreave, fit.legLeft.hip, fit.legLeft.knee, gThigh, 1.1);
      drawLimbSprite(ctx, costume.legGreave, fit.legLeft.knee, fit.legLeft.ankle, gShin, 1.14);
      drawLimbSprite(ctx, costume.legGreave, fit.legRight.hip, fit.legRight.knee, gThigh, 1.1);
      drawLimbSprite(ctx, costume.legGreave, fit.legRight.knee, fit.legRight.ankle, gShin, 1.14);
      ctx.restore();
    }

    // --- Layer 3: Armored Emerald Tunic & Stitched Leather Belt (body-mask clipped!) ---
    if (bodyAlpha > 0) {
      const lCtx = this.layerCanvas.getContext('2d');
      if (lCtx) {
        lCtx.clearRect(0, 0, w, h);
        lCtx.save();
        const tunicW = Math.max(sw * 1.48, fit.hipWidth * 1.56);
        const tunicH = th * 1.38;
        lCtx.translate(shoulderMid.x, shoulderMid.y - sw * 0.1);
        lCtx.rotate(shoulderRoll);
        lCtx.drawImage(costume.tunicTorso, -tunicW * 0.5, 0, tunicW, tunicH);
        // Leather belt + gold buckle right at waist (72% down torso)
        const beltW = Math.max(sw * 1.14, fit.hipWidth * 1.24);
        const beltH = Math.max(24, th * 0.24);
        lCtx.drawImage(costume.leatherBelt, -beltW * 0.5, th * 0.68 - beltH * 0.2, beltW, beltH);
        lCtx.restore();

        // Clip tunic smoothly to scanned body silhouette so wall background stays untouched
        lCtx.globalCompositeOperation = 'destination-in';
        lCtx.drawImage(maskCanvas, 0, 0, w, h);
        lCtx.globalCompositeOperation = 'source-over';

        ctx.save();
        ctx.globalAlpha = bodyAlpha * 0.98;
        ctx.drawImage(this.layerCanvas, 0, 0);
        ctx.restore();
      }
    }

    // --- Layer 4: Articulated Steel Arm Armor & Riveted Gauntlets ---
    if (armsAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = armsAlpha * 0.98;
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
      ctx.restore();
    }

    // --- Layer 5: Shoulder Cloak Yoke & Twin Gold Latverian Clasps ---
    if (armsAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = armsAlpha * 0.98;
      const collarW = sw * 1.56;
      const collarH = sw * 0.58;
      ctx.translate(shoulderMid.x, shoulderMid.y - sw * 0.14);
      ctx.rotate(shoulderRoll);
      ctx.drawImage(costume.shoulderCollar, -collarW * 0.5, 0, collarW, collarH);
      ctx.restore();

      const clL = { x: sL.x + (shoulderMid.x - sL.x) * 0.20, y: sL.y + sw * 0.04 };
      const clR = { x: sR.x + (shoulderMid.x - sR.x) * 0.20, y: sR.y + sw * 0.04 };
      const claspSize = clamp(sw * 0.26, 28, 92);
      ctx.save();
      ctx.globalAlpha = armsAlpha;
      ctx.drawImage(costume.goldClasp, clL.x - claspSize * 0.5, clL.y - claspSize * 0.5, claspSize, claspSize);
      ctx.drawImage(costume.goldClasp, clR.x - claspSize * 0.5, clR.y - claspSize * 0.5, claspSize, claspSize);
      ctx.restore();
    }

    // --- Layer 6: Sculpted Hood & Brushed Titanium Doctor Doom Mask ---
    if (helmAlpha > 0) {
      // Scale directly against inter-ocular distance & face width so eye slits sit on real eyes
      const eyeBasedScale = fit.eyeDist / 84;
      const widthBasedScale = fit.faceW / 192;
      const scale = clamp(Math.max(widthBasedScale, eyeBasedScale), 0.25, 2.2);
      const drawW = 420 * scale;
      const drawH = 520 * scale;

      ctx.save();
      ctx.globalAlpha = helmAlpha;
      ctx.translate(fit.eyeMid.x, fit.eyeMid.y);
      ctx.rotate(fit.headRoll);
      ctx.drawImage(costume.hoodAndMask, -drawW * 0.5, -drawH * 0.52, drawW, drawH);
      ctx.restore();
    }

    ctx.restore(); // reset filter

    // --- Bonus: Latverian Arcane Emerald Energy around Visible Gauntlets & Reveal Beam ---
    if (reveal01 > 0.72) {
      this.drawArcaneGauntletGlow(ctx, fit, elapsedMs, (reveal01 - 0.72) / 0.28);
    }

    if (reveal01 < 0.99) {
      const seamY = (1 - reveal01) * h;
      ctx.save();
      const grad = ctx.createLinearGradient(0, seamY - 36, 0, seamY + 36);
      grad.addColorStop(0, 'rgba(69, 255, 150, 0)');
      grad.addColorStop(0.5, 'rgba(130, 255, 185, 0.7)');
      grad.addColorStop(1, 'rgba(232, 199, 123, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, seamY - 36, w, 72);
      ctx.restore();
    }
  }

  private drawArcaneGauntletGlow(
    ctx: CanvasRenderingContext2D,
    fit: DoomBodyFit,
    elapsedMs: number,
    strength: number,
  ) {
    const pulse = 0.75 + 0.25 * Math.sin(elapsedMs * 0.007);
    const hands = [fit.armLeft.wrist, fit.armRight.wrist].filter(
      (pt) => pt.visible && pt.x > 10 && pt.x < fit.width - 10 && pt.y > 10 && pt.y < fit.height - 10,
    );
    if (!hands.length) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    hands.forEach((hand, hIdx) => {
      const r = clamp(fit.shoulderWidth * 0.22, 22, 64) * pulse;
      const g = ctx.createRadialGradient(hand.x, hand.y, 0, hand.x, hand.y, r);
      g.addColorStop(0, `rgba(190, 255, 220, ${0.42 * strength})`);
      g.addColorStop(0.45, `rgba(69, 255, 150, ${0.32 * strength})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, r, 0, Math.PI * 2);
      ctx.fill();

      // 3 orbiting sorcery sparks per hand
      for (let k = 0; k < 3; k += 1) {
        const ang = elapsedMs * 0.005 + hIdx * 1.4 + (k * Math.PI * 2) / 3;
        const sx = hand.x + Math.cos(ang) * r * 0.58;
        const sy = hand.y + Math.sin(ang) * r * 0.58;
        ctx.fillStyle = k % 2 === 0 ? '#8affbd' : '#e8c77b';
        ctx.beginPath();
        ctx.arc(sx, sy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.restore();
  }
}
