import { clamp } from '@/lib/utils';
import type { DoomScanData } from './types';

export interface PoseLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface Pt {
  x: number;
  y: number;
  visible: boolean;
}

export interface DoomBodyFit {
  width: number;
  height: number;
  bounds: { x: number; y: number; w: number; h: number };
  sL: Pt;
  sR: Pt;
  shoulderMid: Pt;
  shoulderWidth: number;
  shoulderRoll: number;
  hL: Pt;
  hR: Pt;
  hipMid: Pt;
  hipWidth: number;
  torsoHeight: number;
  hasHips: boolean;
  eyeL: Pt;
  eyeR: Pt;
  eyeMid: Pt;
  eyeDist: number;
  nose: Pt;
  faceW: number;
  faceH: number;
  headRoll: number;
  armLeft: { shoulder: Pt; elbow: Pt; wrist: Pt };
  armRight: { shoulder: Pt; elbow: Pt; wrist: Pt };
  legLeft: { hip: Pt; knee: Pt; ankle: Pt };
  legRight: { hip: Pt; knee: Pt; ankle: Pt };
  hasLegs: boolean;
  hasPose: boolean;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function mid(a: { x: number; y: number }, b: { x: number; y: number }, visible = true): Pt {
  return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5, visible };
}

function isConfident(lm: PoseLandmark | undefined, minVis = 0.25): lm is PoseLandmark {
  if (!lm) return false;
  if ((lm.visibility ?? 0.5) < minVis) return false;
  return Number.isFinite(lm.x) && Number.isFinite(lm.y) && lm.x > -0.25 && lm.x < 1.25 && lm.y > -0.25 && lm.y < 1.35;
}

function toPt(lm: PoseLandmark, width: number, height: number): Pt {
  return { x: lm.x * width, y: lm.y * height, visible: true };
}

/**
 * Computes screen-oriented anatomical body landmarks tailored for Doctor Doom
 * overlay generation — handles full-body shots, half-body portraits, and closeups.
 */
