'use client';

import { useId } from 'react';
import { GARMENT_BY_ID } from '@/lib/catalog';
import { garmentArtInner } from '@/lib/garmentArt';
import { cn } from '@/lib/utils';

export function GarmentThumb({
  itemId,
  color,
  className,
  label,
}: {
  itemId: string;
  color?: string;
  className?: string;
  label?: string;
}) {
  const reactId = useId();
  const garment = GARMENT_BY_ID.get(itemId);
  if (!garment) return null;
  const fill = color ?? garment.colors[0];
  return (
    <svg
      viewBox={garment.artBox.join(' ')}
      className={cn('h-full w-full', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      preserveAspectRatio="xMidYMid meet"
      dangerouslySetInnerHTML={{
        __html: garmentArtInner(garment, fill, `thumb_${reactId.replace(/:/g, '')}`),
      }}
    />
  );
}
