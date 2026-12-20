import { clamp } from '@/lib/utils';

export type FacingView = 'front' | 'left' | 'right' | 'back';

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

export interface BodyClothMeasurements {
  /** Relative body span inside the frame (0..1), converted into natural display metrics. */
  heightCoveragePct: number;
  estimatedHeightCm: number;
  shoulderSpanPx: number;
  faceWidthPx: number;
  faceHeightPx: number;
  /** Asymmetric face rotation (-1 = turned screen-left, +1 = turned screen-right). */
  faceYaw: number;
  facePitch?: number;
  /** Ambient horizontal light direction (-1 = brighter left, +1 = brighter right). */
  lightBiasX: number;
  ambientLuma: number;
  ambientWarmth: number;
  upperClothHex: string;
  upperClothLuma: number;
  lowerClothHex: string;
  lowerClothLuma: number;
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
  mouthCenter: Pt;
  faceW: number;
  faceH: number;
  faceYaw: number;
  facePitch: number;
  bodyYaw: number;
  headRoll: number;
  armLeft: { shoulder: Pt; elbow: Pt; wrist: Pt; handTip: Pt; handLength: number; handSpan: number };
  armRight: { shoulder: Pt; elbow: Pt; wrist: Pt; handTip: Pt; handLength: number; handSpan: number };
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

function isConfident(lm: PoseLandmark | undefined, minVis = 0.24): lm is PoseLandmark {
  if (!lm) return false;
  if ((lm.visibility ?? 0.5) < minVis) return false;
  return (
    Number.isFinite(lm.x) &&
    Number.isFinite(lm.y) &&
    lm.x > -0.25 &&
    lm.x < 1.25 &&
    lm.y > -0.25 &&
    lm.y < 1.35
  );
}

function toPt(lm: PoseLandmark, width: number, height: number): Pt {
  return { x: lm.x * width, y: lm.y * height, visible: true };
}

/**
 * Extracts screen-oriented anatomical landmarks, 3D face orientation (fused with FaceLandmarker when available),
 * and limb vectors so the Doctor Doom mask & suit follow real-time motion cleanly without lag.
 */
export function extractDoomBodyFit(
  landmarks: PoseLandmark[] | null,
  width: number,
  height: number,
  bounds: { x: number; y: number; w: number; h: number },
  faceLandmarks?: PoseLandmark[] | null,
): DoomBodyFit {
  const hasFaceMesh = Boolean(faceLandmarks && faceLandmarks.length >= 455);
  const fmPt = (idx: number): Pt => ({
    x: (faceLandmarks![idx].x ?? 0.5) * width,
    y: (faceLandmarks![idx].y ?? 0.5) * height,
    visible: true,
  });

  const hasShoulders = Boolean(
    landmarks && isConfident(landmarks[11], 0.16) && isConfident(landmarks[12], 0.16),
  );
  const hasFaceCore =
    hasFaceMesh ||
    Boolean(
      landmarks &&
        (isConfident(landmarks[0], 0.18) ||
          (isConfident(landmarks[2], 0.18) && isConfident(landmarks[5], 0.18))),
    );
  const hasPose = hasShoulders || hasFaceCore;

  // Compute exact 3D eye & face box from 468-pt FaceLandmarker first (highest fidelity), falling back to Pose
  const fmEyeA = hasFaceMesh ? mid(fmPt(33), fmPt(133), true) : null;
  const fmEyeB = hasFaceMesh ? mid(fmPt(362), fmPt(263), true) : null;
  const fmNose = hasFaceMesh ? fmPt(1) : null;
  const fmEyeMid = fmEyeA && fmEyeB ? mid(fmEyeA, fmEyeB, true) : null;
  const fmEyeDist = fmEyeA && fmEyeB ? dist(fmEyeA, fmEyeB) : 0;

  const hasEyes =
    hasFaceMesh || Boolean(landmarks && isConfident(landmarks[2], 0.18) && isConfident(landmarks[5], 0.18));
  const preliminaryFaceCenterX = fmEyeMid
    ? fmEyeMid.x
    : hasEyes
      ? ((landmarks![2].x + landmarks![5].x) * 0.5) * width
      : landmarks && isConfident(landmarks[0], 0.18)
        ? landmarks[0].x * width
        : bounds.x + bounds.w * 0.5;
  const preliminaryFaceCenterY = fmEyeMid
    ? fmEyeMid.y
    : hasEyes
      ? ((landmarks![2].y + landmarks![5].y) * 0.5) * height
      : landmarks && isConfident(landmarks[0], 0.18)
        ? landmarks[0].y * height
        : bounds.y + bounds.h * 0.24;
  const preliminaryEyeDist = fmEyeDist > 4
    ? fmEyeDist
    : hasEyes
      ? Math.max(
          width * 0.024,
          Math.hypot((landmarks![5].x - landmarks![2].x) * width, (landmarks![5].y - landmarks![2].y) * height),
        )
      : bounds.w * 0.12;
  const estShoulderY = Math.min(height * 0.96, preliminaryFaceCenterY + preliminaryEyeDist * 2.85);
  const estHalfShoulder = clamp(preliminaryEyeDist * 3.25, width * 0.08, width * 0.28);

  const rawS11 =
    landmarks && isConfident(landmarks[11], 0.16)
      ? toPt(landmarks[11], width, height)
      : {
          x: hasFaceCore ? preliminaryFaceCenterX + estHalfShoulder : bounds.x + bounds.w * 0.72,
          y: hasFaceCore ? estShoulderY : bounds.y + bounds.h * 0.29,
          visible: false,
        };
  const rawS12 =
    landmarks && isConfident(landmarks[12], 0.16)
      ? toPt(landmarks[12], width, height)
      : {
          x: hasFaceCore ? preliminaryFaceCenterX - estHalfShoulder : bounds.x + bounds.w * 0.28,
          y: hasFaceCore ? estShoulderY : bounds.y + bounds.h * 0.29,
          visible: false,
        };

  const swapShoulders = rawS11.x > rawS12.x;
  const sL = swapShoulders ? rawS12 : rawS11;
  const sR = swapShoulders ? rawS11 : rawS12;

  const shoulderMid = mid(sL, sR, sL.visible || sR.visible || hasFaceCore);
  const rawShoulderSpan = dist(sL, sR);
  const shoulderRoll = clamp(Math.atan2(sR.y - sL.y, sR.x - sL.x), -0.35, 0.35);

  const rawNose = fmNose
    ? fmNose
    : landmarks && isConfident(landmarks[0], 0.18)
      ? toPt(landmarks[0], width, height)
      : {
          x: shoulderMid.x,
          y: Math.max(height * 0.1, shoulderMid.y - Math.max(width * 0.14, rawShoulderSpan) * 0.44),
          visible: false,
        };

  const rawEyeA = fmEyeA
    ? fmEyeA
    : hasEyes
      ? toPt(landmarks![2], width, height)
      : {
          x: rawNose.x - Math.max(width * 0.14, rawShoulderSpan) * 0.085,
          y: rawNose.y - Math.max(width * 0.14, rawShoulderSpan) * 0.075,
          visible: false,
        };
  const rawEyeB = fmEyeB
    ? fmEyeB
    : hasEyes
      ? toPt(landmarks![5], width, height)
      : {
          x: rawNose.x + Math.max(width * 0.14, rawShoulderSpan) * 0.085,
          y: rawNose.y - Math.max(width * 0.14, rawShoulderSpan) * 0.075,
          visible: false,
        };
  const eyeL = rawEyeA.x <= rawEyeB.x ? rawEyeA : rawEyeB;
  const eyeR = rawEyeA.x <= rawEyeB.x ? rawEyeB : rawEyeA;
  const eyeMid = mid(eyeL, eyeR, hasEyes);
  const eyeDist = Math.max(width * 0.022, fmEyeDist || rawShoulderSpan * 0.12, dist(eyeL, eyeR));
  const headRoll = hasEyes
    ? clamp(Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x), -0.52, 0.52)
    : shoulderRoll;