export function extractDoomBodyFit(
  landmarks: PoseLandmark[] | null,
  width: number,
  height: number,
  bounds: { x: number; y: number; w: number; h: number },
): DoomBodyFit {
  const hasPose = Boolean(landmarks && isConfident(landmarks[11], 0.2) && isConfident(landmarks[12], 0.2));

  // MediaPipe indices: 11 = subject-left shoulder, 12 = subject-right shoulder
  const rawS11 =
    landmarks && isConfident(landmarks[11], 0.2)
      ? toPt(landmarks[11], width, height)
      : { x: bounds.x + bounds.w * 0.72, y: bounds.y + bounds.h * 0.29, visible: false };
  const rawS12 =
    landmarks && isConfident(landmarks[12], 0.2)
      ? toPt(landmarks[12], width, height)
      : { x: bounds.x + bounds.w * 0.28, y: bounds.y + bounds.h * 0.29, visible: false };

  // Orient screen-left vs screen-right so shoulder tilt works regardless of mirroring
  const swapShoulders = rawS11.x > rawS12.x;
  const sL = swapShoulders ? rawS12 : rawS11;
  const sR = swapShoulders ? rawS11 : rawS12;

  const shoulderMid = mid(sL, sR, sL.visible || sR.visible);
  const shoulderWidth = Math.max(width * 0.16, bounds.w * 0.36, dist(sL, sR));
  const shoulderRoll = clamp(Math.atan2(sR.y - sL.y, sR.x - sL.x), -0.35, 0.35);

  // Head & facial orientation
  const rawNose =
    landmarks && isConfident(landmarks[0], 0.25)
      ? toPt(landmarks[0], width, height)
      : {
          x: shoulderMid.x,
          y: Math.max(height * 0.1, shoulderMid.y - shoulderWidth * 0.44),
          visible: false,
        };

  const hasEyes = Boolean(landmarks && isConfident(landmarks[2], 0.25) && isConfident(landmarks[5], 0.25));
  const rawEyeA = hasEyes
    ? toPt(landmarks![2], width, height)
    : { x: rawNose.x - shoulderWidth * 0.08, y: rawNose.y - shoulderWidth * 0.07, visible: false };
  const rawEyeB = hasEyes
    ? toPt(landmarks![5], width, height)
    : { x: rawNose.x + shoulderWidth * 0.08, y: rawNose.y - shoulderWidth * 0.07, visible: false };
  const eyeL = rawEyeA.x <= rawEyeB.x ? rawEyeA : rawEyeB;
  const eyeR = rawEyeA.x <= rawEyeB.x ? rawEyeB : rawEyeA;
  const eyeMid = mid(eyeL, eyeR, hasEyes);
  const eyeDist = Math.max(shoulderWidth * 0.13, dist(eyeL, eyeR));
  const headRoll = hasEyes
    ? clamp(Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x), -0.4, 0.4)
    : shoulderRoll;

  const hasEars = Boolean(landmarks && isConfident(landmarks[7], 0.22) && isConfident(landmarks[8], 0.22));
  const earSpan = hasEars
    ? dist(toPt(landmarks![7], width, height), toPt(landmarks![8], width, height))
    : 0;
  const rawFaceW =
    earSpan > eyeDist * 1.4
      ? earSpan * 1.15
      : hasEyes
        ? eyeDist * 2.9
        : shoulderWidth * 0.44;
  const faceW = clamp(rawFaceW, shoulderWidth * 0.32, Math.min(width * 0.56, shoulderWidth * 0.72));
  const faceH = faceW * 1.32;

  // Hips & torso
  const rawH23 = landmarks && isConfident(landmarks[23], 0.25) ? toPt(landmarks[23], width, height) : null;
  const rawH24 = landmarks && isConfident(landmarks[24], 0.25) ? toPt(landmarks[24], width, height) : null;
  const hasHips = Boolean(
    rawH23 && rawH24 && rawH23.y < height * 1.06 && rawH24.y < height * 1.06 && rawH23.y > shoulderMid.y + 20,
  );

  let hL: Pt;
  let hR: Pt;
  if (hasHips && rawH23 && rawH24) {
    hL = rawH23.x <= rawH24.x ? rawH23 : rawH24;
    hR = rawH23.x <= rawH24.x ? rawH24 : rawH23;
  } else {
    const estH = shoulderWidth * 1.36;
    const dx = -Math.sin(shoulderRoll) * estH;
    const dy = Math.cos(shoulderRoll) * estH;
    const hwEst = shoulderWidth * 0.82;
    const hx = shoulderMid.x + dx;
    const hy = shoulderMid.y + dy;
    hL = { x: hx - Math.cos(shoulderRoll) * hwEst * 0.5, y: hy - Math.sin(shoulderRoll) * hwEst * 0.5, visible: false };
    hR = { x: hx + Math.cos(shoulderRoll) * hwEst * 0.5, y: hy + Math.sin(shoulderRoll) * hwEst * 0.5, visible: false };
  }

  const hipMid = mid(hL, hR, hasHips);
  const hipWidth = clamp(dist(hL, hR), shoulderWidth * 0.56, shoulderWidth * 1.12);
  const torsoHeight = clamp(dist(shoulderMid, hipMid), shoulderWidth * 0.9, shoulderWidth * 2.05);

  // Pair arm chains (elbow + wrist) consistently with their true anatomical shoulder
  const pairArm = (shIdx: 11 | 12, elIdx: 13 | 14, wrIdx: 15 | 16, shPt: Pt, sideDir: -1 | 1) => {
    const elbowLm = landmarks?.[elIdx];
    const wristLm = landmarks?.[wrIdx];
    const elOk = Boolean(elbowLm && isConfident(elbowLm, 0.22) && elbowLm.y * height < height * 1.08);
    const wrOk = Boolean(wristLm && isConfident(wristLm, 0.22) && wristLm.y * height < height * 1.08);
    const elbow: Pt = elOk
      ? toPt(elbowLm!, width, height)
      : {
          x: shPt.x + sideDir * shoulderWidth * 0.16,
          y: shPt.y + torsoHeight * 0.48,
          visible: false,
        };
    const wrist: Pt = wrOk
      ? toPt(wristLm!, width, height)
      : {
          x: elbow.x + sideDir * shoulderWidth * 0.04,
          y: elbow.y + torsoHeight * 0.44,
          visible: false,
        };
    return { shoulder: shPt, elbow, wrist };
  };

  // Remember which MediaPipe side (11 vs 12) sits on screen-left
  const armLeft = swapShoulders
    ? pairArm(12, 14, 16, sL, -1)
    : pairArm(11, 13, 15, sL, -1);
  const armRight = swapShoulders
    ? pairArm(11, 13, 15, sR, 1)
    : pairArm(12, 14, 16, sR, 1);

  // Legs (only visible when knees are comfortably inside the frame)
  const k25 = landmarks?.[25];
  const k26 = landmarks?.[26];
  const a27 = landmarks?.[27];
  const a28 = landmarks?.[28];
  const hasLegs = Boolean(
    hasHips &&
      k25 &&
      k26 &&
      isConfident(k25, 0.28) &&
      isConfident(k26, 0.28) &&
      k25.y < 0.94 &&
      k26.y < 0.94,
  );

  const pairLeg = (hipPt: Pt, kneeLm: PoseLandmark | undefined, ankleLm: PoseLandmark | undefined, sideDir: -1 | 1) => {
    const knee: Pt =
      kneeLm && isConfident(kneeLm, 0.24)
        ? toPt(kneeLm, width, height)
        : { x: hipPt.x + sideDir * shoulderWidth * 0.05, y: hipPt.y + torsoHeight * 0.72, visible: false };
    const ankle: Pt =
      ankleLm && isConfident(ankleLm, 0.22)
        ? toPt(ankleLm, width, height)
        : { x: knee.x, y: Math.min(height * 0.98, knee.y + torsoHeight * 0.68), visible: false };
    return { hip: hipPt, knee, ankle };
  };

  const legLeft = swapShoulders ? pairLeg(hL, k26, a28, -1) : pairLeg(hL, k25, a27, -1);
  const legRight = swapShoulders ? pairLeg(hR, k25, a27, 1) : pairLeg(hR, k26, a28, 1);

  return {
    width,
    height,
    bounds,
    sL,
    sR,
    shoulderMid,
    shoulderWidth,
    shoulderRoll,
    hL,
    hR,
    hipMid,
    hipWidth,
    torsoHeight,
    hasHips,
    eyeL,
    eyeR,
    eyeMid,
    eyeDist,
    nose: rawNose,
    faceW,
    faceH,
    headRoll,
    armLeft,
    armRight,
    legLeft,
    legRight,
    hasLegs,
    hasPose,
  };
}

