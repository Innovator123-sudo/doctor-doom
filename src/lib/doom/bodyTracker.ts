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
  private segVideo: SegmentVideoRunner | null = null;
  private loadingPromise: Promise<void> | null = null;
  private smoothed: PoseLandmark[] | null = null;
  private lastPoseAt = 0;
  private lastMaskTime = 0;

  private maskSmall = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private maskCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private contourCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private prevMaskArr: Float32Array | null = null;

  async init(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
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
      const opts = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: { modelAssetPath: '/mediapipe/models/pose_landmarker_lite.task', delegate },
        runningMode: 'VIDEO' as const,
        numPoses: 1,
        minPoseDetectionConfidence: 0.42,
        minPosePresenceConfidence: 0.42,
        minTrackingConfidence: 0.42,
        outputSegmentationMasks: false,
      });
      try {
        this.poseVideo = (await vision.PoseLandmarker.createFromOptions(fileset, opts('GPU'))) as never;
      } catch {
        try {
          this.poseVideo = (await vision.PoseLandmarker.createFromOptions(fileset, opts('CPU'))) as never;
        } catch {
          this.poseVideo = null;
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

    return Boolean(this.poseVideo || this.segVideo);
  }

  isReady(): boolean {
    return Boolean(this.poseVideo || this.segVideo);
  }

  resetSmoothing() {
    this.smoothed = null;
    this.prevMaskArr = null;
    this.lastPoseAt = 0;
  }

  private smoothLandmarks(raw: PoseLandmark[] | null, now: number): PoseLandmark[] | null {
    if (!raw || raw.length === 0) {
      if (this.smoothed && now - this.lastPoseAt < 420) return this.smoothed;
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
      const alpha = delta > 0.06 ? 0.68 : 0.42;
      return {
        x: prev.x + (lm.x - prev.x) * alpha,
        y: prev.y + (lm.y - prev.y) * alpha,
        z: lm.z ?? prev.z,
        visibility: lm.visibility ?? prev.visibility,
      };
    });
    return this.smoothed;
  }

  private updateMasks(
    conf: Float32Array | null,
    mw: number,
    mh: number,
    width: number,
    height: number,
  ): { bounds: { x: number; y: number; w: number; h: number }; personCoverage: number } {
    const maskCanvas = this.maskCanvas!;
    const contourCanvas = this.contourCanvas!;
    const small = this.maskSmall!;
    maskCanvas.width = width;
    maskCanvas.height = height;

    const cw = Math.min(180, width);
    const ch = Math.max(1, Math.round((height / Math.max(1, width)) * cw));
    contourCanvas.width = cw;
    contourCanvas.height = ch;

    const maskCtx = maskCanvas.getContext('2d')!;
    const contourCtx = contourCanvas.getContext('2d')!;
    maskCtx.clearRect(0, 0, width, height);
    contourCtx.clearRect(0, 0, cw, ch);

    if (!conf || mw <= 0 || mh <= 0) {
      const fallback = { x: width * 0.2, y: height * 0.08, w: width * 0.6, h: height * 0.88 };
      maskCtx.fillStyle = '#fff';
      maskCtx.beginPath();
      maskCtx.ellipse(width * 0.5, height * 0.52, width * 0.3, height * 0.42, 0, 0, Math.PI * 2);
      maskCtx.fill();
      return { bounds: fallback, personCoverage: 0.32 };
    }

    small.width = mw;
    small.height = mh;
    const sCtx = small.getContext('2d')!;
    const imgData = sCtx.createImageData(mw, mh);
    const px = imgData.data;

    if (!this.prevMaskArr || this.prevMaskArr.length !== conf.length) {
      this.prevMaskArr = new Float32Array(conf);
    } else {
      for (let i = 0; i < conf.length; i += 1) {
        this.prevMaskArr[i] = this.prevMaskArr[i] * 0.32 + conf[i] * 0.68;
      }
    }
    const vals = this.prevMaskArr;

    let centerSum = 0;
    let centerN = 0;
    let edgeSum = 0;
    let edgeN = 0;
    for (let y = 0; y < mh; y += 2) {
      for (let x = 0; x < mw; x += 2) {
        const v = vals[y * mw + x];
        if (x > mw * 0.3 && x < mw * 0.7 && y > mh * 0.2 && y < mh * 0.8) {
          centerSum += v;
          centerN += 1;
        } else if (x < mw * 0.1 || x > mw * 0.9) {
          edgeSum += v;
          edgeN += 1;
        }
      }
    }
    const inverted = centerN > 0 && edgeN > 0 && centerSum / centerN < edgeSum / edgeN;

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
        const t = Math.max(0, Math.min(1, (raw - 0.18) / 0.52));
        const smooth = t * t * (3 - 2 * t);
        sum += smooth;
        if (smooth > 0.5) {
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
    maskCtx.filter = `blur(${Math.max(2, Math.round(width * 0.005))}px)`;
    maskCtx.drawImage(small, 0, 0, width, height);
    maskCtx.filter = 'none';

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

    const bounds =
      found > 20
        ? {
            x: (minX / mw) * width,
            y: (minY / mh) * height,
            w: Math.max(20, ((maxX - minX) / mw) * width),
            h: Math.max(20, ((maxY - minY) / mh) * height),
          }
        : { x: width * 0.2, y: height * 0.08, w: width * 0.6, h: height * 0.88 };

    return { bounds, personCoverage: sum / Math.max(1, conf.length) };
  }

  /**
   * Measures user clothing color/brightness (upper chest + lower waist/legs),
   * ambient brightness/warmth, horizontal facial key-light direction, and body dimensions.
   */
  private measureBodyAndCloth(canvas: HTMLCanvasElement, fit: DoomBodyFit): BodyClothMeasurements {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const w = canvas.width;
    const h = canvas.height;
    const fallback: BodyClothMeasurements = {
      heightCoveragePct: Math.round((fit.bounds.h / Math.max(1, h)) * 100),
      estimatedHeightCm: 174,
      shoulderSpanPx: Math.round(fit.shoulderWidth),
      faceWidthPx: Math.round(fit.faceW),
      faceHeightPx: Math.round(fit.faceH),
      faceYaw: fit.faceYaw,
      lightBiasX: 0,
      ambientLuma: 0.55,
      ambientWarmth: 0,
      upperClothHex: '#2c353d',
      upperClothLuma: 0.35,
      lowerClothHex: '#1f242c',
      lowerClothLuma: 0.25,
    };
    if (!ctx) return fallback;

    const img = ctx.getImageData(0, 0, w, h).data;

    // 1. Sample global ambient light + face left/right key light balance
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

    // Left vs right facial lighting direction
    const leftCheek = samplePatch(fit.eyeMid.x - fit.faceW * 0.24, fit.eyeMid.y + fit.faceH * 0.16, fit.faceW * 0.1, fit.faceH * 0.1);
    const rightCheek = samplePatch(fit.eyeMid.x + fit.faceW * 0.24, fit.eyeMid.y + fit.faceH * 0.16, fit.faceW * 0.1, fit.faceH * 0.1);
    const lightBiasX = clamp((rightCheek.luma - leftCheek.luma) * 3.2, -1, 1);

    // Sample upper cloth (mid-chest) and lower cloth (belt/hips/trousers)
    const upperCenterY = fit.shoulderMid.y + fit.torsoHeight * 0.36;
    const lowerCenterY = Math.min(h - 14, fit.shoulderMid.y + fit.torsoHeight * 0.92);
    const upperPatch = samplePatch(fit.shoulderMid.x, upperCenterY, fit.shoulderWidth * 0.24, fit.torsoHeight * 0.16);
    const lowerPatch = samplePatch(fit.hipMid.x, lowerCenterY, fit.hipWidth * 0.25, fit.torsoHeight * 0.14);

    // Proportions from head-to-shoulder/torso ratio (~head height ≈ 1/7.5 of stature)
    const headRatio = fit.faceH / Math.max(20, fit.torsoHeight);
    const estimatedHeightCm = clamp(Math.round(162 + (1 / Math.max(0.28, headRatio)) * 4.8), 156, 194);

    return {
      heightCoveragePct: clamp(Math.round((fit.bounds.h / Math.max(1, h)) * 100), 12, 100),
      estimatedHeightCm,
      shoulderSpanPx: Math.round(fit.shoulderWidth),
      faceWidthPx: Math.round(fit.faceW),
      faceHeightPx: Math.round(fit.faceH),
      faceYaw: fit.faceYaw,
      lightBiasX,
      ambientLuma: ambN ? lumaSum / ambN : 0.55,
      ambientWarmth: ambN ? warmSum / ambN : 0,
      upperClothHex: upperPatch.hex,
      upperClothLuma: upperPatch.luma,
      lowerClothHex: lowerPatch.hex,
      lowerClothLuma: lowerPatch.luma,
    };
  }

  scanFrame(sourceCanvas: HTMLCanvasElement, timestampMs: number): BodyScanFrame {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;

    let rawLandmarks: PoseLandmark[] | null = null;
    try {
      if (this.poseVideo) {
        const res = this.poseVideo.detectForVideo(sourceCanvas, timestampMs);
        rawLandmarks = res.landmarks?.[0] ?? null;
      }
    } catch {
      rawLandmarks = null;
    }

    let conf: Float32Array | null = null;
    let mw = 0;
    let mh = 0;
    if (timestampMs - this.lastMaskTime >= 24) {
      this.lastMaskTime = timestampMs;
      try {
        if (this.segVideo) {
          const seg = this.segVideo.segmentForVideo(sourceCanvas, timestampMs);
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
    const { bounds, personCoverage } = this.updateMasks(conf, mw, mh, w, h);
    const fit = extractDoomBodyFit(smoothedLandmarks, w, h, bounds);
    const measurements = this.measureBodyAndCloth(sourceCanvas, fit);

    const confidence = smoothedLandmarks
      ? [0, 11, 12].reduce((acc, idx) => acc + (smoothedLandmarks[idx]?.visibility ?? 0.4), 0) / 3
      : personCoverage > 0.08
        ? 0.5
        : 0.2;

    return {
      fit,
      measurements,
      landmarks: smoothedLandmarks,
      personFound: Boolean(smoothedLandmarks) || personCoverage > 0.05,
      confidence,
      maskCanvas: this.maskCanvas!,
      contourCanvas: this.contourCanvas!,
    };
  }

  dispose() {
    this.poseVideo?.close?.();
    this.segVideo?.close?.();
    this.poseVideo = null;
    this.segVideo = null;
  }
}
