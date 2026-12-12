'use client';

import { GARMENT_BY_ID } from '@/lib/catalog';
import { garmentArtInner } from '@/lib/garmentArt';
import { buildDoomOverlaySpecs, buildDoomScanArtifacts, extractDoomBodyFit } from './doomArmor';
import { blobToDataUrl, loadImage } from '@/lib/utils';
import type { ActiveLayer, Garment, TryOnMode, Zone } from '@/types';
import type {
  DoomScanData,
  TryOnFit,
  TryOnLayer,
  TryOnPerson,
  TryOnProgress,
  TryOnProvider,
  TryOnRequest,
  TryOnResult,
} from './types';

type Landmark = { x: number; y: number; z?: number; visibility?: number };
type PoseRunner = {
  detect: (image: HTMLImageElement) => { landmarks?: Landmark[][]; worldLandmarks?: unknown[] };
  close?: () => void;
};
type SegmentRunner = {
  segment: (image: HTMLImageElement) => {
    confidenceMasks?: { width: number; height: number; getAsFloat32Array: () => Float32Array; close?: () => void }[];
    categoryMask?: { width: number; height: number; getAsUint8Array: () => Uint8Array; close?: () => void };
  };
  close?: () => void;
};

type VisionBundle = { pose: PoseRunner | null; segmenter: SegmentRunner | null };

let visionPromise: Promise<VisionBundle> | null = null;
let visionFailure = false;
let visionWarning = '';

const DEFAULT_FIT: TryOnFit = { scale: 1, offsetX: 0, offsetY: 0, rotation: 0 };