function doomDefs(prefix: string) {
  return `<defs>
    <linearGradient id="${prefix}-emerald" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2e6b48"/>
      <stop offset=".45" stop-color="#1d4930"/>
      <stop offset=".85" stop-color="#123120"/>
      <stop offset="1" stop-color="#0b1f14"/>
    </linearGradient>
    <linearGradient id="${prefix}-cape" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#225739"/>
      <stop offset=".5" stop-color="#153b26"/>
      <stop offset="1" stop-color="#0a2114"/>
    </linearGradient>
    <linearGradient id="${prefix}-steel" x1="0" y1="0" x2="1" y2=".35">
      <stop offset="0" stop-color="#5d686f"/>
      <stop offset=".24" stop-color="#d7e1e6"/>
      <stop offset=".46" stop-color="#9aa6ad"/>
      <stop offset=".66" stop-color="#eef4f7"/>
      <stop offset=".86" stop-color="#76828a"/>
      <stop offset="1" stop-color="#b7c3ca"/>
    </linearGradient>
    <linearGradient id="${prefix}-steel-v" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#dce5ea"/>
      <stop offset=".42" stop-color="#9ca8b0"/>
      <stop offset=".82" stop-color="#5b666e"/>
      <stop offset="1" stop-color="#87939c"/>
    </linearGradient>
    <linearGradient id="${prefix}-gold" x1="0" y1="0" x2="1" y2=".4">
      <stop offset="0" stop-color="#7c5d22"/>
      <stop offset=".25" stop-color="#e8c77b"/>
      <stop offset=".48" stop-color="#fff4cb"/>
      <stop offset=".75" stop-color="#c39d4e"/>
      <stop offset="1" stop-color="#7d5d22"/>
    </linearGradient>
    <linearGradient id="${prefix}-leather" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#311d14"/>
      <stop offset=".5" stop-color="#613d2a"/>
      <stop offset="1" stop-color="#2d1a11"/>
    </linearGradient>
    <filter id="${prefix}-shadow" x="-25%" y="-25%" width="150%" height="150%">
      <feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#040806" flood-opacity=".55"/>
    </filter>
  </defs>`;
}

function f(n: number) {
  return n.toFixed(1);
}