  const hasMouth =
    hasFaceMesh || Boolean(landmarks && isConfident(landmarks[9], 0.22) && isConfident(landmarks[10], 0.22));
  const mouthCenter = hasFaceMesh
    ? mid(fmPt(61), fmPt(291), true)
    : hasMouth
      ? mid(toPt(landmarks![9], width, height), toPt(landmarks![10], width, height), true)
      : { x: rawNose.x, y: rawNose.y + eyeDist * 0.68, visible: false };

  let earSpan = 0;
  let faceYaw = 0;
  let facePitch = 0;
  let meshFaceW = 0;
  let meshFaceH = 0;

  if (hasFaceMesh) {
    const chL = fmPt(234);
    const chR = fmPt(454);
    const browTop = fmPt(10);
    const chinBot = fmPt(152);
    meshFaceW = dist(chL, chR) * 1.08;
    meshFaceH = dist(browTop, chinBot) * 1.14;
    const chMidX = (chL.x + chR.x) * 0.5;
    faceYaw = clamp(((rawNose.x - chMidX) / Math.max(12, meshFaceW * 0.44)) * 1.1, -0.62, 0.62);
    facePitch = clamp((rawNose.y - (eyeMid.y + meshFaceH * 0.17)) / Math.max(12, meshFaceH * 0.34), -0.35, 0.35);
  } else {
    const hasEars = Boolean(landmarks && isConfident(landmarks[7], 0.2) && isConfident(landmarks[8], 0.2));
    if (hasEars) {
      const eA = toPt(landmarks![7], width, height);
      const eB = toPt(landmarks![8], width, height);
      const earL = eA.x <= eB.x ? eA : eB;
      const earR = eA.x <= eB.x ? eB : eA;
      earSpan = dist(earL, earR);
      if (earSpan > 16) {
        faceYaw = clamp(((rawNose.x - (earL.x + earR.x) * 0.5) / (earSpan * 0.5)) * 1.15, -0.55, 0.55);
      }
    } else if (hasEyes) {
      faceYaw = clamp((rawNose.x - eyeMid.x) / Math.max(12, eyeDist), -0.45, 0.45);
    }
  }