async function createVision(): Promise<VisionBundle> {
  if (typeof window === 'undefined') throw new Error('Vision is browser-only.');
  if (visionPromise) return visionPromise;
  visionPromise = (async () => {
    const vision = await import('@mediapipe/tasks-vision');
    const fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm');
    let pose: PoseRunner | null = null;
    let segmenter: SegmentRunner | null = null;
    const basePose = {
      modelAssetPath: '/mediapipe/models/pose_landmarker_lite.task',
      delegate: 'GPU' as const,
    };
    try {
      pose = (await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: basePose,
        runningMode: 'IMAGE',
        numPoses: 2,
        minPoseDetectionConfidence: 0.45,
        minPosePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
        outputSegmentationMasks: false,
      })) as unknown as PoseRunner;
    } catch {
      try {
        pose = (await vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: '/mediapipe/models/pose_landmarker_lite.task',
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          numPoses: 2,
          minPoseDetectionConfidence: 0.4,
          minPosePresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
          outputSegmentationMasks: false,
        })) as unknown as PoseRunner;
      } catch (error) {
        visionWarning = error instanceof Error ? error.message : String(error);
      }
    }
    try {
      segmenter = (await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: '/mediapipe/models/selfie_segmenter.tflite',
          delegate: 'GPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      })) as unknown as SegmentRunner;
    } catch {
      try {
        segmenter = (await vision.ImageSegmenter.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: '/mediapipe/models/selfie_segmenter.tflite',
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        })) as unknown as SegmentRunner;
      } catch (error) {
        visionWarning = error instanceof Error ? error.message : String(error);
      }
    }
    return { pose, segmenter };
  })();
  try {
    return await visionPromise;
  } catch (error) {
    visionFailure = true;
    visionWarning = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

function smoothstep(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

interface MaskBuild {
  canvas: HTMLCanvasElement;
  alpha: Uint8ClampedArray;
  bounds: { x: number; y: number; w: number; h: number };
  coverage: number;
  inverted: boolean;
}

function buildMask(
  confidence: Float32Array | null,
  maskWidth: number,
  maskHeight: number,
  width: number,
  height: number,
  fallbackBounds?: { x: number; y: number; w: number; h: number },
): MaskBuild {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    throw new Error('Canvas is unavailable.');
  }
  const fallback =
    fallbackBounds ??
    {
      x: width * 0.22,
      y: height * 0.08,
      w: width * 0.56,
      h: height * 0.86,
    };
  let bounds = { x: 0, y: 0, w: width, h: height };
  let coverage = 0;
  let inverted = false;

  if (confidence && maskWidth > 0 && maskHeight > 0) {
    const small = document.createElement('canvas');
    small.width = maskWidth;
    small.height = maskHeight;
    const smallCtx = small.getContext('2d');
    if (!smallCtx) throw new Error('Small mask canvas unavailable.');
    const smallData = smallCtx.createImageData(maskWidth, maskHeight);
    let sum = 0;
    let centerSum = 0;
    let centerCount = 0;
    let borderSum = 0;
    let borderCount = 0;
    for (let y = 0; y < maskHeight; y += 1) {
      for (let x = 0; x < maskWidth; x += 1) {
        const index = y * maskWidth + x;
        const value = confidence[index] ?? 0;
        sum += value;
        if (x > maskWidth * 0.3 && x < maskWidth * 0.7 && y > maskHeight * 0.2 && y < maskHeight * 0.8) {
          centerSum += value;
          centerCount += 1;
        } else if (x < maskWidth * 0.12 || x > maskWidth * 0.88) {
          borderSum += value;
          borderCount += 1;
        }
        const adjusted = Math.max(0, Math.min(1, value));
        const alpha = smoothstep((adjusted - 0.16) / 0.56);
        const p = index * 4;
        smallData.data[p] = 255;
        smallData.data[p + 1] = 255;
        smallData.data[p + 2] = 255;
        smallData.data[p + 3] = Math.round(alpha * 255);
      }
    }
    const average = sum / Math.max(1, confidence.length);
    const centerAverage = centerSum / Math.max(1, centerCount);
    const borderAverage = borderSum / Math.max(1, borderCount);
    if (centerAverage < borderAverage && average > 0.3) {
      inverted = true;
      for (let i = 0; i < smallData.data.length; i += 4) {
        smallData.data[i + 3] = 255 - smallData.data[i + 3];
      }
    }
    coverage = average > 0.85 ? 1 - average : average;
    smallCtx.putImageData(smallData, 0, 0);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.filter = `blur(${Math.max(3, Math.round(width * 0.004))}px)`;
    context.drawImage(small, 0, 0, width, height);
    context.filter = 'none';
    const imageData = context.getImageData(0, 0, width, height);
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let found = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        if (imageData.data[(y * width + x) * 4 + 3] > 128) {
          found += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (found > 14) {
      bounds = {
        x: minX,
        y: minY,
        w: Math.max(1, maxX - minX),
        h: Math.max(1, maxY - minY),
      };
    }
    return { canvas, alpha: imageData.data, bounds, coverage, inverted };
  }

  // Graceful silhouette fallback: feathered figure-shaped mask.
  context.fillStyle = '#ffffff';
  context.filter = `blur(${Math.max(10, width * 0.02)}px)`;
  context.beginPath();
  context.ellipse(
    fallback.x + fallback.w / 2,
    fallback.y + fallback.h * 0.42,
    fallback.w * 0.48,
    fallback.h * 0.48,
    0,
    0,
    Math.PI * 2,
  );
  context.fill();
  context.filter = 'none';
  const imageData = context.getImageData(0, 0, width, height);
  bounds = fallback;
  return { canvas, alpha: imageData.data, bounds, coverage: 0.28, inverted: false };
}

function pickLandmarks(poses: Landmark[][]) {
  if (!poses.length) return { landmarks: null as Landmark[] | null, count: 0 };
  const scored = poses
    .map((pose) => {
      const core = [0, 11, 12, 23, 24];
      const confidence =
        core.reduce((sum, index) => sum + (pose[index]?.visibility ?? 0.4), 0) / core.length;
      const visible = pose[11] && pose[12] && (pose[11].visibility ?? 0.4) > 0.25;
      return { pose, confidence, visible };
    })
    .sort((a, b) => Number(b.visible) - Number(a.visible) || b.confidence - a.confidence);
  const validCount = scored.filter((entry) => entry.visible).length;
  return { landmarks: scored[0]?.pose ?? null, count: validCount };
}

function pt(landmark: Landmark | undefined, width: number, height: number, fallback = { x: 0.5, y: 0.5 }) {
  if (!landmark) return { x: fallback.x * width, y: fallback.y * height };
  return { x: landmark.x * width, y: landmark.y * height };
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

interface Anchors {
  nose: { x: number; y: number };
  leftShoulder: { x: number; y: number };
  rightShoulder: { x: number; y: number };
  leftHip: { x: number; y: number };
  rightHip: { x: number; y: number };
  leftKnee: { x: number; y: number };
  rightKnee: { x: number; y: number };
  leftAnkle: { x: number; y: number };
  rightAnkle: { x: number; y: number };
  leftElbow: { x: number; y: number };
  rightElbow: { x: number; y: number };
  leftWrist: { x: number; y: number };
  rightWrist: { x: number; y: number };
  shoulderCenterX: number;
  hipCenterX: number;
  shoulderY: number;
  hipY: number;
  kneeY: number;
  ankleY: number;
  shoulderWidth: number;
  hipWidth: number;
  torsoHeight: number;
  legLength: number;
  imageWidth: number;
  imageHeight: number;
  confidence: number;
}

function anchorsFromPose(
  landmarks: Landmark[] | null,
  width: number,
  height: number,
  bounds: { x: number; y: number; w: number; h: number },
): Anchors {
  const fallback = {
    nose: { x: (bounds.x + bounds.w / 2) / width, y: (bounds.y + bounds.h * 0.13) / height },
    leftShoulder: { x: (bounds.x + bounds.w * 0.32) / width, y: (bounds.y + bounds.h * 0.25) / height },
    rightShoulder: { x: (bounds.x + bounds.w * 0.68) / width, y: (bounds.y + bounds.h * 0.25) / height },
    leftHip: { x: (bounds.x + bounds.w * 0.37) / width, y: (bounds.y + bounds.h * 0.51) / height },
    rightHip: { x: (bounds.x + bounds.w * 0.63) / width, y: (bounds.y + bounds.h * 0.51) / height },
    leftKnee: { x: (bounds.x + bounds.w * 0.38) / width, y: (bounds.y + bounds.h * 0.72) / height },
    rightKnee: { x: (bounds.x + bounds.w * 0.62) / width, y: (bounds.y + bounds.h * 0.72) / height },
    leftAnkle: { x: (bounds.x + bounds.w * 0.4) / width, y: (bounds.y + bounds.h * 0.93) / height },
    rightAnkle: { x: (bounds.x + bounds.w * 0.6) / width, y: (bounds.y + bounds.h * 0.93) / height },
  };
  const confidenceKeys = [0, 11, 12, 23, 24];
  const confidence = landmarks
    ? confidenceKeys.reduce((sum, index) => sum + (landmarks[index]?.visibility ?? 0.4), 0) /
      confidenceKeys.length
    : 0;
  const nose = landmarks ? pt(landmarks[0], width, height, fallback.nose) : pt(undefined, width, height, fallback.nose);
  const leftShoulder = landmarks
    ? pt(landmarks[11], width, height, fallback.leftShoulder)
    : pt(undefined, width, height, fallback.leftShoulder);
  const rightShoulder = landmarks
    ? pt(landmarks[12], width, height, fallback.rightShoulder)
    : pt(undefined, width, height, fallback.rightShoulder);
  const leftHip = landmarks
    ? pt(landmarks[23], width, height, fallback.leftHip)
    : pt(undefined, width, height, fallback.leftHip);
  const rightHip = landmarks
    ? pt(landmarks[24], width, height, fallback.rightHip)
    : pt(undefined, width, height, fallback.rightHip);
  const leftKnee = landmarks
    ? pt(landmarks[25], width, height, fallback.leftKnee)
    : pt(undefined, width, height, fallback.leftKnee);
  const rightKnee = landmarks
    ? pt(landmarks[26], width, height, fallback.rightKnee)
    : pt(undefined, width, height, fallback.rightKnee);
  const leftAnkle = landmarks
    ? pt(landmarks[27], width, height, fallback.leftAnkle)
    : pt(undefined, width, height, fallback.leftAnkle);
  const rightAnkle = landmarks
    ? pt(landmarks[28], width, height, fallback.rightAnkle)
    : pt(undefined, width, height, fallback.rightAnkle);
  const leftElbow = landmarks
    ? pt(landmarks[13], width, height, { x: (leftShoulder.x - width * 0.06) / width, y: (leftShoulder.y + height * 0.15) / height })
    : { x: leftShoulder.x - width * 0.06, y: leftShoulder.y + height * 0.15 };
  const rightElbow = landmarks
    ? pt(landmarks[14], width, height, { x: (rightShoulder.x + width * 0.06) / width, y: (rightShoulder.y + height * 0.15) / height })
    : { x: rightShoulder.x + width * 0.06, y: rightShoulder.y + height * 0.15 };
  const leftWrist = landmarks
    ? pt(landmarks[15], width, height, { x: (leftElbow.x - width * 0.02) / width, y: (leftElbow.y + height * 0.1) / height })
    : { x: leftElbow.x - width * 0.02, y: leftElbow.y + height * 0.1 };
  const rightWrist = landmarks
    ? pt(landmarks[16], width, height, { x: (rightElbow.x + width * 0.02) / width, y: (rightElbow.y + height * 0.1) / height })
    : { x: rightElbow.x + width * 0.02, y: rightElbow.y + height * 0.1 };

  const shoulderWidth = Math.max(40, dist(leftShoulder, rightShoulder));
  const hipWidth = Math.max(30, dist(leftHip, rightHip));
  const shoulderY = (leftShoulder.y + rightShoulder.y) / 2;
  const hipY = (leftHip.y + rightHip.y) / 2;
  const kneeY = (leftKnee.y + rightKnee.y) / 2;
  const ankleY = (leftAnkle.y + rightAnkle.y) / 2;

  return {
    nose,
    leftShoulder,
    rightShoulder,
    leftHip,
    rightHip,
    leftKnee,
    rightKnee,
    leftAnkle,
    rightAnkle,
    leftElbow,
    rightElbow,
    leftWrist,
    rightWrist,
    shoulderCenterX: (leftShoulder.x + rightShoulder.x) / 2,
    hipCenterX: (leftHip.x + rightHip.x) / 2,
    shoulderY,
    hipY,
    kneeY,
    ankleY,
    shoulderWidth,
    hipWidth,
    torsoHeight: Math.max(50, hipY - shoulderY),
    legLength: Math.max(100, ankleY - hipY),
    imageWidth: width,
    imageHeight: height,
    confidence,
  };
}

type TargetBox = { x: number; y: number; width: number; height: number; angle: number; clip: boolean };

interface MappedLayer {
  layer: TryOnLayer;
  target: TargetBox;
  svg: string;
  opacity?: number;
  shadow?: boolean;
}

/**
 * The atelier draws every piece in one shared 480 × 820 body coordinate
 * system. Mapping that whole canvas onto the subject keeps hems, necklines
 * and closures in the same relationship they have on the muse.
 */
const ART = {
  width: 480,
  height: 820,
  shoulderY: 245,
  hipY: 440,
  ankleY: 742,
  shoulderWidth: 110,
  centerX: 240,
} as const;

const ART_ZONES: Record<Zone, [number, number, number, number]> = {
  head: [160, 58, 160, 158],
  face: [196, 102, 88, 100],
  neck: [198, 190, 84, 58],
  torso: [150, 222, 180, 218],
  arms: [96, 230, 288, 272],
  waist: [162, 372, 156, 106],
  legs: [136, 432, 208, 336],
  feet: [122, 690, 236, 128],
  full: [96, 58, 288, 760],
};

function fitTarget(target: TargetBox, fit: TryOnFit, width: number, height: number): TargetBox {
  const cx = target.x + target.width / 2 + fit.offsetX * width;
  const cy = target.y + target.height / 2 + fit.offsetY * height;
  const w = target.width * fit.scale;
  const h = target.height * fit.scale;
  return {
    ...target,
    x: cx - w / 2,
    y: cy - h / 2,
    width: w,
    height: h,
    angle: target.angle + (fit.rotation * Math.PI) / 180,
  };
}

function bodyBoxFor(anchors: Anchors): TargetBox {
  const {
    width,
    height,
    shoulderWidth: sw,
    hipWidth: hw,
    shoulderCenterX,
    hipCenterX,
    shoulderY,
    leftShoulder,
    rightShoulder,
  } = {
    width: anchors.imageWidth,
    height: anchors.imageHeight,
    shoulderWidth: anchors.shoulderWidth,
    hipWidth: anchors.hipWidth,
    shoulderCenterX: anchors.shoulderCenterX,
    hipCenterX: anchors.hipCenterX,
    shoulderY: anchors.shoulderY,
    leftShoulder: anchors.leftShoulder,
    rightShoulder: anchors.rightShoulder,
  };

  const widthScale = Math.max(sw / ART.shoulderWidth, hw / 104) * 1.02;
  const scaleX = Math.max(0.55, Math.min(2.4, widthScale));
  let scaleY = (anchors.ankleY - shoulderY) / (ART.ankleY - ART.shoulderY);
  if (!Number.isFinite(scaleY) || scaleY < 0.35) scaleY = Math.max(0.42, scaleX * 0.9);
  scaleY = Math.max(0.35, Math.min(2.4, scaleY));

  const centerX = shoulderCenterX * 0.65 + hipCenterX * 0.35;
  const shoulderAngle = Math.atan2(
    rightShoulder.y - leftShoulder.y,
    rightShoulder.x - leftShoulder.x,
  );
  const angle = Math.max(-0.18, Math.min(0.18, shoulderAngle));

  if (!Number.isFinite(centerX) || !Number.isFinite(shoulderY)) {
    return {
      x: width * 0.16,
      y: height * 0.16,
      width: width * 0.68,
      height: height * 0.72,
      angle: 0,
      clip: true,
    };
  }

  return {
    x: centerX - ART.centerX * scaleX,
    y: shoulderY - ART.shoulderY * scaleY,
    width: ART.width * scaleX,
    height: ART.height * scaleY,
    angle,
    clip: true,
  };
}

function footwearTarget(anchors: Anchors, fit: TryOnFit): TargetBox {
  const gap = Math.abs(anchors.leftAnkle.x - anchors.rightAnkle.x);
  const width = Math.max(anchors.shoulderWidth * 1.08, gap * 2.05, 92);
  const height = Math.max(64, anchors.legLength * 0.19);
  const centerX = (anchors.leftAnkle.x + anchors.rightAnkle.x) / 2;
  return fitTarget(
    {
      x: centerX - width / 2,
      y: anchors.ankleY - height * 0.62,
      width,
      height,
      angle: 0,
      clip: false,
    },
    fit,
    anchors.imageWidth,
    anchors.imageHeight,
  );
}

function shouldClip(garment: Garment) {
  if (garment.category === 'outerwear') {
    return garment.template !== 'cape' && garment.template !== 'armor-cape';
  }
  if (garment.category === 'costumes') return false;
  if (garment.category === 'headwear') return false;
  if (garment.category === 'footwear') return false;
  if (garment.category === 'accessories') {
    return garment.zone !== 'face' && garment.zone !== 'neck' && garment.zone !== 'arms';
  }
  return true;
}

function targetFor(
  garment: Garment,
  bodyBox: TargetBox,
  anchors: Anchors,
  fit: TryOnFit,
): TargetBox {
  if (garment.category === 'footwear') return footwearTarget(anchors, fit);
  const target = fitTarget(bodyBox, fit, anchors.imageWidth, anchors.imageHeight);
  return { ...target, clip: shouldClip(garment) };
}

function buildLayerSvg(layer: TryOnLayer) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ART.width}" height="${ART.height}" viewBox="0 0 ${ART.width} ${ART.height}" preserveAspectRatio="none">${garmentArtInner(
    layer.garment,
    layer.color,
    `snap_${layer.garment.id}_${Math.random().toString(36).slice(2, 8)}`,
  )}</svg>`;
}

function zoneBox(
  zone: Zone,
  bodyBox: TargetBox,
  imageWidth: number,
  imageHeight: number,
): [number, number, number, number] {
  const [x, y, w, h] = ART_ZONES[zone];
  return [
    Math.max(0, (bodyBox.x + (x / ART.width) * bodyBox.width) / imageWidth),
    Math.max(0, (bodyBox.y + (y / ART.height) * bodyBox.height) / imageHeight),
    Math.min(1, (w / ART.width) * (bodyBox.width / imageWidth)),
    Math.min(1, (h / ART.height) * (bodyBox.height / imageHeight)),
  ];
}

async function compositeInWorker(
  source: HTMLImageElement,
  mask: Uint8ClampedArray,
  layers: MappedLayer[],
  onLayer: (index: number, total: number) => void,
): Promise<{ dataUrl: string; blob: Blob; width: number; height: number; lowLight: boolean }> {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas worker unavailable');
  }
  const width = source.naturalWidth;
  const height = source.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas unavailable');
  context.drawImage(source, 0, 0);
  const photo = context.getImageData(0, 0, width, height);
  const worker = new Worker('/workers/tryon-worker.js');
  return new Promise((resolve, reject) => {
    const id = `tryon_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const timer = window.setTimeout(() => {
      worker.terminate();
      reject(new Error('The compositor timed out.'));
    }, 25000);
    worker.onerror = (event) => {
      window.clearTimeout(timer);
      worker.terminate();
      reject(new Error(event.message || 'Compositor worker failed.'));
    };
    worker.onmessage = async (event) => {
      const data = event.data as {
        id: string;
        ok?: boolean;
        progress?: number;
        stage?: string;
        index?: number;
        blob?: ArrayBuffer;
        mime?: string;
        error?: string;
        lowLight?: boolean;
      };
      if (data.id !== id) return;
      if (data.progress !== undefined && data.ok === undefined) {
        onLayer(data.index ?? 0, layers.length);
        return;
      }
      if (!data.ok || !data.blob) {
        window.clearTimeout(timer);
        worker.terminate();
        reject(new Error(data.error ?? 'The compositor could not finish.'));
        return;
      }
      window.clearTimeout(timer);
      worker.terminate();
      const blob = new Blob([data.blob], { type: data.mime ?? 'image/jpeg' });
      const dataUrl = await blobToDataUrl(blob);
      resolve({
        dataUrl,
        blob,
        width,
        height,
        lowLight: Boolean(data.lowLight),
      });
    };
    worker.postMessage(
      {
        id,
        width,
        height,
        photoPixels: photo.data.buffer,
        maskPixels: mask.buffer,
        layers: layers.map(({ layer, target, svg, opacity, shadow }) => ({
          svg,
          target,
          opacity: opacity ?? (layer.garment.category === 'accessories' ? 0.96 : 0.985),
          clip: target.clip,
          shadow: Boolean(shadow),
        })),
      },
      [photo.data.buffer, mask.buffer],
    );
  });
}

