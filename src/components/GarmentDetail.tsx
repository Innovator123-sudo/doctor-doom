'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Check, Sparkles, Wand2 } from 'lucide-react';
import { GARMENT_BY_ID } from '@/lib/catalog';
import { sound } from '@/lib/sound';
import { cn, formatPrice } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { toast } from '@/store/useToastStore';
import { GarmentThumb } from './GarmentThumb';
import { Modal } from './ui/Modal';

export function GarmentDetail({
  itemId,
  onClose,
}: {
  itemId: string | null;
  onClose: () => void;
}) {
  const garment = itemId ? GARMENT_BY_ID.get(itemId) : undefined;
  const layers = useAppStore((state) => state.activeLayers);
  const addGarment = useAppStore((state) => state.addGarment);
  const setLayerColor = useAppStore((state) => state.setLayerColor);
  const active = layers.find((layer) => layer.garmentId === itemId);
  const [color, setColor] = useState(garment?.colors[0] ?? '#F7F4EF');

  useEffect(() => {
    if (!garment) return;
    const existing = layers.find((layer) => layer.garmentId === garment.id);
    setColor(existing?.color ?? garment.colors[0]);
  }, [garment, layers]);

  if (!garment) return null;

  const handleWear = () => {
    if (active) {
      setLayerColor(active.uid, color);
      sound.chime();
      toast.success('Colour changed', `${garment.name} is now ${garment.colorNames[garment.colors.indexOf(color)] ?? 'recoloured'}.`);
    } else {
      const outcome = addGarment(garment.id, color);
      sound.pop();
      if (outcome.conflict === 'costume') {
        toast.magic('The full archive, worn', 'A complete costume clears the stage and keeps your accessories.');
      } else if (outcome.status === 'added') {
        toast.success('Added to the look', `${garment.name} — ${garment.fabric}.`);
      }
    }
    onClose();
  };

  return (
    <Modal open={Boolean(itemId)} onClose={onClose} labelledBy="garment-detail-title" className="garment-detail">
      <div className="garment-detail__art">
        <div className="garment-detail__art-inner">
          <GarmentThumb itemId={garment.id} color={color} />
        </div>
        <span className="garment-detail__plate">Atelier illustration · 480 × 820</span>
        {garment.sourcePlate ? (
          <div className="garment-detail__source">
            <Image
              src={garment.sourcePlate}
              alt={`Archive plate for ${garment.name}`}
              width={471}
              height={353}
              unoptimized
            />
            <span>From the dossier</span>
          </div>
        ) : null}
      </div>

      <div className="garment-detail__body">
        <p className="eyebrow">{garment.category === 'costumes' ? 'A complete look' : garment.category}</p>
        <h2 id="garment-detail-title">{garment.name}</h2>
        <div className="garment-detail__meta">
          <span>{formatPrice(garment.price)}</span>
          <span>{garment.fabric}</span>
          {garment.isNew ? <span className="badge badge--gold">New in</span> : null}
          {garment.trending ? <span className="badge badge--coral">Trending</span> : null}
        </div>
        <p className="garment-detail__description">{garment.description}</p>

        <div className="garment-detail__row">
          <div>
            <span className="garment-detail__label">Colour — {garment.colorNames[garment.colors.indexOf(color)] ?? 'Custom'}</span>
            <div className="colour-row">
              {garment.colors.map((entry, index) => (
                <button
                  key={entry}
                  type="button"
                  className={cn('colour-dot colour-dot--lg', color === entry && 'is-active')}
                  style={{ backgroundColor: entry }}
                  onClick={() => {
                    setColor(entry);
                    sound.click();
                  }}
                  aria-label={`Select ${garment.colorNames[index]}`}
                  title={garment.colorNames[index]}
                />
              ))}
            </div>
          </div>
          <div>
            <span className="garment-detail__label">Silhouette</span>
            <p>{garment.silhouette ?? 'Considered, editorial'}</p>
          </div>
        </div>

        <div className="garment-detail__care">
          <Sparkles size={14} strokeWidth={1.5} />
          <p>{garment.care}</p>
        </div>

        <div className="garment-detail__actions">
          <button type="button" className="btn btn--primary" onClick={handleWear}>
            {active ? <Check size={15} strokeWidth={2} /> : <Wand2 size={15} strokeWidth={1.6} />}
            {active ? 'Apply this colour' : garment.category === 'costumes' ? 'Wear the full look' : 'Wear this piece'}
          </button>
          <button type="button" className="btn btn--outline-dark" onClick={onClose}>
            Keep browsing
          </button>
        </div>
        <p className="garment-detail__fineprint">
          {garment.category === 'costumes'
            ? 'A costume replaces the main outfit while keeping accessories. Undo always brings the last look back.'
            : 'Layer collisions are handled automatically — the atelier keeps the line clean.'}
        </p>
      </div>
    </Modal>
  );
}
