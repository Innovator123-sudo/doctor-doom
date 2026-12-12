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

export interface TryOnResult {
  image: string;
  mode: TryOnMode;
  notes: string;
  facePoint: { x: number; y: number };
  zoneBoxes: Partial<Record<Zone, [number, number, number, number]>>;
  detection: TryOnPerson;
  provider: string;
  processingMs: number;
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