async function compositeFallback(
  source: HTMLImageElement,
  maskCanvas: HTMLCanvasElement,
  layers: MappedLayer[],
  onLayer: (index: number, total: number) => void,
): Promise<{ dataUrl: string; blob: Blob; width: number; height: number }> {
  const width = source.naturalWidth;
  const height = source.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.drawImage(source, 0, 0);
  for (let index = 0; index < layers.length; index += 1) {
    const { target, svg, opacity } = layers[index];
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    try {
      const garment = await loadImage(url);
      const layerCanvas = document.createElement('canvas');
      layerCanvas.width = width;
      layerCanvas.height = height;
      const layerCtx = layerCanvas.getContext('2d');
      if (!layerCtx) continue;
      layerCtx.translate(target.x + target.width / 2, target.y + target.height / 2);
      layerCtx.rotate(target.angle);
      layerCtx.drawImage(garment, -target.width / 2, -target.height / 2, target.width, target.height);
      if (target.clip) {
        layerCtx.globalCompositeOperation = 'destination-in';
        layerCtx.drawImage(maskCanvas, 0, 0);
      }
      context.save();
      context.shadowColor = 'rgba(7,5,10,.25)';
      context.shadowBlur = 8;
      context.shadowOffsetY = 3;
      context.filter = 'brightness(.96) saturate(1.02)';
      context.globalAlpha = opacity ?? 0.95;
      context.drawImage(layerCanvas, 0, 0);
      context.restore();
    } finally {
      URL.revokeObjectURL(url);
    }
    onLayer(index, layers.length);
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error('Could not encode the image.'))), 'image/jpeg', 0.9);
  });
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.9), blob, width, height };
}

