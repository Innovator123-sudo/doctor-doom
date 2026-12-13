import {
  extractDoomBodyFit,
  type BodyClothMeasurements,
  type DoomBodyFit,
  type PoseLandmark,
} from '@/lib/doom/bodyFit';
import { clamp } from '@/lib/utils';

type PoseVideoRunner = {
  detectForVideo: (
    video: TexImageSource,
    timestampMs: number,
  ) => { landmarks?: PoseLandmark[][] };
  close?: () => void;
};

type FaceVideoRunner = {
  detectForVideo: (
    video: TexImageSource,
    timestampMs: number,
  ) => { faceLandmarks?: PoseLandmark[][] };
  close?: () => void;
};

type HandVideoRunner = {
  detectForVideo: (
    video: TexImageSource,
    timestampMs: number,
  ) => { landmarks?: PoseLandmark[][] };
  close?: () => void;
};

type SegmentVideoRunner = {
  segmentForVideo: (
    video: TexImageSource,
    timestampMs: number,
  ) => {
    confidenceMasks?: { width: number; height: number; getAsFloat32Array: () => Float32Array; close?: () => void }[];
    categoryMask?: { close?: () => void };
  };
  close?: () => void;
};

export interface BodyScanFrame {
  fit: DoomBodyFit;
  measurements: BodyClothMeasurements;
  landmarks: PoseLandmark[] | null;
  personFound: boolean;
  confidence: number;
  handSnapDetected: boolean;
  handPinchArmed: boolean;
  maskCanvas: HTMLCanvasElement;
  contourCanvas: HTMLCanvasElement;
}

