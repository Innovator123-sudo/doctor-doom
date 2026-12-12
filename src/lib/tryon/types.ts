import type { ActiveLayer, Garment, TryOnMode, Zone } from '@/types';

export interface TryOnLayer {
  garment: Garment;
  color: string;
  visible: boolean;
}

export interface TryOnPerson {
  found: boolean;
  multiple: boolean;
  confidence: number;
  numberOfPeople: number;
}

export interface TryOnFit {
  scale: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
}

export interface TryOnRequest {
  image: string;
  layers: ActiveLayer[];
  fit?: TryOnFit;
  signal?: AbortSignal;
}

export interface TryOnProgress {
  progress: number;
  stage: 'reading' | 'segmenting' | 'draping' | 'lighting' | 'finishing';
  label: string;
}

export interface NormalizedPoint {
  x: number;
  y: number;
  visible?: boolean;
}

export interface DoomScanData {
  width: number;
  height: number;
  bounds: { x: number; y: number; w: number; h: number };
  contourDataUrl: string;
  blueprintSvgDataUrl: string;
  bodyMaskDataUrl: string;
  stageLayers: {
    capeTunicDataUrl: string;
    armsClaspsDataUrl: string;
    helmDataUrl: string;
  };
  points: {
    nose: NormalizedPoint;
    leftEye: NormalizedPoint;
    rightEye: NormalizedPoint;
    leftShoulder: NormalizedPoint;
    rightShoulder: NormalizedPoint;
    leftElbow: NormalizedPoint;
    rightElbow: NormalizedPoint;
    leftWrist: NormalizedPoint;
    rightWrist: NormalizedPoint;
    leftHip: NormalizedPoint;
    rightHip: NormalizedPoint;
    leftKnee?: NormalizedPoint;
    rightKnee?: NormalizedPoint;
    hasLegs: boolean;
  };
}

export interface TryOnResult {
  image: string;
  mode: TryOnMode;
  notes: string;
  facePoint: { x: number; y: number };
  zoneBoxes: Partial<Record<Zone, [number, number, number, number]>>;
  detection: TryOnPerson;
  provider: string;
  processingMs: number;
  doomScan?: DoomScanData;
}

export interface TryOnProvider {
  id: string;
  label: string;
  description: string;
  isAvailable(): boolean;
  preload?(): Promise<void>;
  process(
    request: TryOnRequest,
    onProgress: (progress: TryOnProgress) => void,
  ): Promise<TryOnResult>;
}