function modeFor(
  found: boolean,
  multiple: boolean,
  lowLight: boolean,
  confidence: number,
): { mode: TryOnMode; notes: string } {
  if (!found) {
    return {
      mode: 'tint',
      notes: 'We couldn’t find a clear person in this frame, so the look is shown as a couture silhouette. Retake facing the camera to wear it for real.',
    };
  }
  if (multiple) {
    return {
      mode: 'stylized',
      notes: 'We spotted more than one person — the fit is centred on the nearest subject. A solo portrait will give you the sharpest drape.',
    };
  }
  if (lowLight || confidence < 0.48) {
    return {
      mode: 'stylized',
      notes: 'Draped in stylized mode — the light or pose was too challenging for full realism. The silhouette and colour are still you.',
    };
  }
  return {
    mode: 'photoreal',
    notes: 'Draped locally with soft alpha masks, luminance blending and contact shadows.',
  };
}

export class LocalTryOnProvider implements TryOnProvider {
  id = 'local-snapstyle';
  label = 'SNAPSTYLE Local Atelier';
  description = 'MediaPipe pose + segmentation with a Web Worker compositor. No uploads, no API keys.';

  isAvailable() {
    return typeof window !== 'undefined';
  }

  async preload() {
    try {
      await createVision();
    } catch {
      // The provider deliberately falls through to its local silhouette compositor.
    }
  }

