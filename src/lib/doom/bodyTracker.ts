import { extractDoomBodyFit, type DoomBodyFit, type PoseLandmark } from '@/lib/tryon/doomArmor';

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

type PoseImageRunner = {
  detect: (image: TexImageSource) => { landmarks?: PoseLandmark[][] };
  close?: () => void;
};

type SegmentImageRunner = {
  segment: (image: TexImageSource) => {
    confidenceMasks?: { width: number; height: number; getAsFloat32Array: () => Float32Array; close?: () => void }[];
    categoryMask?: { close?: () => void };
  };
  close?: () => void;
};

export interface BodyScanFrame {
  fit: DoomBodyFit;
  landmarks: PoseLandmark[] | null;
  personFound: boolean;
  confidence: number;
  maskCanvas: HTMLCanvasElement;
  contourCanvas: HTMLCanvasElement;
  ambientLuma: number;
  ambientWarmth: number;
}

export class DoomBodyTracker {
  private fileset: unknown = null;
  private poseVideo: PoseVideoRunner | null = null;
  private segVideo: SegmentVideoRunner | null = null;
  private poseImage: PoseImageRunner | null = null;
  private segImage: SegmentImageRunner | null = null;
  private loadingPromise: Promise<void> | null = null;
  private smoothed: PoseLandmark[] | null = null;
  private lastPoseAt = 0;
  private lastMaskTime = 0;

  private maskSmall = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private maskCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private contourCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  private prevMaskArr: Float32Array | null = null;

  async init(mode: 'VIDEO' | 'IMAGE' = 'VIDEO'): Promise<boolean> {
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

    if (mode === 'VIDEO') {
      if (!this.poseVideo) {
        this.poseVideo = await this.createPose(vision, fileset, 'VIDEO');
      }
      if (!this.segVideo) {
        this.segVideo = await this.createSeg(vision, fileset, 'VIDEO');
      }
      return Boolean(this.poseVideo || this.segVideo);
    }

    if (!this.poseImage) {
      this.poseImage = await this.createPose(vision, fileset, 'IMAGE');
    }
    if (!this.segImage) {
      this.segImage = await this.createSeg(vision, fileset, 'IMAGE');
    }
    return Boolean(this.poseImage || this.segImage);
  }

  private async createPose(
    vision: typeof import('@mediapipe/tasks-vision'),
    fileset: Parameters<typeof vision.PoseLandmarker.createFromOptions>[0],
    runningMode: 'VIDEO' | 'IMAGE',
  ) {
    const opts = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: '/mediapipe/models/pose_landmarker_lite.task', delegate },
      runningMode,
      numPoses: 1,
      minPoseDetectionConfidence: 0.42,
      minPosePresenceConfidence: 0.42,
      minTrackingConfidence: 0.42,
      outputSegmentationMasks: false,
    });
    try {
      return (await vision.PoseLandmarker.createFromOptions(fileset, opts('GPU'))) as never;
    } catch {
      try {
        return (await vision.PoseLandmarker.createFromOptions(fileset, opts('CPU'))) as never;
      } catch {
        return null;
      }
    }
  }

  private async createSeg(
    vision: typeof import('@mediapipe/tasks-vision'),
    fileset: Parameters<typeof vision.ImageSegmenter.createFromOptions>[0],
    runningMode: 'VIDEO' | 'IMAGE',
  ) {
    const opts = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: '/mediapipe/models/selfie_segmenter.tflite', delegate },
      runningMode,
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });
    try {
      return (await vision.ImageSegmenter.createFromOptions(fileset, opts('GPU'))) as never;
    } catch {
      try {
        return (await vision.ImageSegmenter.createFromOptions(fileset, opts('CPU'))) as never;
      } catch {
        return null;
      }
    }
  }

  isReady(mode: 'VIDEO' | 'IMAGE' = 'VIDEO'): boolean {
    return mode === 'VIDEO'
      ? Boolean(this.poseVideo || this.segVideo)
      : Boolean(this.poseImage || this.segImage);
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
      return { bounds: fallback, personCoverage: 0.35 };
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
        this.prevMaskArr[i] = this.prevMaskArr[i] * 0.35 + conf[i] * 0.65;
      }
    }
    const vals = this.prevMaskArr;

    // Detect if model returned inverted background probability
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

    // Draw glowing emerald scan contour at contourCanvas resolution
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
            ed[o + 3] = y % 5 === 0 ? 34 : 12;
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

  private sampleLight(canvas: HTMLCanvasElement): { luma: number; warmth: number } {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { luma: 0.55, warmth: 0 };
    const w = canvas.width;
    const h = canvas.height;
    const img = ctx.getImageData(0, 0, w, h).data;
    const step = Math.max(1, Math.floor((w * h) / 72)) * 4;
    let lumaSum = 0;
    let warmSum = 0;
    let count = 0;
    for (let i = 0; i < img.length; i += step) {
      const r = img[i];
      const g = img[i + 1];
      const b = img[i + 2];
      lumaSum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      warmSum += (r - b) / 255;
      count += 1;
    }
    return {
      luma: count ? lumaSum / count : 0.55,
      warmth: count ? warmSum / count : 0,
    };
  }

  scanFrame(sourceCanvas: HTMLCanvasElement, timestampMs: number, mode: 'VIDEO' | 'IMAGE' = 'VIDEO'): BodyScanFrame {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;

    let rawLandmarks: PoseLandmark[] | null = null;
    try {
      if (mode === 'VIDEO' && this.poseVideo) {
        const res = this.poseVideo.detectForVideo(sourceCanvas, timestampMs);
        rawLandmarks = res.landmarks?.[0] ?? null;
      } else if (mode === 'IMAGE' && this.poseImage) {
        const res = this.poseImage.detect(sourceCanvas);
        rawLandmarks = res.landmarks?.[0] ?? null;
      }
    } catch {
      rawLandmarks = null;
    }

    // Segmentation runs every frame or <= 28ms throttle in video mode
    let conf: Float32Array | null = null;
    let mw = 0;
    let mh = 0;
    if (mode === 'IMAGE' || timestampMs - this.lastMaskTime >= 24) {
      this.lastMaskTime = timestampMs;
      try {
        if (mode === 'VIDEO' && this.segVideo) {
          const seg = this.segVideo.segmentForVideo(sourceCanvas, timestampMs);
          const mask = seg.confidenceMasks?.[0];
          if (mask) {
            conf = mask.getAsFloat32Array();
            mw = mask.width;
            mh = mask.height;
            mask.close?.();
          }
          seg.categoryMask?.close?.();
        } else if (mode === 'IMAGE' && this.segImage) {
          const seg = this.segImage.segment(sourceCanvas);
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
    const light = this.sampleLight(sourceCanvas);

    const confidence = smoothedLandmarks
      ? [0, 11, 12].reduce((acc, idx) => acc + (smoothedLandmarks[idx]?.visibility ?? 0.4), 0) / 3
      : personCoverage > 0.08
        ? 0.5
        : 0.2;

    return {
      fit,
      landmarks: smoothedLandmarks,
      personFound: Boolean(smoothedLandmarks) || personCoverage > 0.05,
      confidence,
      maskCanvas: this.maskCanvas!,
      contourCanvas: this.contourCanvas!,
      ambientLuma: light.luma,
      ambientWarmth: light.warmth,
    };
  }

  dispose() {
    this.poseVideo?.close?.();
    this.segVideo?.close?.();
    this.poseImage?.close?.();
    this.segImage?.close?.();
    this.poseVideo = null;
    this.segVideo = null;
    this.poseImage = null;
    this.segImage = null;
  }
}