function rgbToHex(r: number, g: number, b: number) {
  return (
    '#' +
    [r, g, b]
      .map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

export class DoomBodyTracker {
  private fileset: unknown = null;
  private poseVideo: PoseVideoRunner | null = null;
  private faceVideo: FaceVideoRunner | null = null;
  private handVideo: HandVideoRunner | null = null;
  private segVideo: SegmentVideoRunner | null = null;
  private loadingPromise: Promise<void> | null = null;
  private smoothed: PoseLandmark[] | null = null;
  private faceSmoothed: PoseLandmark[] | null = null;
  private lastPoseAt = 0;
  private lastFaceAt = 0;
  private lastMaskTime = 0;
  private lastQuickLuma = 0.45;
  private lastValidBounds: { x: number; y: number; w: number; h: number } | null = null;
  private pinchArmedAt = 0;
  private pinchMinRatio = 1;
  private prevPinchRatio = 1;
  private lastHandSnapAt = 0;

  private mlBoostCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private maskSmall = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private maskCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private contourCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private prevMaskArr: Float32Array | null = null;
  private initPromise: Promise<boolean> | null = null;

  async init(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (this.poseVideo || this.faceVideo || this.segVideo) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      if (!this.loadingPromise) {
        this.loadingPromise = (async () => {
          const vision = await import('@mediapipe/tasks-vision');
          this.fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm');
        })();
      }
      await this.loadingPromise;
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = this.fileset as Parameters<typeof vision.PoseLandmarker.createFromOptions>[0];

      if (!this.poseVideo) {
        const opts = (modelAssetPath: string, delegate: 'GPU' | 'CPU') => ({
          baseOptions: { modelAssetPath, delegate },
          runningMode: 'VIDEO' as const,
          numPoses: 1,
          minPoseDetectionConfidence: 0.22,
          minPosePresenceConfidence: 0.22,
          minTrackingConfidence: 0.22,
          outputSegmentationMasks: false,
        });
        const candidates: [string, 'GPU' | 'CPU'][] = [
          ['/mediapipe/models/pose_landmarker_full.task', 'GPU'],
          ['/mediapipe/models/pose_landmarker_full.task', 'CPU'],
          ['/mediapipe/models/pose_landmarker_lite.task', 'GPU'],
          ['/mediapipe/models/pose_landmarker_lite.task', 'CPU'],
        ];
        for (const [modelPath, delegate] of candidates) {
          try {
            this.poseVideo = (await vision.PoseLandmarker.createFromOptions(
              fileset,
              opts(modelPath, delegate),
            )) as never;
            break;
          } catch {
            this.poseVideo = null;
          }
        }
      }

      if (!this.faceVideo) {
        const fOpts = (delegate: 'GPU' | 'CPU') => ({
          baseOptions: { modelAssetPath: '/mediapipe/models/face_landmarker.task', delegate },
          runningMode: 'VIDEO' as const,
          numFaces: 1,
          minFaceDetectionConfidence: 0.25,
          minFacePresenceConfidence: 0.25,
          minTrackingConfidence: 0.25,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: false,
        });
        try {
          this.faceVideo = (await vision.FaceLandmarker.createFromOptions(fileset, fOpts('GPU'))) as never;
        } catch {
          try {
            this.faceVideo = (await vision.FaceLandmarker.createFromOptions(fileset, fOpts('CPU'))) as never;
          } catch {
            this.faceVideo = null;
          }
        }
      }

      if (!this.handVideo) {
        const hOpts = (delegate: 'GPU' | 'CPU') => ({
          baseOptions: { modelAssetPath: '/mediapipe/models/hand_landmarker.task', delegate },
          runningMode: 'VIDEO' as const,
          numHands: 2,
          minHandDetectionConfidence: 0.3,
          minHandPresenceConfidence: 0.3,
          minTrackingConfidence: 0.3,
        });
        try {
          this.handVideo = (await vision.HandLandmarker.createFromOptions(fileset, hOpts('GPU'))) as never;
        } catch {
          try {
            this.handVideo = (await vision.HandLandmarker.createFromOptions(fileset, hOpts('CPU'))) as never;
          } catch {
            this.handVideo = null;
          }
        }
      }

      if (!this.segVideo) {
        const opts = (delegate: 'GPU' | 'CPU') => ({
          baseOptions: { modelAssetPath: '/mediapipe/models/selfie_segmenter.tflite', delegate },
          runningMode: 'VIDEO' as const,
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        });
        try {
          this.segVideo = (await vision.ImageSegmenter.createFromOptions(fileset, opts('GPU'))) as never;
        } catch {
          try {
            this.segVideo = (await vision.ImageSegmenter.createFromOptions(fileset, opts('CPU'))) as never;
          } catch {
            this.segVideo = null;
          }
        }
      }

      return Boolean(this.poseVideo || this.faceVideo || this.segVideo);
    })().catch(() => {
      this.initPromise = null;
      return false;
    });

    return this.initPromise;
  }

  isReady(): boolean {
    return Boolean(this.poseVideo || this.faceVideo || this.segVideo);
  }

  resetSmoothing() {
    this.smoothed = null;
    this.faceSmoothed = null;
    this.prevMaskArr = null;
    this.lastPoseAt = 0;
    this.lastFaceAt = 0;
    this.lastValidBounds = null;
    this.pinchArmedAt = 0;
    this.pinchMinRatio = 1;
    this.prevPinchRatio = 1;
  }

  private prepareMlInput(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
    const ml = this.mlBoostCanvas;
    if (!ml) return sourceCanvas;
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    if (ml.width !== w || ml.height !== h) {
      ml.width = w;
      ml.height = h;
    }
    const ctx = ml.getContext('2d');
    if (!ctx) return sourceCanvas;

    // Boost dim indoor webcam frames so Pose & SelfieSegmenter track dark clothes & faces reliably
    if (this.lastQuickLuma < 0.42) {
      const gain = clamp(1.25 + (0.42 - this.lastQuickLuma) * 2.5, 1.0, 2.45);
      ctx.filter = `brightness(${gain.toFixed(2)}) contrast(1.20)`;
      ctx.drawImage(sourceCanvas, 0, 0, w, h);
      ctx.filter = 'none';
      return ml;
    }
    return sourceCanvas;
  }

  private smoothLandmarks(raw: PoseLandmark[] | null, now: number): PoseLandmark[] | null {
    // Reject absurd pose detections where nose & shoulders collapse into an outer edge noise spike
    if (raw && raw.length >= 13) {
      const nose = raw[0];
      const s11 = raw[11];
      const s12 = raw[12];
      const hasAnyCore =
        (nose && (nose.visibility ?? 0) > 0.18) ||
        (s11 && (s11.visibility ?? 0) > 0.18 && s12 && (s12.visibility ?? 0) > 0.18);
      if (!hasAnyCore) raw = null;
    }

    if (!raw || raw.length === 0) {
      // Short 240ms hold bridges 1-2 frame motion blurs without ever freezing in an old spot!
      if (this.smoothed && now - this.lastPoseAt < 240) return this.smoothed;
      return null;
    }

    this.lastPoseAt = now;
    if (!this.smoothed || this.smoothed.length !== raw.length) {
      this.smoothed = raw.map((lm) => ({ ...lm }));
      return this.smoothed;
    }

    this.smoothed = raw.map((lm, i) => {
      const prev = this.smoothed![i];
      const delta = Math.hypot(lm.x - prev.x, lm.y - prev.y);
      const alpha = delta > 0.025 ? 0.9 : delta > 0.008 ? 0.72 : 0.48;
      return {
        x: prev.x + (lm.x - prev.x) * alpha,
        y: prev.y + (lm.y - prev.y) * alpha,
        z: lm.z ?? prev.z,
        visibility: lm.visibility ?? prev.visibility,
      };
    });
    return this.smoothed;
  }

  private smoothFaceLandmarks(raw: PoseLandmark[] | null, now: number): PoseLandmark[] | null {
    if (!raw || raw.length < 455) {
      if (this.faceSmoothed && now - this.lastFaceAt < 220) return this.faceSmoothed;
      return null;
    }
    this.lastFaceAt = now;
    if (!this.faceSmoothed || this.faceSmoothed.length !== raw.length) {
      this.faceSmoothed = raw.map((lm) => ({ ...lm }));
      return this.faceSmoothed;
    }
    const noseD = Math.hypot(raw[1].x - this.faceSmoothed[1].x, raw[1].y - this.faceSmoothed[1].y);
    const alpha = noseD > 0.02 ? 0.92 : noseD > 0.005 ? 0.76 : 0.56;
    for (let i = 0; i < raw.length; i += 1) {
      const p = this.faceSmoothed[i];
      const c = raw[i];
      p.x += (c.x - p.x) * alpha;
      p.y += (c.y - p.y) * alpha;
      p.z = (p.z ?? 0) + ((c.z ?? 0) - (p.z ?? 0)) * alpha;
    }
    return this.faceSmoothed;
  }

  private detectFingerSnap(hands: PoseLandmark[][] | undefined, now: number): { snapped: boolean; armed: boolean } {
    if (!hands || hands.length === 0) {
      if (now - this.pinchArmedAt > 360) this.pinchArmedAt = 0;
      return { snapped: false, armed: this.pinchArmedAt > 0 };
    }
    let bestPinch = 2.0;
    for (const hand of hands) {
      if (hand.length < 13) continue;
      const palm = Math.max(0.03, Math.hypot(hand[0].x - hand[9].x, hand[0].y - hand[9].y));
      const dMid = Math.hypot(hand[4].x - hand[12].x, hand[4].y - hand[12].y) / palm;
      const dIdx = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y) / palm;
      const ratio = Math.min(dMid, dIdx);
      if (ratio < bestPinch) bestPinch = ratio;
    }

    let snapped = false;
    if (bestPinch < 0.45) {
      this.pinchArmedAt = now;
      this.pinchMinRatio = Math.min(this.pinchMinRatio, bestPinch);
    } else if (
      this.pinchArmedAt > 0 &&
      now - this.pinchArmedAt < 380 &&
      now - this.lastHandSnapAt > 1200 &&
      bestPinch > 0.72 &&
      (bestPinch - this.prevPinchRatio > 0.16 || bestPinch - this.pinchMinRatio > 0.30)
    ) {
      snapped = true;
      this.lastHandSnapAt = now;
      this.pinchArmedAt = 0;
      this.pinchMinRatio = 1;
    } else if (now - this.pinchArmedAt > 380) {
      this.pinchArmedAt = 0;
      this.pinchMinRatio = 1;
    }
    this.prevPinchRatio = bestPinch;
    return { snapped, armed: this.pinchArmedAt > 0 };
  }

  private updateMasks(
    conf: Float32Array | null,
    mw: number,
    mh: number,
    width: number,
    height: number,
    poseLandmarks: PoseLandmark[] | null,
  ): { bounds: { x: number; y: number; w: number; h: number }; personCoverage: number } {
    const maskCanvas = this.maskCanvas!;
    const contourCanvas = this.contourCanvas!;
    const small = this.maskSmall!;
    const maskW = Math.min(384, width);
    const maskH = Math.max(1, Math.round((height / Math.max(1, width)) * maskW));

    if (maskCanvas.width !== maskW || maskCanvas.height !== maskH) {
      maskCanvas.width = maskW;
      maskCanvas.height = maskH;
    }

    const cw = Math.min(180, width);
    const ch = Math.max(1, Math.round((height / Math.max(1, width)) * cw));
    if (contourCanvas.width !== cw || contourCanvas.height !== ch) {
      contourCanvas.width = cw;
      contourCanvas.height = ch;
    }

    const maskCtx = maskCanvas.getContext('2d')!;
    const contourCtx = contourCanvas.getContext('2d')!;

    const safeDefaultBounds = this.lastValidBounds ?? {
      x: width * 0.22,
      y: height * 0.08,
      w: width * 0.56,
      h: height * 0.88,
    };

    if (!conf || mw <= 0 || mh <= 0) {
      // Keep last valid mask cleanly instead of wiping & blinking to a fallback ellipse!
      if (!this.lastValidBounds) {
        maskCtx.clearRect(0, 0, maskW, maskH);
        maskCtx.fillStyle = '#fff';
        maskCtx.beginPath();
        maskCtx.ellipse(
          (safeDefaultBounds.x + safeDefaultBounds.w * 0.5) * (maskW / width),
          (safeDefaultBounds.y + safeDefaultBounds.h * 0.52) * (maskH / height),
          safeDefaultBounds.w * 0.48 * (maskW / width),
          safeDefaultBounds.h * 0.48 * (maskH / height),
          0,
          0,
          Math.PI * 2,
        );
        maskCtx.fill();
      }
      return { bounds: safeDefaultBounds, personCoverage: 0.36 };
    }

    maskCtx.clearRect(0, 0, maskW, maskH);
    contourCtx.clearRect(0, 0, cw, ch);

    small.width = mw;
    small.height = mh;
    const sCtx = small.getContext('2d')!;
    const imgData = sCtx.createImageData(mw, mh);
    const px = imgData.data;

    if (!this.prevMaskArr || this.prevMaskArr.length !== conf.length) {
      this.prevMaskArr = new Float32Array(conf);
    } else {
      for (let i = 0; i < conf.length; i += 1) {
        this.prevMaskArr[i] = this.prevMaskArr[i] * 0.35 + conf[i] * 0.65;
      }
    }
    const vals = this.prevMaskArr;

    // Detect inverted segmentation only when pose wasn't guiding center
    let centerSum = 0;
    let centerN = 0;
    let edgeSum = 0;
    let edgeN = 0;
    for (let y = 0; y < mh; y += 2) {
      for (let x = 0; x < mw; x += 2) {
        const v = vals[y * mw + x];
        if (x > mw * 0.25 && x < mw * 0.75 && y > mh * 0.2 && y < mh * 0.85) {
          centerSum += v;
          centerN += 1;
        } else if (x < mw * 0.08 || x > mw * 0.92) {
          edgeSum += v;
          edgeN += 1;
        }
      }
    }
    const inverted =
      centerN > 0 && edgeN > 0 && centerSum / centerN < 0.28 && edgeSum / edgeN > 0.55;

    let sum = 0;
    let minX = mw;
    let minY = mh;
    let maxX = 0;
    let maxY = 0;
    let found = 0;

    for (let y = 0; y < mh; y += 1) {
      for (let x = 0; x < mw; x += 1) {
        const idx = y * mw + x;
        const raw = inverted ? 1 - vals[idx] : vals[idx];
        const t = Math.max(0, Math.min(1, (raw - 0.16) / 0.5));
        const smooth = t * t * (3 - 2 * t);
        sum += smooth;
        if (smooth > 0.48) {
          found += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        const o = idx * 4;
        px[o] = 255;
        px[o + 1] = 255;
        px[o + 2] = 255;
        px[o + 3] = Math.round(smooth * 255);
      }
    }

    sCtx.putImageData(imgData, 0, 0);
    maskCtx.imageSmoothingEnabled = true;
    maskCtx.imageSmoothingQuality = 'high';
    maskCtx.drawImage(small, 0, 0, maskW, maskH);

    contourCtx.drawImage(small, 0, 0, cw, ch);
    const cData = contourCtx.getImageData(0, 0, cw, ch);
    const cd = cData.data;
    const edgeOut = contourCtx.createImageData(cw, ch);
    const ed = edgeOut.data;
    for (let y = 1; y < ch - 1; y += 1) {
      for (let x = 1; x < cw - 1; x += 1) {
        const o = (y * cw + x) * 4;
        if (cd[o + 3] > 125) {
          const minN = Math.min(
            cd[((y - 1) * cw + x) * 4 + 3],
            cd[((y + 1) * cw + x) * 4 + 3],
            cd[(y * cw + x - 1) * 4 + 3],
            cd[(y * cw + x + 1) * 4 + 3],
          );
          if (minN < 110) {
            ed[o] = 69;
            ed[o + 1] = 255;
            ed[o + 2] = 150;
            ed[o + 3] = 235;
          } else {
            ed[o] = 45;
            ed[o + 1] = 225;
            ed[o + 2] = 135;
            ed[o + 3] = y % 5 === 0 ? 32 : 10;
          }
        }
      }
    }
    contourCtx.putImageData(edgeOut, 0, 0);

    let bounds = safeDefaultBounds;
    if (found > 24) {
      const candidate = {
        x: (minX / mw) * width,
        y: (minY / mh) * height,
        w: Math.max(20, ((maxX - minX) / mw) * width),
        h: Math.max(20, ((maxY - minY) / mh) * height),
      };
      const centerXFrac = (candidate.x + candidate.w * 0.5) / width;
      const widthFrac = candidate.w / width;
      // Reject narrow bright doorway/edge strips when pose is missing (tuned for both 16:9 widescreen & portrait)
      const looksLikeSideDoorway =
        !poseLandmarks && (widthFrac < 0.16 || centerXFrac > 0.82 || centerXFrac < 0.18);

      if (!looksLikeSideDoorway) {
        bounds = candidate;
        this.lastValidBounds = candidate;
      } else {
        maskCtx.clearRect(0, 0, maskW, maskH);
        maskCtx.fillStyle = '#fff';
        maskCtx.beginPath();
        maskCtx.ellipse(
          (safeDefaultBounds.x + safeDefaultBounds.w * 0.5) * (maskW / width),
          (safeDefaultBounds.y + safeDefaultBounds.h * 0.52) * (maskH / height),
          safeDefaultBounds.w * 0.48 * (maskW / width),
          safeDefaultBounds.h * 0.48 * (maskH / height),
          0,
          0,
          Math.PI * 2,
        );
        maskCtx.fill();
      }
    }

    return { bounds, personCoverage: sum / Math.max(1, conf.length) };
  }

  private measureBodyAndCloth(canvas: HTMLCanvasElement, fit: DoomBodyFit, outW: number, outH: number): BodyClothMeasurements {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const w = canvas.width;
    const h = canvas.height;
    const sx = w / Math.max(1, outW);
    const sy = h / Math.max(1, outH);
    const fallback: BodyClothMeasurements = {
      heightCoveragePct: Math.round((fit.bounds.h / Math.max(1, outH)) * 100),
      estimatedHeightCm: 174,
      shoulderSpanPx: Math.round(fit.shoulderWidth),
      faceWidthPx: Math.round(fit.faceW),
      faceHeightPx: Math.round(fit.faceH),
      faceYaw: fit.faceYaw,
      lightBiasX: 0,
      ambientLuma: 0.45,
      ambientWarmth: 0,
      upperClothHex: '#2c353d',
      upperClothLuma: 0.35,
      lowerClothHex: '#1f242c',
      lowerClothLuma: 0.25,
    };
    if (!ctx) return fallback;

    const img = ctx.getImageData(0, 0, w, h).data;

    let lumaSum = 0;
    let warmSum = 0;
    let ambN = 0;
    const step = Math.max(1, Math.floor((w * h) / 72)) * 4;
    for (let i = 0; i < img.length; i += step) {
      const r = img[i];
      const g = img[i + 1];
      const b = img[i + 2];
      lumaSum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      warmSum += (r - b) / 255;
      ambN += 1;
    }
    const ambientLuma = ambN ? lumaSum / ambN : 0.45;
    this.lastQuickLuma = ambientLuma;

    const samplePatch = (cx: number, cy: number, rx: number, ry: number) => {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sl = 0;
      let count = 0;
      const x0 = clamp(Math.round(cx - rx), 0, w - 1);
      const x1 = clamp(Math.round(cx + rx), 0, w - 1);
      const y0 = clamp(Math.round(cy - ry), 0, h - 1);
      const y1 = clamp(Math.round(cy + ry), 0, h - 1);
      const sx = Math.max(2, Math.round((x1 - x0) / 5));
      const sy = Math.max(2, Math.round((y1 - y0) / 5));
      for (let y = y0; y <= y1; y += sy) {
        for (let x = x0; x <= x1; x += sx) {
          const o = (y * w + x) * 4;
          const r = img[o];
          const g = img[o + 1];
          const b = img[o + 2];
          sr += r;
          sg += g;
          sb += b;
          sl += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          count += 1;
        }
      }
      if (!count) return { hex: '#2a3038', luma: 0.3 };
      return {
        hex: rgbToHex(sr / count, sg / count, sb / count),
        luma: sl / count,
      };
    };

    const leftCheek = samplePatch(
      (fit.eyeMid.x - fit.faceW * 0.24) * sx,
      (fit.eyeMid.y + fit.faceH * 0.16) * sy,
      fit.faceW * 0.1 * sx,
      fit.faceH * 0.1 * sy,
    );
    const rightCheek = samplePatch(
      (fit.eyeMid.x + fit.faceW * 0.24) * sx,
      (fit.eyeMid.y + fit.faceH * 0.16) * sy,
      fit.faceW * 0.1 * sx,
      fit.faceH * 0.1 * sy,
    );
    const lightBiasX = clamp((rightCheek.luma - leftCheek.luma) * 3.2, -1, 1);

    const upperCenterY = (fit.shoulderMid.y + fit.torsoHeight * 0.36) * sy;
    const lowerCenterY = Math.min(h - 4, (fit.shoulderMid.y + fit.torsoHeight * 0.92) * sy);
    const upperPatch = samplePatch(
      fit.shoulderMid.x * sx,
      upperCenterY,
      fit.shoulderWidth * 0.24 * sx,
      fit.torsoHeight * 0.16 * sy,
    );
    const lowerPatch = samplePatch(
      fit.hipMid.x * sx,
      lowerCenterY,
      fit.hipWidth * 0.25 * sx,
      fit.torsoHeight * 0.14 * sy,
    );

    const headRatio = fit.faceH / Math.max(20, fit.torsoHeight);
    const estimatedHeightCm = clamp(Math.round(162 + (1 / Math.max(0.28, headRatio)) * 4.8), 156, 194);

    return {
      heightCoveragePct: clamp(Math.round((fit.bounds.h / Math.max(1, outH)) * 100), 12, 100),
      estimatedHeightCm,
      shoulderSpanPx: Math.round(fit.shoulderWidth),
      faceWidthPx: Math.round(fit.faceW),
      faceHeightPx: Math.round(fit.faceH),
      faceYaw: fit.faceYaw,
      lightBiasX,
      ambientLuma,
      ambientWarmth: ambN ? warmSum / ambN : 0,
      upperClothHex: upperPatch.hex,
      upperClothLuma: upperPatch.luma,
      lowerClothHex: lowerPatch.hex,
      lowerClothLuma: lowerPatch.luma,
    };
  }

  scanFrame(
    sourceCanvas: HTMLCanvasElement,
    timestampMs: number,
    targetWidth?: number,
    targetHeight?: number,
    enableHands = false,
  ): BodyScanFrame {
    const outW = targetWidth ?? sourceCanvas.width;
    const outH = targetHeight ?? sourceCanvas.height;
    const mlInput = this.prepareMlInput(sourceCanvas);

    let rawLandmarks: PoseLandmark[] | null = null;
    try {
      if (this.poseVideo) {
        const res = this.poseVideo.detectForVideo(mlInput, timestampMs);
        rawLandmarks = res.landmarks?.[0] ?? null;
      }
    } catch {
      rawLandmarks = null;
    }

    let rawFace: PoseLandmark[] | null = null;
    try {
      if (this.faceVideo) {
        const fres = this.faceVideo.detectForVideo(mlInput, timestampMs);
        rawFace = fres.faceLandmarks?.[0] ?? null;
      }
    } catch {
      rawFace = null;
    }

    let handSnap = { snapped: false, armed: false };
    if (enableHands && this.handVideo) {
      try {
        const hres = this.handVideo.detectForVideo(mlInput, timestampMs);
        handSnap = this.detectFingerSnap(hres.landmarks, timestampMs);
      } catch {
        handSnap = { snapped: false, armed: false };
      }
    }

    let conf: Float32Array | null = null;
    let mw = 0;
    let mh = 0;
    if (timestampMs - this.lastMaskTime >= 36) {
      this.lastMaskTime = timestampMs;
      try {
        if (this.segVideo) {
          const seg = this.segVideo.segmentForVideo(mlInput, timestampMs);
          const mask = seg.confidenceMasks?.[0];
          if (mask) {
            conf = mask.getAsFloat32Array();
            mw = mask.width;
            mh = mask.height;
            mask.close?.();
          }
          seg.categoryMask?.close?.();
        }
      } catch {
        conf = null;
      }
    }

    const smoothedLandmarks = this.smoothLandmarks(rawLandmarks, timestampMs);
    const smoothedFace = this.smoothFaceLandmarks(rawFace, timestampMs);
    const { bounds, personCoverage } = this.updateMasks(
      conf,
      mw,
      mh,
      outW,
      outH,
      smoothedLandmarks ?? smoothedFace,
    );
    const fit = extractDoomBodyFit(smoothedLandmarks, outW, outH, bounds, smoothedFace);
    const measurements = this.measureBodyAndCloth(sourceCanvas, fit, outW, outH);

    const confidence = smoothedFace
      ? 0.92
      : smoothedLandmarks
        ? [0, 11, 12].reduce((acc, idx) => acc + (smoothedLandmarks[idx]?.visibility ?? 0.4), 0) / 3
        : personCoverage > 0.08
          ? 0.5
          : 0.2;

    return {
      fit,
      measurements,
      landmarks: smoothedLandmarks,
      personFound: Boolean(smoothedLandmarks || smoothedFace) || personCoverage > 0.05,
      confidence,
      handSnapDetected: handSnap.snapped,
      handPinchArmed: handSnap.armed,
      maskCanvas: this.maskCanvas!,
      contourCanvas: this.contourCanvas!,
    };
  }

  dispose() {
    this.poseVideo?.close?.();
    this.faceVideo?.close?.();
    this.handVideo?.close?.();
    this.segVideo?.close?.();
    this.poseVideo = null;
    this.faceVideo = null;
    this.handVideo = null;
    this.segVideo = null;
  }
}