function vecLerp(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function perpOffset(a: { x: number; y: number }, b: { x: number; y: number }, len: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  return { x: (-dy / d) * len, y: (dx / d) * len };
}

/** Quad polygon connecting two bone endpoints with different start/end widths. */
function limbQuad(a: { x: number; y: number }, b: { x: number; y: number }, rA: number, rB: number) {
  const nA = perpOffset(a, b, rA);
  const nB = perpOffset(a, b, rB);
  return `M${f(a.x + nA.x)} ${f(a.y + nA.y)} L${f(b.x + nB.x)} ${f(b.y + nB.y)} L${f(b.x - nB.x)} ${f(b.y - nB.y)} L${f(a.x - nA.x)} ${f(a.y - nA.y)} Z`;
}

function renderCapeBack(fit: DoomBodyFit, prefix: string): string {
  const { sL, sR, shoulderMid, shoulderWidth: sw, torsoHeight: th, height, hasLegs, legLeft, legRight } = fit;
  const nX = -Math.sin(fit.shoulderRoll);
  const nY = Math.cos(fit.shoulderRoll);
  const capeBottom = hasLegs
    ? Math.min(height, Math.max(legLeft.ankle.y, legRight.ankle.y))
    : Math.min(height * 1.02, shoulderMid.y + th * 1.45);
  const drop = Math.max(th, capeBottom - shoulderMid.y);

  const topOutL = { x: sL.x - sw * 0.34, y: sL.y - sw * 0.06 };
  const topOutR = { x: sR.x + sw * 0.34, y: sR.y - sw * 0.06 };
  const botL = { x: topOutL.x - sw * 0.24 + nX * drop * 0.3, y: topOutL.y + nY * drop };
  const botR = { x: topOutR.x + sw * 0.24 + nX * drop * 0.3, y: topOutR.y + nY * drop };
  const botMid = mid(botL, botR);

  return `<g filter="url(#${prefix}-shadow)">
    <path d="M${f(topOutL.x)} ${f(topOutL.y)} C${f(sL.x)} ${f(sL.y + sw * 0.04)} ${f(sR.x)} ${f(sR.y + sw * 0.04)} ${f(topOutR.x)} ${f(topOutR.y)}
      L${f(botR.x)} ${f(botR.y)} Q${f(botMid.x)} ${f(botMid.y - drop * 0.04)} ${f(botL.x)} ${f(botL.y)} Z"
      fill="url(#${prefix}-cape)" opacity=".96"/>
    <path d="M${f(topOutL.x)} ${f(topOutL.y)} L${f(sL.x)} ${f(sL.y + sw * 0.14)} L${f(lerpX(botL.x, botR.x, 0.22))} ${f(botL.y)} L${f(botL.x)} ${f(botL.y)} Z"
      fill="#091d12" opacity=".68"/>
    <path d="M${f(topOutR.x)} ${f(topOutR.y)} L${f(sR.x)} ${f(sR.y + sw * 0.14)} L${f(lerpX(botL.x, botR.x, 0.78))} ${f(botR.y)} L${f(botR.x)} ${f(botR.y)} Z"
      fill="#091d12" opacity=".58"/>
  </g>`;
}

function lerpX(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function renderLegs(fit: DoomBodyFit, prefix: string): string {
  if (!fit.hasLegs) return '';
  const { shoulderWidth: sw, legLeft, legRight } = fit;
  const rHip = sw * 0.14;
  const rKnee = sw * 0.115;
  const rAnkle = sw * 0.095;

  const drawLeg = (leg: { hip: Pt; knee: Pt; ankle: Pt }) => {
    const thigh = limbQuad(leg.hip, leg.knee, rHip, rKnee);
    const shin = limbQuad(leg.knee, leg.ankle, rKnee * 1.04, rAnkle);
    const band1A = vecLerp(leg.knee, leg.ankle, 0.28);
    const band1B = vecLerp(leg.knee, leg.ankle, 0.33);
    const band2A = vecLerp(leg.knee, leg.ankle, 0.62);
    const band2B = vecLerp(leg.knee, leg.ankle, 0.67);
    return `<g filter="url(#${prefix}-shadow)">
      <path d="${thigh}" fill="url(#${prefix}-steel)" opacity=".9"/>
      <path d="${shin}" fill="url(#${prefix}-steel)" stroke="#2b3337" stroke-width="1.2"/>
      <circle cx="${f(leg.knee.x)}" cy="${f(leg.knee.y)}" r="${f(rKnee * 1.05)}" fill="url(#${prefix}-steel-v)" stroke="#2d3438" stroke-width="1.2"/>
      <path d="${limbQuad(band1A, band1B, rKnee * 0.96, rKnee * 0.94)}" fill="#2b3337" opacity=".7"/>
      <path d="${limbQuad(band2A, band2B, rAnkle * 1.05, rAnkle * 1.02)}" fill="#2b3337" opacity=".7"/>
    </g>`;
  };
  return `${drawLeg(legLeft)}${drawLeg(legRight)}`;
}

function renderTunicAndBelt(fit: DoomBodyFit, prefix: string): string {
  const { sL, sR, hL, hR, shoulderMid, shoulderWidth: sw, torsoHeight: th, shoulderRoll } = fit;
  const nX = -Math.sin(shoulderRoll);
  const nY = Math.cos(shoulderRoll);

  const shL = { x: sL.x - sw * 0.18, y: sL.y - sw * 0.09 };
  const shR = { x: sR.x + sw * 0.18, y: sR.y - sw * 0.09 };
  const waistL = vecLerp(shL, hL, 0.72);
  const waistR = vecLerp(shR, hR, 0.72);
  const hemL = { x: hL.x - sw * 0.16 + nX * th * 0.28, y: hL.y + nY * th * 0.28 };
  const hemR = { x: hR.x + sw * 0.16 + nX * th * 0.28, y: hR.y + nY * th * 0.28 };
  const hemMid = mid(hemL, hemR);
  const neckV = { x: shoulderMid.x + nX * th * 0.22, y: shoulderMid.y + nY * th * 0.22 };

  const beltTopL = vecLerp(shL, hL, 0.66);
  const beltTopR = vecLerp(shR, hR, 0.66);
  const beltBotL = vecLerp(shL, hL, 0.80);
  const beltBotR = vecLerp(shR, hR, 0.80);
  const buckleC = mid(mid(beltTopL, beltTopR), mid(beltBotL, beltBotR));
  const bw = sw * 0.24;
  const bh = th * 0.145;
  const rotDeg = (shoulderRoll * 180) / Math.PI;

  const seam1Start = vecLerp(waistL, waistR, 0.28);
  const seam1End = vecLerp(hemL, hemR, 0.26);
  const seam2Start = vecLerp(waistL, waistR, 0.72);
  const seam2End = vecLerp(hemL, hemR, 0.74);

  return `<g filter="url(#${prefix}-shadow)">
    <path d="M${f(shL.x)} ${f(shL.y)} L${f(neckV.x)} ${f(neckV.y)} L${f(shR.x)} ${f(shR.y)}
      C${f(sR.x + sw * 0.14)} ${f(sR.y + th * 0.34)} ${f(waistR.x)} ${f(waistR.y)} ${f(hemR.x)} ${f(hemR.y)}
      Q${f(hemMid.x)} ${f(hemMid.y + th * 0.06)} ${f(hemL.x)} ${f(hemL.y)}
      C${f(waistL.x)} ${f(waistL.y)} ${f(sL.x - sw * 0.14)} ${f(sL.y + th * 0.34)} ${f(shL.x)} ${f(shL.y)} Z"
      fill="url(#${prefix}-emerald)" stroke="#091f13" stroke-width="1.4"/>
    <path d="M${f(seam1Start.x)} ${f(seam1Start.y)} L${f(seam1End.x)} ${f(seam1End.y)} M${f(seam2Start.x)} ${f(seam2Start.y)} L${f(seam2End.x)} ${f(seam2End.y)}"
      stroke="#0b2416" stroke-width="1.8" opacity=".45" fill="none"/>
    <path d="M${f(beltTopL.x)} ${f(beltTopL.y)} L${f(beltTopR.x)} ${f(beltTopR.y)} L${f(beltBotR.x)} ${f(beltBotR.y)} L${f(beltBotL.x)} ${f(beltBotL.y)} Z"
      fill="url(#${prefix}-leather)" stroke="#1a0e08" stroke-width="1.2"/>
    <g transform="translate(${f(buckleC.x)} ${f(buckleC.y)}) rotate(${f(rotDeg)})">
      <rect x="${f(-bw * 0.5)}" y="${f(-bh * 0.5)}" width="${f(bw)}" height="${f(bh)}" rx="3"
        fill="url(#${prefix}-gold)" stroke="#5c4215" stroke-width="1.5"/>
      <rect x="${f(-bw * 0.26)}" y="${f(-bh * 0.25)}" width="${f(bw * 0.52)}" height="${f(bh * 0.5)}" rx="1.5"
        fill="#2e1d12"/>
    </g>
  </g>`;
}

function renderGauntletArm(arm: { shoulder: Pt; elbow: Pt; wrist: Pt }, sw: number, prefix: string): string {
  // Only render arm armor if arm keypoints are inside reasonable canvas area
  if (!arm.shoulder.visible && !arm.elbow.visible && !arm.wrist.visible) return '';
  const rUpper = sw * 0.145;
  const rElbow = sw * 0.125;
  const rWrist = sw * 0.105;

  const upperArmor = limbQuad(arm.shoulder, arm.elbow, rUpper, rElbow);
  const forearmArmor = limbQuad(arm.elbow, arm.wrist, rElbow * 1.04, rWrist);
  const band1A = vecLerp(arm.shoulder, arm.elbow, 0.38);
  const band1B = vecLerp(arm.shoulder, arm.elbow, 0.43);
  const band2A = vecLerp(arm.elbow, arm.wrist, 0.45);
  const band2B = vecLerp(arm.elbow, arm.wrist, 0.51);

  return `<g filter="url(#${prefix}-shadow)">
    <path d="${upperArmor}" fill="url(#${prefix}-steel)" stroke="#2c3438" stroke-width="1.2"/>
    <path d="${forearmArmor}" fill="url(#${prefix}-steel)" stroke="#2c3438" stroke-width="1.3"/>
    <circle cx="${f(arm.elbow.x)}" cy="${f(arm.elbow.y)}" r="${f(rElbow * 0.96)}" fill="#272e32" stroke="#5c676d" stroke-width="1.5"/>
    <path d="${limbQuad(band1A, band1B, rUpper * 0.92, rUpper * 0.9)}" fill="#30383c" opacity=".75"/>
    <path d="${limbQuad(band2A, band2B, rElbow * 0.92, rWrist * 1.04)}" fill="#30383c" opacity=".75"/>
    <circle cx="${f(arm.wrist.x)}" cy="${f(arm.wrist.y)}" r="${f(rWrist * 1.08)}" fill="url(#${prefix}-steel-v)" stroke="#2c3438" stroke-width="1.2"/>
  </g>`;
}

function renderClaspsAndCollar(fit: DoomBodyFit, prefix: string): string {
  const { sL, sR, shoulderMid, shoulderWidth: sw, shoulderRoll } = fit;
  const nX = -Math.sin(shoulderRoll);
  const nY = Math.cos(shoulderRoll);

  const claspL = { x: lerpX(sL.x, shoulderMid.x, 0.22), y: lerpX(sL.y, shoulderMid.y, 0.22) + sw * 0.04 };
  const claspR = { x: lerpX(sR.x, shoulderMid.x, 0.22), y: lerpX(sR.y, shoulderMid.y, 0.22) + sw * 0.04 };
  const r = clamp(sw * 0.088, 12, 34);

  const yokeL = { x: sL.x - sw * 0.2, y: sL.y - sw * 0.1 };
  const yokeR = { x: sR.x + sw * 0.2, y: sR.y - sw * 0.1 };
  const throatLow = { x: shoulderMid.x + nX * sw * 0.26, y: shoulderMid.y + nY * sw * 0.26 };

  return `<g filter="url(#${prefix}-shadow)">
    <path d="M${f(yokeL.x)} ${f(yokeL.y)} Q${f(shoulderMid.x)} ${f(shoulderMid.y + sw * 0.06)} ${f(yokeR.x)} ${f(yokeR.y)}
      L${f(claspR.x + sw * 0.14)} ${f(claspR.y + sw * 0.12)} Q${f(throatLow.x)} ${f(throatLow.y)} ${f(claspL.x - sw * 0.14)} ${f(claspL.y + sw * 0.12)} Z"
      fill="url(#${prefix}-emerald)" stroke="#081a10" stroke-width="1.3"/>
    <path d="M${f(claspL.x)} ${f(claspL.y)} Q${f(throatLow.x)} ${f(throatLow.y - sw * 0.03)} ${f(claspR.x)} ${f(claspR.y)}"
      fill="none" stroke="url(#${prefix}-gold)" stroke-width="${f(Math.max(2.4, sw * 0.015))}" opacity=".9"/>
    <circle cx="${f(claspL.x)}" cy="${f(claspL.y)}" r="${f(r)}" fill="url(#${prefix}-gold)" stroke="#5b4214" stroke-width="1.5"/>
    <circle cx="${f(claspL.x)}" cy="${f(claspL.y)}" r="${f(r * 0.56)}" fill="#163b26" stroke="#8b6928" stroke-width="1"/>
    <circle cx="${f(claspL.x - r * 0.22)}" cy="${f(claspL.y - r * 0.22)}" r="${f(r * 0.16)}" fill="#fff8d9" opacity=".8"/>
    <circle cx="${f(claspR.x)}" cy="${f(claspR.y)}" r="${f(r)}" fill="url(#${prefix}-gold)" stroke="#5b4214" stroke-width="1.5"/>
    <circle cx="${f(claspR.x)}" cy="${f(claspR.y)}" r="${f(r * 0.56)}" fill="#163b26" stroke="#8b6928" stroke-width="1"/>
    <circle cx="${f(claspR.x - r * 0.22)}" cy="${f(claspR.y - r * 0.22)}" r="${f(r * 0.16)}" fill="#fff8d9" opacity=".8"/>
  </g>`;
}

function renderHelmAndMask(fit: DoomBodyFit, prefix: string): string {
  const { eyeMid, faceW, faceH, eyeDist, headRoll } = fit;
  const rotDeg = (headRoll * 180) / Math.PI;
  const hw = faceW * 0.5;
  const hh = faceH * 0.5;
  const eyeHalfSep = eyeDist * 0.52;
  const eyeW = Math.max(8, faceW * 0.22);
  const eyeH = Math.max(5, faceH * 0.088);

  // Align local coordinate origin directly on eyeMid so eyeholes sit over the real eyes
  return `<g transform="translate(${f(eyeMid.x)} ${f(eyeMid.y)}) rotate(${f(rotDeg)})" filter="url(#${prefix}-shadow)">
    <!-- Outer Latverian Emerald Hood -->
    <path d="M${f(-hw * 1.48)} ${f(hh * 0.54)}
      C${f(-hw * 1.56)} ${f(-hh * 0.15)} ${f(-hw * 1.32)} ${f(-hh * 0.92)} 0 ${f(-hh * 1.46)}
      C${f(hw * 1.32)} ${f(-hh * 0.92)} ${f(hw * 1.56)} ${f(-hh * 0.15)} ${f(hw * 1.48)} ${f(hh * 0.54)}
      C${f(hw * 1.15)} ${f(hh * 1.08)} ${f(hw * 0.6)} ${f(hh * 1.32)} 0 ${f(hh * 1.4)}
      C${f(-hw * 0.6)} ${f(hh * 1.32)} ${f(-hw * 1.15)} ${f(hh * 1.08)} ${f(-hw * 1.48)} ${f(hh * 0.54)} Z"
      fill="url(#${prefix}-emerald)" stroke="#07190f" stroke-width="1.6"/>
    <!-- Inner Hood Cowl Shadow -->
    <path d="M${f(-hw * 1.12)} ${f(hh * 0.42)}
      C${f(-hw * 1.16)} ${f(-hh * 0.25)} ${f(-hw * 0.85)} ${f(-hh * 0.86)} 0 ${f(-hh * 1.02)}
      C${f(hw * 0.85)} ${f(-hh * 0.86)} ${f(hw * 1.16)} ${f(-hh * 0.25)} ${f(hw * 1.12)} ${f(hh * 0.42)}
      C${f(hw * 0.92)} ${f(hh * 0.9)} ${f(hw * 0.44)} ${f(hh * 1.12)} 0 ${f(hh * 1.18)}
      C${f(-hw * 0.44)} ${f(hh * 1.12)} ${f(-hw * 0.92)} ${f(hh * 0.9)} ${f(-hw * 1.12)} ${f(hh * 0.42)} Z"
      fill="#06140c" opacity=".92"/>
    <!-- Steel Faceplate Mask -->
    <path d="M${f(-hw * 0.84)} ${f(-hh * 0.34)}
      L0 ${f(-hh * 0.64)}
      L${f(hw * 0.84)} ${f(-hh * 0.34)}
      L${f(hw * 0.80)} ${f(hh * 0.52)}
      L${f(hw * 0.36)} ${f(hh * 0.96)}
      L0 ${f(hh * 1.04)}
      L${f(-hw * 0.36)} ${f(hh * 0.96)}
      L${f(-hw * 0.80)} ${f(hh * 0.52)} Z"
      fill="url(#${prefix}-steel)" stroke="#2d3438" stroke-width="1.6"/>
    <!-- Cheek & Brow Plates -->
    <path d="M${f(-hw * 0.72)} ${f(-hh * 0.25)} Q0 ${f(-hh * 0.44)} ${f(hw * 0.72)} ${f(-hh * 0.25)}"
      fill="none" stroke="#f5f9fa" stroke-opacity=".55" stroke-width="1.4"/>
    <path d="M${f(-hw * 0.66)} ${f(hh * 0.38)} L${f(-hw * 0.36)} ${f(hh * 0.26)}
      M${f(hw * 0.66)} ${f(hh * 0.38)} L${f(hw * 0.36)} ${f(hh * 0.26)}"
      stroke="#49535a" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Eye Slits aligned directly over EyeL & EyeR -->
    <path d="M${f(-eyeHalfSep - eyeW * 0.56)} ${f(-eyeH * 0.45)}
      L${f(-eyeHalfSep + eyeW * 0.48)} ${f(-eyeH * 0.18)}
      L${f(-eyeHalfSep + eyeW * 0.38)} ${f(eyeH * 0.55)}
      L${f(-eyeHalfSep - eyeW * 0.48)} ${f(eyeH * 0.45)} Z"
      fill="#0d1311" stroke="#31393d" stroke-width="1.3"/>
    <path d="M${f(eyeHalfSep + eyeW * 0.56)} ${f(-eyeH * 0.45)}
      L${f(eyeHalfSep - eyeW * 0.48)} ${f(-eyeH * 0.18)}
      L${f(eyeHalfSep - eyeW * 0.38)} ${f(eyeH * 0.55)}
      L${f(eyeHalfSep + eyeW * 0.48)} ${f(eyeH * 0.45)} Z"
      fill="#0d1311" stroke="#31393d" stroke-width="1.3"/>
    <!-- Subtle Arcane Eye Glints -->
    <ellipse cx="${f(-eyeHalfSep)}" cy="${f(eyeH * 0.1)}" rx="${f(eyeW * 0.18)}" ry="${f(eyeH * 0.22)}" fill="#45ff96" opacity=".62"/>
    <ellipse cx="${f(eyeHalfSep)}" cy="${f(eyeH * 0.1)}" rx="${f(eyeW * 0.18)}" ry="${f(eyeH * 0.22)}" fill="#45ff96" opacity=".62"/>
    <!-- Nose Ridge & Stern Mouth Grill -->
    <path d="M0 ${f(-hh * 0.04)} L${f(-hw * 0.07)} ${f(hh * 0.38)} L${f(hw * 0.11)} ${f(hh * 0.41)}"
      fill="none" stroke="#475158" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M${f(-hw * 0.36)} ${f(hh * 0.62)} L${f(hw * 0.36)} ${f(hh * 0.62)}
      M${f(-hw * 0.26)} ${f(hh * 0.72)} L${f(hw * 0.26)} ${f(hh * 0.72)}"
      stroke="#3b4449" stroke-width="2" stroke-linecap="round"/>
    <!-- Rivets -->
    <g fill="#5b656b">
      <circle cx="${f(-hw * 0.64)}" cy="${f(hh * 0.48)}" r="1.8"/>
      <circle cx="${f(hw * 0.64)}" cy="${f(hh * 0.48)}" r="1.8"/>
      <circle cx="${f(-hw * 0.54)}" cy="${f(-hh * 0.22)}" r="1.8"/>
      <circle cx="${f(hw * 0.54)}" cy="${f(-hh * 0.22)}" r="1.8"/>
    </g>
  </g>`;
}

export interface DoomOverlayLayerSpec {
  id: string;
  svg: string;
  clip: boolean;
  opacity: number;
  shadow: boolean;
}

function wrapSvg(width: number, height: number, prefix: string, inner: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${doomDefs(prefix)}${inner}</svg>`;
}

function svgToDataUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Builds anatomically fitted full-canvas Doctor Doom overlay SVG layers. */
export function buildDoomOverlaySpecs(fit: DoomBodyFit): DoomOverlayLayerSpec[] {
  const { width: w, height: h, shoulderWidth: sw } = fit;
  const specs: DoomOverlayLayerSpec[] = [];

  specs.push({
    id: 'doom-cape-back',
    svg: wrapSvg(w, h, 'dcape', renderCapeBack(fit, 'dcape')),
    clip: false,
    opacity: 0.96,
    shadow: false,
  });

  if (fit.hasLegs) {
    specs.push({
      id: 'doom-legs',
      svg: wrapSvg(w, h, 'dlegs', renderLegs(fit, 'dlegs')),
      clip: false,
      opacity: 0.97,
      shadow: true,
    });
  }

  specs.push({
    id: 'doom-tunic',
    svg: wrapSvg(w, h, 'dtunic', renderTunicAndBelt(fit, 'dtunic')),
    clip: true,
    opacity: 0.98,
    shadow: true,
  });

  const leftArmInner = renderGauntletArm(fit.armLeft, sw, 'darmL');
  const rightArmInner = renderGauntletArm(fit.armRight, sw, 'darmR');
  if (leftArmInner) {
    specs.push({
      id: 'doom-arm-l',
      svg: wrapSvg(w, h, 'darmL', leftArmInner),
      clip: false,
      opacity: 0.98,
      shadow: true,
    });
  }
  if (rightArmInner) {
    specs.push({
      id: 'doom-arm-r',
      svg: wrapSvg(w, h, 'darmR', rightArmInner),
      clip: false,
      opacity: 0.98,
      shadow: true,
    });
  }

  specs.push({
    id: 'doom-clasps',
    svg: wrapSvg(w, h, 'dclasps', renderClaspsAndCollar(fit, 'dclasps')),
    clip: false,
    opacity: 0.99,
    shadow: true,
  });

  specs.push({
    id: 'doom-helm',
    svg: wrapSvg(w, h, 'dhelm', renderHelmAndMask(fit, 'dhelm')),
    clip: false,
    opacity: 0.99,
    shadow: true,
  });

  return specs;
}

/** Builds glowing holographic blueprint wireframe SVG used during "Creating Costume" step. */
export function buildDoomBlueprintSvg(fit: DoomBodyFit): string {
  const { width: w, height: h, sL, sR, hL, hR, shoulderMid, shoulderWidth: sw, torsoHeight: th, eyeMid, faceW, faceH, headRoll } = fit;
  const hw = faceW * 0.5;
  const hh = faceH * 0.5;
  const rotDeg = (headRoll * 180) / Math.PI;
  const hemL = { x: hL.x - sw * 0.16, y: hL.y + th * 0.25 };
  const hemR = { x: hR.x + sw * 0.16, y: hR.y + th * 0.25 };
  const claspL = { x: lerpX(sL.x, shoulderMid.x, 0.22), y: lerpX(sL.y, shoulderMid.y, 0.22) + sw * 0.04 };
  const claspR = { x: lerpX(sR.x, shoulderMid.x, 0.22), y: lerpX(sR.y, shoulderMid.y, 0.22) + sw * 0.04 };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">
    <!-- Cape & Torso Blueprint -->
    <path d="M${f(sL.x - sw * 0.3)} ${f(sL.y)} L${f(sL.x - sw * 0.16)} ${f(sL.y - sw * 0.08)} L${f(shoulderMid.x)} ${f(shoulderMid.y + th * 0.2)} L${f(sR.x + sw * 0.16)} ${f(sR.y - sw * 0.08)} L${f(sR.x + sw * 0.3)} ${f(sR.y)}
      L${f(hemR.x)} ${f(hemR.y)} L${f(hemL.x)} ${f(hemL.y)} Z"
      stroke="#45ff96" stroke-width="2" stroke-dasharray="6 5" opacity=".9"/>
    <!-- Waist Belt Line -->
    <path d="M${f(lerpX(sL.x, hL.x, 0.72))} ${f(lerpX(sL.y, hL.y, 0.72))} L${f(lerpX(sR.x, hR.x, 0.72))} ${f(lerpX(sR.y, hR.y, 0.72))}"
      stroke="#e8c77b" stroke-width="2.5" opacity=".9"/>
    <!-- Clasps Blueprint -->
    <circle cx="${f(claspL.x)}" cy="${f(claspL.y)}" r="${f(clamp(sw * 0.09, 12, 32))}" stroke="#e8c77b" stroke-width="2.2"/>
    <circle cx="${f(claspR.x)}" cy="${f(claspR.y)}" r="${f(clamp(sw * 0.09, 12, 32))}" stroke="#e8c77b" stroke-width="2.2"/>
    <!-- Gauntlet Vector Guides -->
    <path d="M${f(fit.armLeft.shoulder.x)} ${f(fit.armLeft.shoulder.y)} L${f(fit.armLeft.elbow.x)} ${f(fit.armLeft.elbow.y)} L${f(fit.armLeft.wrist.x)} ${f(fit.armLeft.wrist.y)}"
      stroke="#45ff96" stroke-width="2" stroke-dasharray="4 4"/>
    <path d="M${f(fit.armRight.shoulder.x)} ${f(fit.armRight.shoulder.y)} L${f(fit.armRight.elbow.x)} ${f(fit.armRight.elbow.y)} L${f(fit.armRight.wrist.x)} ${f(fit.armRight.wrist.y)}"
      stroke="#45ff96" stroke-width="2" stroke-dasharray="4 4"/>
    <!-- Hood & Faceplate Schematic -->
    <g transform="translate(${f(eyeMid.x)} ${f(eyeMid.y)}) rotate(${f(rotDeg)})">
      <path d="M${f(-hw * 1.45)} ${f(hh * 0.5)} Q${f(-hw * 1.2)} ${f(-hh * 0.9)} 0 ${f(-hh * 1.45)} Q${f(hw * 1.2)} ${f(-hh * 0.9)} ${f(hw * 1.45)} ${f(hh * 0.5)} Q0 ${f(hh * 1.4)} ${f(-hw * 1.45)} ${f(hh * 0.5)} Z"
        stroke="#45ff96" stroke-width="2.2" stroke-dasharray="7 4"/>
      <path d="M${f(-hw * 0.84)} ${f(-hh * 0.34)} L0 ${f(-hh * 0.64)} L${f(hw * 0.84)} ${f(-hh * 0.34)} L${f(hw * 0.80)} ${f(hh * 0.52)} L${f(hw * 0.36)} ${f(hh * 0.96)} L0 ${f(hh * 1.04)} L${f(-hw * 0.36)} ${f(hh * 0.96)} L${f(-hw * 0.80)} ${f(hh * 0.52)} Z"
        stroke="#e8c77b" stroke-width="2"/>
    </g>
  </svg>`;
}

/** Creates glowing emerald contour PNG tracing the person's detected body silhouette. */
export function buildSilhouetteContourDataUrl(maskCanvas: HTMLCanvasElement): string {
  const w = Math.min(360, maskCanvas.width);
  const h = Math.max(1, Math.round((maskCanvas.height / Math.max(1, maskCanvas.width)) * w));
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) return '';
  srcCtx.drawImage(maskCanvas, 0, 0, w, h);
  const px = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return '';
  const outData = outCtx.createImageData(w, h);
  const dst = outData.data;

  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = (y * w + x) * 4;
      const a = px[idx + 3];
      if (a > 120) {
        const up = px[((y - 1) * w + x) * 4 + 3];
        const dn = px[((y + 1) * w + x) * 4 + 3];
        const lf = px[(y * w + (x - 1)) * 4 + 3];
        const rt = px[(y * w + (x + 1)) * 4 + 3];
        const minN = Math.min(up, dn, lf, rt);
        if (minN < 110) {
          dst[idx] = 69;
          dst[idx + 1] = 255;
          dst[idx + 2] = 150;
          dst[idx + 3] = 230;
        } else {
          // Subtle inner scan mesh tint inside silhouette
          dst[idx] = 45;
          dst[idx + 1] = 220;
          dst[idx + 2] = 130;
          dst[idx + 3] = (y % 6 === 0) ? 28 : 10;
        }
      }
    }
  }
  outCtx.putImageData(outData, 0, 0);
  return outCanvas.toDataURL('image/png');
}

