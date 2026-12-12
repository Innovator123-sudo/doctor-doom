'use client';

import { useId } from 'react';
import { GARMENT_BY_ID } from '@/lib/catalog';
import { garmentArtInner } from '@/lib/garmentArt';
import { cn } from '@/lib/utils';
import type { ActiveLayer, Pose } from '@/types';
import { ModelFigure } from './ModelFigure';

export function GarmentLayer({
  layer,
  animate = true,
  className,
  zIndex,
}: {
  layer: ActiveLayer;
  animate?: boolean;
  className?: string;
  zIndex?: number;
}) {
  const reactId = useId();
  const garment = GARMENT_BY_ID.get(layer.garmentId);
  if (!garment || !layer.visible) return null;
  return (
    <svg
      viewBox="0 0 480 820"
      className={cn('garment-stage-svg', animate && 'garment-stage-svg--apply', className)}
      style={{ zIndex }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{
        __html: garmentArtInner(garment, layer.color, `stage_${reactId.replace(/:/g, '')}_${layer.uid}`),
      }}
    />
  );
}

export function LookFigure({
  layers,
  pose = 'front',
  animate = false,
  className,
  stageLabel = true,
}: {
  layers: ActiveLayer[];
  pose?: Pose;
  animate?: boolean;
  className?: string;
  stageLabel?: boolean;
}) {
  return (
    <div className={cn('look-figure', className)}>
      {stageLabel ? (
        <div className="pointer-events-none absolute inset-x-0 top-[6%] z-0 flex justify-center">
          <span className="font-display text-[clamp(3.8rem,10vw,8.5rem)] leading-none italic text-white/[.045]">
            Atelier
          </span>
        </div>
      ) : null}
      <div className={`look-pose look-pose--${pose}`}>
        <ModelFigure pose={pose} />
        {layers.map((layer) => (
          <GarmentLayer key={layer.uid} layer={layer} animate={animate} />
        ))}
      </div>
    </div>
  );
}