  const eyeToMouth = Math.max(eyeDist * 0.65, dist(eyeMid, mouthCenter));
  const rawFaceW =
    meshFaceW > 12
      ? meshFaceW
      : earSpan > eyeDist * 1.4
        ? earSpan * 1.14
        : hasEyes
          ? eyeDist * 2.95
          : Math.max(width * 0.14, rawShoulderSpan) * 0.44;
  // Lock shoulderWidth to actual tracked pose shoulders (never let noisy room bounds inflate cape past shoulders!)
  const shoulderWidth = hasPose
    ? clamp(Math.max(rawShoulderSpan, rawFaceW * 1.78), width * 0.11, width * 0.68)
    : clamp(Math.max(width * 0.15, bounds.w * 0.34, rawShoulderSpan), width * 0.14, rawFaceW * 2.65);
  const faceW = clamp(rawFaceW, shoulderWidth * 0.30, Math.min(width * 0.58, shoulderWidth * 0.74));
  const faceH =
    meshFaceH > 12
      ? clamp(meshFaceH, faceW * 1.12, faceW * 1.60)
      : clamp(eyeToMouth * 2.38, faceW * 1.15, faceW * 1.56);

  // Hips & torso
  const rawH23 = landmarks && isConfident(landmarks[23], 0.24) ? toPt(landmarks[23], width, height) : null;
  const rawH24 = landmarks && isConfident(landmarks[24], 0.24) ? toPt(landmarks[24], width, height) : null;
  const hasHips = Boolean(
    rawH23 && rawH24 && rawH23.y < height * 1.06 && rawH24.y < height * 1.06 && rawH23.y > shoulderMid.y + 20,
  );

