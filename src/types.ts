export type Category =
  | 'tops'
  | 'bottoms'
  | 'dresses'
  | 'outerwear'
  | 'footwear'
  | 'headwear'
  | 'accessories'
  | 'costumes';

export type Zone =
  | 'head'
  | 'face'
  | 'neck'
  | 'torso'
  | 'arms'
  | 'waist'
  | 'legs'
  | 'feet'
  | 'full';

export type ArtTemplate =
  | 'shirt'
  | 'cami'
  | 'mesh'
  | 'tunic'
  | 'corset'
  | 'trousers'
  | 'wide-leg'
  | 'satin-skirt'
  | 'mini-skirt'
  | 'slip'
  | 'gown'
  | 'bias-gown'
  | 'blazer'
  | 'cape'
  | 'armor-cape'
  | 'heels'
  | 'platforms'
  | 'armor-boots'
  | 'fascinator'
  | 'helm'
  | 'collar'
  | 'gloves'
  | 'gauntlets'
  | 'earrings'
  | 'belt'
  | 'scarf'
  | 'costume-doom'
  | 'costume-oracle'
  | 'costume-gilded'
  | 'costume-chrome'
  | 'costume-storm'
  | 'costume-oni';

export interface Garment {
  id: string;
  name: string;
  category: Category;
  zone: Zone;
  zones: Zone[];
  template: ArtTemplate;
  fabric: string;
  price: number;
  colors: string[];
  colorNames: string[];
  description: string;
  care: string;
  trending?: boolean;
  isNew?: boolean;
  sourcePlate?: string;
  /** The crop of the 480 × 820 atelier illustration used for the product thumbnail. */
  artBox: [number, number, number, number];
  /** Translates the illustrated body zone onto a real body during try-on. */
  snapBox: [number, number, number, number];
  layerRank: number;
  silhouette?: string;
}

export interface ActiveLayer {
  uid: string;
  garmentId: string;
  color: string;
  visible: boolean;
}

export type Pose = 'front' | 'three-quarter' | 'profile';
export type Scene = 'studio' | 'runway' | 'street' | 'aurora';

export interface SavedLook {
  id: string;
  createdAt: number;
  layers: ActiveLayer[];
  resultImage: string;
  score: number;
  pose: Pose;
  scene: Scene;
  mode: TryOnMode;
}

export type TryOnMode = 'photoreal' | 'stylized' | 'tint';

export interface Snapshot {
  id: string;
  createdAt: number;
  image: string;
  sourceImage: string;
  layers: ActiveLayer[];
  score: number;
  mode: TryOnMode;
  facePoint: { x: number; y: number };
  zoneBoxes?: Partial<Record<Zone, [number, number, number, number]>>;
  notes: string;
}

export interface LayerSnapshot {
  layers: ActiveLayer[];
  selectedUid?: string;
}

export type ToastTone = 'default' | 'success' | 'error' | 'magic';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
  action?: { label: string; onClick: () => void };
  duration?: number;
}

export interface UserSettings {
  sound: boolean;
  reduceFlashes: boolean;
  watermark: boolean;
}

export interface StoredLook {
  id: string;
  createdAt: number;
  layers: ActiveLayer[];
  resultImage: string;
  sourceImage?: string;
  score: number;
  mode: TryOnMode;
  pose: Pose;
  scene: Scene;
}
