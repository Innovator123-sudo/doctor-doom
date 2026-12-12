import { hueDistance, rgbToHsl } from '@/lib/utils';
import type { ActiveLayer, Garment } from '@/types';

export interface ScoreBreakdown {
  total: number;
  harmony: number;
  completeness: number;
  interest: number;
  label: string;
}

export function calculateMatchScore(
  layers: ActiveLayer[],
  garmentFor: (id: string) => Garment | undefined,
): ScoreBreakdown {
  const visible = layers.filter((layer) => layer.visible);
  if (visible.length === 0) {
    return { total: 0, harmony: 0, completeness: 0, interest: 0, label: 'A blank canvas' };
  }

  const garments = visible.map((layer) => garmentFor(layer.garmentId)).filter(Boolean) as Garment[];
  const hasCostume = garments.some((garment) => garment.category === 'costumes');
  const hasDress = garments.some((garment) => garment.category === 'dresses');
  const categories = new Set(garments.map((garment) => garment.category));

  let completeness = 30;
  if (hasCostume) completeness = 94;
  else {
    if (hasDress) completeness += 30;
    else if (categories.has('tops') && categories.has('bottoms')) completeness += 34;
    else if (categories.has('tops') || categories.has('bottoms')) completeness += 12;
    if (categories.has('footwear')) completeness += 18;
    if (categories.has('outerwear')) completeness += 10;
    if (categories.has('accessories')) completeness += 10;
    if (categories.has('headwear')) completeness += 8;
  }
  completeness = Math.min(100, completeness);

  const colorEntries = visible.map((layer) => rgbToHsl(layer.color));
  const chromatic = colorEntries.filter(([, saturation]) => saturation > 16);
  let harmony = 72;
  if (chromatic.length === 0) {
    harmony = 92;
  } else if (chromatic.length === 1) {
    harmony = 88;
  } else {
    let totalDistance = 0;
    let pairs = 0;
    for (let i = 0; i < chromatic.length; i += 1) {
      for (let j = i + 1; j < chromatic.length; j += 1) {
        const distance = hueDistance(chromatic[i][0], chromatic[j][0]);
        totalDistance += distance;
        pairs += 1;
      }
    }
    const average = pairs ? totalDistance / pairs : 0;
    if (average < 28) harmony = 96;
    else if (average < 55) harmony = 88;
    else if (average < 90) harmony = 79;
    else if (average < 130) harmony = 68;
    else harmony = 58;
  }

  const layering = visible.length;
  const interest = Math.min(100, 45 + layering * 7 + (categories.has('accessories') ? 8 : 0));

  const raw = harmony * 0.48 + completeness * 0.34 + interest * 0.18;
  const total = Math.max(0, Math.min(100, Math.round(raw)));
  const label =
    total >= 92
      ? 'Editorial perfection'
      : total >= 82
        ? 'Runway-ready'
        : total >= 70
          ? 'Beautifully composed'
          : total >= 55
            ? 'A promising start'
            : 'More drama, please';

  return { total, harmony: Math.round(harmony), completeness: Math.round(completeness), interest: Math.round(interest), label };
}