  let hL: Pt;
  let hR: Pt;
  if (hasHips && rawH23 && rawH24) {
    hL = rawH23.x <= rawH24.x ? rawH23 : rawH24;
    hR = rawH23.x <= rawH24.x ? rawH24 : rawH23;
  } else {
    const estH = shoulderWidth * 1.38;
    const dx = -Math.sin(shoulderRoll) * estH;
    const dy = Math.cos(shoulderRoll) * estH;
    const hwEst = shoulderWidth * 0.82;
    const hx = shoulderMid.x + dx;
    const hy = shoulderMid.y + dy;
    hL = { x: hx - Math.cos(shoulderRoll) * hwEst * 0.5, y: hy - Math.sin(shoulderRoll) * hwEst * 0.5, visible: false };
    hR = { x: hx + Math.cos(shoulderRoll) * hwEst * 0.5, y: hy + Math.sin(shoulderRoll) * hwEst * 0.5, visible: false };
  }

  const hipMid = mid(hL, hR, hasHips);
  const hipWidth = clamp(dist(hL, hR), shoulderWidth * 0.56, shoulderWidth * 1.14);
  const torsoHeight = clamp(dist(shoulderMid, hipMid), shoulderWidth * 0.9, shoulderWidth * 2.08);

  const pairArm = (
    shIdx: 11 | 12,
    elIdx: 13 | 14,
    wrIdx: 15 | 16,
    pkIdx: 17 | 18,
    ixIdx: 19 | 20,
    thIdx: 21 | 22,
    shPt: Pt,
    sideDir: -1 | 1,
  ) => {
    const elbowLm = landmarks?.[elIdx];
    const wristLm = landmarks?.[wrIdx];
    const pinkyLm = landmarks?.[pkIdx];
    const indexLm = landmarks?.[ixIdx];
    const thumbLm = landmarks?.[thIdx];
    const elOk = Boolean(elbowLm && isConfident(elbowLm, 0.18) && elbowLm.y * height < height * 1.12);
    const wrOk = Boolean(wristLm && isConfident(wristLm, 0.18) && wristLm.y * height < height * 1.12);
    const elbow: Pt = elOk
      ? toPt(elbowLm!, width, height)
      : {
          x: shPt.x + sideDir * shoulderWidth * 0.18,
          y: shPt.y + torsoHeight * 0.50,
          visible: false,
        };
    const wrist: Pt = wrOk
      ? toPt(wristLm!, width, height)
      : {
          x: elbow.x + sideDir * shoulderWidth * 0.05,
          y: elbow.y + torsoHeight * 0.46,
          visible: false,
        };

    // Estimate real finger-tip reach & palm width from Pose hand landmarks (17-22).
    // Pose index/pinky land near the knuckles (~55% of full wrist-to-fingertip length),
    // so projecting by 1.85× reliably covers outstretched fingers even close to the lens.
    const elbowToWrist = Math.max(24, dist(elbow, wrist));
    const pkOk = Boolean(pinkyLm && isConfident(pinkyLm, 0.16));
    const ixOk = Boolean(indexLm && isConfident(indexLm, 0.16));
    const thOk = Boolean(thumbLm && isConfident(thumbLm, 0.16));
    let handTip: Pt;
    let handLength = Math.max(elbowToWrist * 0.62, shoulderWidth * 0.34);
    let handSpan = Math.max(handLength * 0.56, shoulderWidth * 0.22);

    if (wrOk && (pkOk || ixOk)) {
      const pPt = pkOk ? toPt(pinkyLm!, width, height) : toPt(indexLm!, width, height);
      const iPt = ixOk ? toPt(indexLm!, width, height) : toPt(pinkyLm!, width, height);
      const knuckleMid = mid(pPt, iPt, true);
      const vx = knuckleMid.x - wrist.x;
      const vy = knuckleMid.y - wrist.y;
      const knuckleDist = Math.hypot(vx, vy);
      if (knuckleDist > 6) {
        const reachMult = 1.88;
        handTip = {
          x: wrist.x + vx * reachMult,
          y: wrist.y + vy * reachMult,
          visible: true,
        };
        handLength = clamp(knuckleDist * reachMult, elbowToWrist * 0.56, Math.max(width, height) * 0.48);
      } else {
        const fDirX = (wrist.x - elbow.x) / elbowToWrist;
        const fDirY = (wrist.y - elbow.y) / elbowToWrist;
        handTip = { x: wrist.x + fDirX * handLength, y: wrist.y + fDirY * handLength, visible: false };
      }
      if (pkOk && ixOk) {
        const knuckleSpan = dist(pPt, iPt);
        const thumbSpan = thOk ? dist(pPt, toPt(thumbLm!, width, height)) : 0;
        handSpan = clamp(Math.max(knuckleSpan * 1.45, thumbSpan * 1.08), handLength * 0.46, handLength * 1.15);
      }
    } else {
      const fDirX = (wrist.x - elbow.x) / elbowToWrist;
      const fDirY = (wrist.y - elbow.y) / elbowToWrist;
      handTip = { x: wrist.x + fDirX * handLength, y: wrist.y + fDirY * handLength, visible: false };
    }

    return { shoulder: shPt, elbow, wrist, handTip, handLength, handSpan };
  };

