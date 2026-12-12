'use client';

import { useCallback, useState } from 'react';
import Image from 'next/image';
import {
  Download,
  RotateCcw,
  Share2,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { GARMENT_BY_ID } from '@/lib/catalog';
import { renderSnapshotCard } from '@/lib/snapshotCard';
import { sound } from '@/lib/sound';
import { copyText, downloadBlob, formatTimestamp } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { toast } from '@/store/useToastStore';
import type { ActiveLayer, TryOnMode } from '@/types';
import { MatchRing } from './ui/MatchRing';

export function SnapshotCard({
  image,
  layers,
  score,
  mode,
  createdAt = Date.now(),
  notes,
  detection,
  saved = false,
  onSave,
  onResnap,
  onTweak,
  onAdjust,
  actionsEnabled = true,
  className,
}: {
  image: string;
  layers: ActiveLayer[];
  score: number;
  mode: TryOnMode;
  createdAt?: number;
  notes?: string;
  detection?: { found: boolean; multiple: boolean; numberOfPeople: number; confidence: number };
  saved?: boolean;
  onSave?: () => void;
  onResnap?: () => void;
  onTweak?: () => void;
  onAdjust?: () => void;
  actionsEnabled?: boolean;
  className?: string;
}) {
  const settings = useAppStore((state) => state.settings);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const labels = layers
    .filter((layer) => layer.visible)
    .map((layer) => GARMENT_BY_ID.get(layer.garmentId)?.name)
    .filter(Boolean) as string[];
  const modeLabel = mode === 'photoreal' ? 'Photoreal drape' : mode === 'stylized' ? 'Stylized drape' : 'Silhouette study';
  const retake = detection ? !detection.found || detection.multiple : false;

  const buildCard = useCallback(async () => {
    return renderSnapshotCard({
      image,
      layers,
      score,
      mode,
      timestamp: createdAt,
      watermark: settings.watermark,
    });
  }, [image, layers, score, mode, createdAt, settings.watermark]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const blob = await buildCard();
      downloadBlob(blob, `snapstyle-look-${createdAt}.png`);
      sound.chime();
      toast.success('Saved in style', 'Your snapshot card has been downloaded.');
    } catch {
      toast.error('That download didn’t work', 'Try again, or take a fresh snap.');
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const blob = await buildCard();
      const file = new File([blob], 'snapstyle-look.png', { type: 'image/png' });
      const text = `I just styled ${labels.length > 1 ? `${labels.length} pieces` : 'a look'} at the SNAPSTYLE virtual atelier.`;
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: 'My SNAPSTYLE look', text, files: [file] });
        toast.success('Shared', 'Your look is out in the world.');
      } else {
        await copyText(`${text} ${window.location.origin}`);
        toast.success('Link copied', 'Sharing isn’t available here, so we copied the atelier link for you.');
      }
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') {
        toast.error('Sharing took a detour', 'We couldn’t prepare the card. Download it instead.');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className={`snapshot-card ${className ?? ''}`}>
      <div className="snapshot-card__paper">
        <div className="snapshot-card__image-wrap">
          <Image
            src={image}
            alt={`You wearing your ${labels.join(', ') || 'SNAPSTYLE'} look`}
            fill
            unoptimized
            sizes="(max-width: 768px) 88vw, 560px"
            className="snapshot-card__image"
          />
          <div className="snapshot-card__photo-grain" aria-hidden="true" />
          <div className="snapshot-card__photo-meta">
            <span>SNAPSTYLE</span>
            <span>{mode === 'photoreal' ? 'PHOTOREAL' : 'STYLIZED'}</span>
          </div>
        </div>
        <div className="snapshot-card__caption">
          <div className="snapshot-card__caption-main">
            <div>
              <p className="eyebrow">The look, worn.</p>
              <p className="snapshot-card__date">{formatTimestamp(createdAt)}</p>
            </div>
            <MatchRing score={score} />
          </div>
          <div className="snapshot-card__chips">
            {labels.slice(0, 3).map((label) => (
              <span key={label} className="outfit-chip">
                {label}
              </span>
            ))}
            {labels.length > 3 ? <span className="outfit-chip">+{labels.length - 3}</span> : null}
            {labels.length === 0 ? <span className="outfit-chip">Bare canvas</span> : null}
          </div>
          <div className="snapshot-card__mode">
            <Sparkles size={13} strokeWidth={1.5} />
            {modeLabel}
            {settings.watermark ? <span className="snapshot-card__watermark">STYLED ON SNAPSTYLE</span> : null}
          </div>
        </div>
      </div>

      {notes ? (
        <div className={`snapshot-note snapshot-note--${mode}`}>
          <Wand2 size={15} strokeWidth={1.5} />
          <p>{notes}</p>
        </div>
      ) : null}

      {retake ? (
        <div className="snapshot-retake">
          <p>
            {detection?.found
              ? `${detection.numberOfPeople} people were in frame. For the cleanest drape, retake with just you.`
              : 'We couldn’t read a person clearly in this frame. Retake with your face and shoulders in view.'}
          </p>
          {onResnap ? (
            <button type="button" className="text-link" onClick={onResnap}>
              <RotateCcw size={13} strokeWidth={1.5} />
              Retake
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="snapshot-actions">
        <button type="button" className="btn btn--primary btn--sm" onClick={handleDownload} disabled={!actionsEnabled || downloading}>
          <Download size={15} strokeWidth={1.5} />
          {downloading ? 'Making card…' : 'Download'}
        </button>
        <button type="button" className="btn btn--outline btn--sm" onClick={handleShare} disabled={!actionsEnabled || sharing}>
          <Share2 size={15} strokeWidth={1.5} />
          {sharing ? 'Sharing…' : 'Share'}
        </button>
        <button
          type="button"
          className={`btn btn--outline btn--sm ${saved ? 'is-saved' : ''}`}
          onClick={() => {
            if (!onSave || saved) return;
            onSave();
            sound.chime();
          }}
          disabled={!actionsEnabled || saved}
        >
          <Shirt size={15} strokeWidth={1.5} />
          {saved ? 'Saved ✓' : 'Save look'}
        </button>
      </div>
      <div className="snapshot-actions snapshot-actions--secondary">
        {onResnap ? (
          <button type="button" className="text-button" onClick={onResnap}>
            <RotateCcw size={14} strokeWidth={1.5} />
            Re-snap
          </button>
        ) : null}
        {onAdjust ? (
          <button type="button" className="text-button" onClick={onAdjust}>
            <SlidersHorizontal size={14} strokeWidth={1.5} />
            Adjust fit
          </button>
        ) : null}
        {onTweak ? (
          <button type="button" className="text-button" onClick={onTweak}>
            <Wand2 size={14} strokeWidth={1.5} />
            Tweak outfit
          </button>
        ) : null}
      </div>
    </div>
  );
}