export function buildDoomScanArtifacts(
  fit: DoomBodyFit,
  maskCanvas: HTMLCanvasElement,
  specs: DoomOverlayLayerSpec[],
): DoomScanData {
  const { width: w, height: h } = fit;
  const norm = (p: Pt) => ({
    x: clamp(p.x / w, 0, 1),
    y: clamp(p.y / h, 0, 1),
    visible: p.visible,
  });

  const capeAndTunic = specs.filter((s) => s.id === 'doom-cape-back' || s.id === 'doom-legs' || s.id === 'doom-tunic');
  const armsAndClasps = specs.filter((s) => s.id === 'doom-arm-l' || s.id === 'doom-arm-r' || s.id === 'doom-clasps');
  const helmOnly = specs.filter((s) => s.id === 'doom-helm');

  const combineSvgs = (list: DoomOverlayLayerSpec[]) => {
    if (!list.length) return '';
    const embedded = list.map((s) => s.svg).join('');
    return svgToDataUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${embedded}</svg>`,
    );
  };

  return {
    width: w,
    height: h,
    bounds: {
      x: clamp(fit.bounds.x / w, 0, 1),
      y: clamp(fit.bounds.y / h, 0, 1),
      w: clamp(fit.bounds.w / w, 0, 1),
      h: clamp(fit.bounds.h / h, 0, 1),
    },
    contourDataUrl: buildSilhouetteContourDataUrl(maskCanvas),
    blueprintSvgDataUrl: svgToDataUrl(buildDoomBlueprintSvg(fit)),
    bodyMaskDataUrl: maskCanvas.toDataURL('image/png'),
    stageLayers: {
      capeTunicDataUrl: combineSvgs(capeAndTunic),
      armsClaspsDataUrl: combineSvgs(armsAndClasps),
      helmDataUrl: helmOnly[0] ? svgToDataUrl(helmOnly[0].svg) : '',
    },
    points: {
      nose: norm(fit.nose),
      leftEye: norm(fit.eyeL),
      rightEye: norm(fit.eyeR),
      leftShoulder: norm(fit.sL),
      rightShoulder: norm(fit.sR),
      leftElbow: norm(fit.armLeft.elbow),
      rightElbow: norm(fit.armRight.elbow),
      leftWrist: norm(fit.armLeft.wrist),
      rightWrist: norm(fit.armRight.wrist),
      leftHip: norm(fit.hL),
      rightHip: norm(fit.hR),
      ...(fit.hasLegs
        ? {
            leftKnee: norm(fit.legLeft.knee),
            rightKnee: norm(fit.legRight.knee),
          }
        : {}),
      hasLegs: fit.hasLegs,
    },
  };
}
