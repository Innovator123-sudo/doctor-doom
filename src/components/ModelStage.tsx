'use client';

import {
  Aperture,
  Building2,
  CloudLightning,
  MoonStar,
  Sparkles,
  Wind,
} from 'lucide-react';
import { GARMENT_BY_ID } from '@/lib/catalog';
import { calculateMatchScore } from '@/lib/matchScore';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import type { Pose, Scene } from '@/types';
import { LookFigure } from './LookFigure';
import { MagicSnapButton } from './MagicSnapButton';
import { MatchRing } from './ui/MatchRing';

const POSES: { id: Pose; label: string; hint: string }[] = [
  { id: 'front', label: 'Front', hint: 'The clean line' },
  { id: 'three-quarter', label: '3/4', hint: 'The editorial turn' },
  { id: 'profile', label: 'Profile', hint: 'The silhouette' },
];

const SCENES: { id: Scene; label: string; icon: typeof Aperture }[] = [
  { id: 'studio', label: 'Atelier', icon: Aperture },
  { id: 'runway', label: 'Runway', icon: Wind },
  { id: 'street', label: 'Street', icon: Building2 },
  { id: 'aurora', label: 'Aurora', icon: MoonStar },
];

export function ModelStage({
  previewGarmentId,
  onOpenWardrobe,
}: {
  previewGarmentId?: string | null;
  onOpenWardrobe: () => void;
}) {
  const layers = useAppStore((state) => state.activeLayers);
  const pose = useAppStore((state) => state.pose);
  const scene = useAppStore((state) => state.scene);
  const selectedUid = useAppStore((state) => state.selectedUid);
  const setPose = useAppStore((state) => state.setPose);
  const setScene = useAppStore((state) => state.setScene);
  const score = calculateMatchScore(layers, (id) => GARMENT_BY_ID.get(id));
  const visibleLayers = layers.filter((layer) => layer.visible);
  const selectedLayer = layers.find((layer) => layer.uid === selectedUid);
  const previewGarment = GARMENT_BY_ID.get(previewGarmentId ?? selectedLayer?.garmentId ?? '');
  const focusGarment = previewGarment;
  const canShowGhost = focusGarment && pose === 'front';

  const ghostStyle = focusGarment
    ? {
        left: `${(focusGarment.snapBox[0] / 480) * 100}%`,
        top: `${(focusGarment.snapBox[1] / 820) * 100}%`,
        width: `${(focusGarment.snapBox[2] / 480) * 100}%`,
        height: `${(focusGarment.snapBox[3] / 820) * 100}%`,
      }
    : undefined;

  return (
    <section className="model-stage" aria-labelledby="muse-title">
      <header className="model-stage__head">
        <div>
          <p className="panel-kicker">Live atelier</p>
          <h3 id="muse-title" className="model-stage__title">
            The muse <span>/ Look 01</span>
          </h3>
        </div>
        <div className="pose-switch" role="group" aria-label="Choose a pose">
          {POSES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn('pose-switch__button', pose === item.id && 'is-active')}
              aria-pressed={pose === item.id}
              title={item.hint}
              onClick={() => setPose(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className={cn('stage-scene', `stage-scene--${scene}`)}>
        <div className="stage-scene__wash" aria-hidden="true" />
        <div className="stage-scene__floor" aria-hidden="true" />
        <div className="stage-scene__grain" aria-hidden="true" />

        <div className="stage-hud">
          <span className="stage-hud__chip">
            <span className="live-dot" aria-hidden="true" />
            Local try-on
          </span>
          <span className="stage-hud__scene">
            {SCENES.find((item) => item.id === scene)?.label} / {pose === 'three-quarter' ? '3/4' : pose}
          </span>
        </div>

        <div className="stage-score">
          <MatchRing score={score.total} size={62} />
          <div>
            <span>Match</span>
            <strong>{score.label}</strong>
          </div>
        </div>

        <div className="stage-figure">
          <div className="stage-figure__inner">
            <LookFigure
              layers={layers}
              pose={pose}
              animate
              stageLabel={false}
              className="stage-look"
            />
            {canShowGhost && ghostStyle ? (
              <div className="stage-zone-ghost" style={ghostStyle} aria-hidden="true">
                <span>{focusGarment.name}</span>
              </div>
            ) : null}
            {visibleLayers.length === 0 ? (
              <div className="stage-empty">
                <span className="stage-empty__icon">
                  <Sparkles size={18} strokeWidth={1.5} />
                </span>
                <p>An open rail, a bare canvas.</p>
                <button type="button" className="btn btn--gold btn--sm" onClick={onOpenWardrobe}>
                  Choose the first piece
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="stage-caption">
          <div className="stage-caption__pieces">
            <span className="stage-caption__label">On the muse</span>
            <strong>
              {visibleLayers.length === 0
                ? 'Nothing yet'
                : `${visibleLayers.length} piece${visibleLayers.length === 1 ? '' : 's'}`}
            </strong>
          </div>
          <div className="stage-caption__hint">
            <CloudLightning size={14} strokeWidth={1.5} />
            The storm is waiting
          </div>
        </div>
      </div>

      <div className="stage-toolbar">
        <div className="scene-switch" role="group" aria-label="Choose a scene">
          {SCENES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={cn('scene-switch__button', `scene-switch__button--${item.id}`, scene === item.id && 'is-active')}
                aria-pressed={scene === item.id}
                onClick={() => setScene(item.id)}
              >
                <span className="scene-switch__dot" aria-hidden="true" />
                <Icon size={13} strokeWidth={1.5} aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="stage-cta">
          <MagicSnapButton onClick={undefined} />
          <p>
            {score.total >= 85
              ? 'This look is ready for its close-up.'
              : 'Add a shoe, a layer, or a little more nerve.'}
          </p>
        </div>
      </div>

      <div className="mobile-snap-bar">
        <div>
          <span>Match {score.total}</span>
          <strong>{score.label}</strong>
        </div>
        <MagicSnapButton compact onClick={undefined} />
      </div>
    </section>
  );
}