  const armLeft = swapShoulders
    ? pairArm(12, 14, 16, 18, 20, 22, sL, -1)
    : pairArm(11, 13, 15, 17, 19, 21, sL, -1);
  const armRight = swapShoulders
    ? pairArm(11, 13, 15, 17, 19, 21, sR, 1)
    : pairArm(12, 14, 16, 18, 20, 22, sR, 1);

  const k25 = landmarks?.[25];
  const k26 = landmarks?.[26];
  const a27 = landmarks?.[27];
  const a28 = landmarks?.[28];
  const kneesConfident = Boolean(
    hasHips &&
      k25 &&
      k26 &&
      isConfident(k25, 0.50) &&
      isConfident(k26, 0.50) &&
      k25.y > hL.y / height + 0.04 &&
      k26.y > hR.y / height + 0.04 &&
      k25.y < 0.94 &&
      k26.y < 0.94,
  );
  const anklesConfident = Boolean(
    a27 &&
      a28 &&
      isConfident(a27, 0.42) &&
      isConfident(a28, 0.42) &&
      k25 &&
      k26 &&
      a27.y > k25.y + 0.05 &&
      a28.y > k26.y + 0.05 &&
      a27.y < 1.04 &&
      a28.y < 1.04,
  );
  const hasLegs = Boolean(kneesConfident && anklesConfident);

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

  const shoulderZDelta =
    landmarks &&
    typeof landmarks[11]?.z === 'number' &&
    typeof landmarks[12]?.z === 'number'
      ? (swapShoulders ? landmarks[11].z! - landmarks[12].z! : landmarks[12].z! - landmarks[11].z!)
      : 0;
  const bodyYaw = clamp(
    hasFaceMesh || hasEyes
      ? faceYaw * 0.78 + clamp(shoulderZDelta * 1.4, -0.5, 0.5) * 0.22
      : clamp(shoulderZDelta * 2.1, -0.95, 0.95),
    -1,
    1,
  );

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
    mouthCenter,
    faceW,
    faceH,
    faceYaw,
    facePitch,
    bodyYaw,
    headRoll,
    armLeft,
    armRight,
    legLeft,
    legRight,
    hasLegs,
    hasPose,
  };
}