  async process(
    request: TryOnRequest,
    onProgress: (progress: TryOnProgress) => void,
  ): Promise<TryOnResult> {
    const started = performance.now();
    const fit = { ...DEFAULT_FIT, ...(request.fit ?? {}) };
    const layers: TryOnLayer[] = request.layers
      .filter((layer) => layer.visible)
      .map((layer) => {
        const garment = GARMENT_BY_ID.get(layer.garmentId);
        return garment ? { garment, color: layer.color, visible: true } : null;
      })
      .filter(Boolean) as TryOnLayer[];

    if (!layers.length) throw new Error('Add at least one piece before taking a snap.');

    const layerOnly = request.layers.filter((layer) => layer.visible);
    if (!layerOnly.length) throw new Error('Your visible look is empty.');

    onProgress({ progress: 5, stage: 'reading', label: 'Reading your pose…' });
    const image = await loadImage(request.image);
    if (request.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    onProgress({ progress: 18, stage: 'reading', label: 'Mapping the light…' });

    let pose: PoseRunner | null = null;
    let segmenter: SegmentRunner | null = null;
    try {
      const vision = await createVision();
      pose = vision.pose;
      segmenter = vision.segmenter;
    } catch {
      // continue with silhouette mode
    }

    onProgress({ progress: 30, stage: 'segmenting', label: 'Isolating your silhouette…' });
    await new Promise((resolve) => requestAnimationFrame(resolve));
    let landmarks: Landmark[] | null = null;
    let numberOfPeople = 0;
    let detectionConfidence = 0;
    let poseError = false;
    if (pose) {
      try {
        const result = pose.detect(image);
        const picked = pickLandmarks(result.landmarks ?? []);
        landmarks = picked.landmarks;
        numberOfPeople = Math.max(picked.count, landmarks ? 1 : 0);
        detectionConfidence = landmarks
          ? [0, 11, 12, 23, 24].reduce(
              (sum, index) => sum + (landmarks?.[index]?.visibility ?? 0.35),
              0,
            ) / 5
          : 0;
      } catch {
        poseError = true;
      }
    }

    let confidenceMask: Float32Array | null = null;
    let maskWidth = 0;
    let maskHeight = 0;
    if (segmenter) {
      try {
        const result = segmenter.segment(image);
        const mask = result.confidenceMasks?.[0];
        if (mask) {
          confidenceMask = mask.getAsFloat32Array();
          maskWidth = mask.width;
          maskHeight = mask.height;
          mask.close?.();
        }
        result.categoryMask?.close?.();
      } catch {
        // silhouette fallback
      }
    }

    const provisionalBounds = {
      x: image.naturalWidth * 0.2,
      y: image.naturalHeight * 0.08,
      w: image.naturalWidth * 0.6,
      h: image.naturalHeight * 0.86,
    };
    onProgress({ progress: 52, stage: 'segmenting', label: 'Feathering the edges…' });
    const mask = buildMask(
      confidenceMask,
      maskWidth,
      maskHeight,
      image.naturalWidth,
      image.naturalHeight,
      provisionalBounds,
    );

    const anchors = anchorsFromPose(
      landmarks,
      image.naturalWidth,
      image.naturalHeight,
      mask.bounds,
    );
    const personFound =
      Boolean(landmarks) ||
      (confidenceMask ? mask.coverage > 0.025 : !poseError);
    const multiple = numberOfPeople > 1;
    const possibleLowLight = meansLowLight(image, mask.canvas);
    const outcome = modeFor(personFound, multiple, possibleLowLight, detectionConfidence || (personFound ? 0.6 : 0));
    let compositeMode = outcome.mode;
    let notes = outcome.notes;
    if (!landmarks && personFound) {
      compositeMode = 'stylized';
      notes = 'Draped in stylized mode — we found your silhouette but not a clear pose. Use “Adjust fit” if you want to nudge the pieces.';
    }

    onProgress({ progress: 62, stage: 'draping', label: 'Forging Doctor Doom layers…' });
    const bodyBox = bodyBoxFor(anchors);
    const isDoomSovereign = layers.length === 1 && layers[0].garment.id === 'doom-sovereign';
    let doomScan: DoomScanData | undefined;
    let mappedLayers: MappedLayer[];

    if (isDoomSovereign) {
      const doomFit = extractDoomBodyFit(
        landmarks,
        image.naturalWidth,
        image.naturalHeight,
        mask.bounds,
      );
      const specs = buildDoomOverlaySpecs(doomFit);
      doomScan = buildDoomScanArtifacts(doomFit, mask.canvas, specs);
      mappedLayers = specs.map((spec) => ({
        layer: layers[0],
        target: fitTarget(
          {
            x: 0,
            y: 0,
            width: image.naturalWidth,
            height: image.naturalHeight,
            angle: 0,
            clip: spec.clip,
          },
          fit,
          image.naturalWidth,
          image.naturalHeight,
        ),
        svg: spec.svg,
        opacity: spec.opacity,
        shadow: spec.shadow,
      }));
    } else {
      mappedLayers = layers.map((layer) => ({
        layer,
        target: targetFor(layer.garment, bodyBox, anchors, fit),
        svg: buildLayerSvg(layer),
      }));
    }
    const fittedBody = fitTarget(bodyBox, fit, image.naturalWidth, image.naturalHeight);
    const zoneBoxes: Partial<Record<Zone, [number, number, number, number]>> = {
      head: zoneBox('head', fittedBody, image.naturalWidth, image.naturalHeight),
      face: zoneBox('face', fittedBody, image.naturalWidth, image.naturalHeight),
      neck: zoneBox('neck', fittedBody, image.naturalWidth, image.naturalHeight),
      torso: zoneBox('torso', fittedBody, image.naturalWidth, image.naturalHeight),
      arms: zoneBox('arms', fittedBody, image.naturalWidth, image.naturalHeight),
      waist: zoneBox('waist', fittedBody, image.naturalWidth, image.naturalHeight),
      legs: zoneBox('legs', fittedBody, image.naturalWidth, image.naturalHeight),
      feet: zoneBox('feet', fittedBody, image.naturalWidth, image.naturalHeight),
    };

    await new Promise((resolve) => requestAnimationFrame(resolve));
    let final: { dataUrl: string; blob: Blob; width: number; height: number; lowLight?: boolean };
    try {
      final = await compositeInWorker(image, mask.alpha, mappedLayers, (index, total) => {
        onProgress({
          progress: 68 + Math.round(((index + 1) / total) * 22),
          stage: 'draping',
          label:
            index < total * 0.45
              ? 'Draping the fabric…'
              : index < total * 0.8
                ? 'Sculpting the fall…'
                : 'Adjusting the light…',
        });
      });
    } catch {
      compositeMode = compositeMode === 'photoreal' ? 'stylized' : compositeMode;
      notes = `${notes} The compositor used its stylized brush for this frame.`;
      final = await compositeFallback(image, mask.canvas, mappedLayers, (index, total) => {
        onProgress({
          progress: 68 + Math.round(((index + 1) / total) * 22),
          stage: 'draping',
          label: 'Draping with the atelier brush…',
        });
      });
    }

    onProgress({ progress: 97, stage: 'finishing', label: 'Closing the negative…' });
    if (compositeMode === 'photoreal' && final.lowLight) {
      compositeMode = 'stylized';
      notes = 'Draped in stylized mode — the portrait was a little dark for full photoreal blending.';
    }
    if (visionWarning && !pose) {
      notes = 'The local vision models were unavailable, so we used the SNAPSTYLE silhouette compositor.';
    }
    const facePoint = {
      x: Math.max(0.08, Math.min(0.92, anchors.nose.x / image.naturalWidth)),
      y: Math.max(0.05, Math.min(0.7, anchors.nose.y / image.naturalHeight)),
    };
    onProgress({ progress: 100, stage: 'finishing', label: 'Ready to reveal.' });
    return {
      image: final.dataUrl,
      mode: compositeMode,
      notes,
      facePoint,
      zoneBoxes,
      detection: {
        found: personFound,
        multiple,
        confidence: Number((detectionConfidence || (personFound ? 0.55 : 0.12)).toFixed(2)),
        numberOfPeople: Math.max(numberOfPeople, personFound ? 1 : 0),
      },
      provider: this.label,
      processingMs: Math.round(performance.now() - started),
      doomScan,
    };
  }
}

function meansLowLight(image: HTMLImageElement, maskCanvas: HTMLCanvasElement) {
  try {
    const width = Math.min(160, image.naturalWidth);
    const height = Math.min(160, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(image, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;
    let luminance = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 16) {
      luminance += data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      count += 1;
    }
    return count > 0 && luminance / count < 45;
  } catch {
    return false;
  }
}

export const localTryOnProvider = new LocalTryOnProvider();
