'use client';

import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Redo2,
  RotateCcw,
  Shuffle,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { GarmentThumb } from '@/components/GarmentThumb';
import { CATEGORY_LABEL, GARMENT_BY_ID } from '@/lib/catalog';
import { calculateMatchScore } from '@/lib/matchScore';
import { sound } from '@/lib/sound';
import { cn, formatPrice } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { toast } from '@/store/useToastStore';
import { MatchRing } from './ui/MatchRing';

export function LayerPanel({ onPreview }: { onPreview?: (id: string | null) => void }) {
  const layers = useAppStore((state) => state.activeLayers);
  const selectedUid = useAppStore((state) => state.selectedUid);
  const past = useAppStore((state) => state.past);
  const future = useAppStore((state) => state.future);
  const selectLayer = useAppStore((state) => state.selectLayer);
  const removeLayer = useAppStore((state) => state.removeLayer);
  const toggleLayer = useAppStore((state) => state.toggleLayer);
  const setLayerColor = useAppStore((state) => state.setLayerColor);
  const reorderLayers = useAppStore((state) => state.reorderLayers);
  const undo = useAppStore((state) => state.undo);
  const redo = useAppStore((state) => state.redo);
  const clearLook = useAppStore((state) => state.clearLook);
  const resetLook = useAppStore((state) => state.resetLook);
  const surpriseLook = useAppStore((state) => state.surpriseLook);
  const [dragged, setDragged] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const score = calculateMatchScore(layers, (id) => GARMENT_BY_ID.get(id));
  const visibleCount = layers.filter((layer) => layer.visible).length;

  const handleDrop = (toIndex: number) => {
    if (dragged === null || dragged === toIndex) {
      setDragged(null);
      setDragOver(null);
      return;
    }
    reorderLayers(dragged, toIndex);
    sound.whoosh();
    setDragged(null);
    setDragOver(null);
  };

  return (
    <aside className="layers-panel panel panel--light" aria-labelledby="layers-title">
      <header className="panel-head">
        <div>
          <p className="panel-kicker">
            <span className="panel-kicker__dot panel-kicker__dot--magenta" aria-hidden="true" />
            {visibleCount} of {layers.length} visible
          </p>
          <h3 id="layers-title" className="panel-title">
            The Look
          </h3>
        </div>
        <div className="history-buttons">
          <button
            type="button"
            className="icon-button icon-button--paper"
            onClick={() => {
              undo();
              sound.click();
            }}
            disabled={past.length === 0}
            aria-label={`Undo${past.length ? ` (${past.length} steps available)` : ''}`}
            title="Undo · ⌘Z"
          >
            <Undo2 size={15} strokeWidth={1.6} />
          </button>
          <button
            type="button"
            className="icon-button icon-button--paper"
            onClick={() => {
              redo();
              sound.click();
            }}
            disabled={future.length === 0}
            aria-label={`Redo${future.length ? ` (${future.length} steps available)` : ''}`}
            title="Redo · ⇧⌘Z"
          >
            <Redo2 size={15} strokeWidth={1.6} />
          </button>
        </div>
      </header>

      {layers.length === 0 ? (
        <div className="layers-empty">
          <span>00</span>
          <p>The rail is empty.</p>
          <small>Every great look starts with one piece.</small>
        </div>
      ) : (
        <>
          <div className="layers-order">
            <span>Back to front</span>
            <span>{layers.length}/40 layers</span>
          </div>
          <div className="layer-list">
            {layers.map((layer, index) => {
              const garment = GARMENT_BY_ID.get(layer.garmentId);
              if (!garment) return null;
              const selected = selectedUid === layer.uid;
              return (
                <div
                  key={layer.uid}
                  className={cn(
                    'layer-row',
                    selected && 'is-selected',
                    !layer.visible && 'is-hidden',
                    dragged === index && 'is-dragging',
                    dragOver === index && dragged !== index && 'is-drop-target',
                  )}
                  draggable
                  onDragStart={(event) => {
                    setDragged(index);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', String(index));
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOver(index);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    handleDrop(index);
                  }}
                  onDragEnd={() => {
                    setDragged(null);
                    setDragOver(null);
                  }}
                  onMouseEnter={() => onPreview?.(garment.id)}
                  onMouseLeave={() => onPreview?.(null)}
                >
                  <div className="layer-row__main">
                    <span className="layer-grip" aria-hidden="true">
                      <GripVertical size={13} strokeWidth={1.5} />
                    </span>
                    <span className={cn('layer-index', selected && 'is-active')}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      className="layer-thumb"
                      onClick={() => {
                        selectLayer(selected ? null : layer.uid);
                        sound.click();
                      }}
                      aria-expanded={selected}
                      aria-label={`${garment.name}, ${selected ? 'hide' : 'show'} layer controls`}
                    >
                      <GarmentThumb itemId={garment.id} color={layer.color} />
                    </button>
                    <button
                      type="button"
                      className="layer-copy"
                      onClick={() => {
                        selectLayer(selected ? null : layer.uid);
                        sound.click();
                      }}
                    >
                      <strong>{garment.name}</strong>
                      <span>
                        {CATEGORY_LABEL[garment.category]} · {garment.fabric}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={cn('layer-eye', !layer.visible && 'is-off')}
                      onClick={() => {
                        toggleLayer(layer.uid);
                        sound.click();
                      }}
                      aria-label={layer.visible ? `Hide ${garment.name}` : `Show ${garment.name}`}
                      aria-pressed={layer.visible}
                    >
                      {layer.visible ? <Eye size={14} strokeWidth={1.6} /> : <EyeOff size={14} strokeWidth={1.6} />}
                    </button>
                    <button
                      type="button"
                      className="layer-remove"
                      onClick={() => {
                        removeLayer(layer.uid);
                        sound.whoosh();
                        toast.show('Removed from the look', { description: `${garment.name} is back on the rail.` });
                      }}
                      aria-label={`Remove ${garment.name}`}
                    >
                      <X size={14} strokeWidth={1.6} />
                    </button>
                  </div>

                  {selected ? (
                    <div className="layer-details">
                      <div className="layer-details__top">
                        <div>
                          <span className="layer-details__label">Colour</span>
                          <div className="colour-row">
                            {garment.colors.map((color, colorIndex) => (
                              <button
                                key={color}
                                type="button"
                                className={cn('colour-dot colour-dot--lg', layer.color === color && 'is-active')}
                                style={{ backgroundColor: color }}
                                onClick={() => {
                                  setLayerColor(layer.uid, color);
                                  sound.click();
                                }}
                                title={garment.colorNames[colorIndex]}
                                aria-label={`Change ${garment.name} to ${garment.colorNames[colorIndex]}`}
                              />
                            ))}
                          </div>
                        </div>
                        <span className="layer-details__price">{formatPrice(garment.price)}</span>
                      </div>
                      <p className="layer-details__note">{garment.silhouette ?? garment.description}</p>
                      <div className="layer-details__actions">
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => reorderLayers(index, index - 1)}
                          disabled={index === 0}
                        >
                          <ChevronUp size={13} strokeWidth={1.6} />
                          Send back
                        </button>
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => reorderLayers(index, index + 1)}
                          disabled={index === layers.length - 1}
                        >
                          <ChevronDown size={13} strokeWidth={1.6} />
                          Bring forward
                        </button>
                        <button
                          type="button"
                          className="text-button text-button--danger"
                          onClick={() => {
                            removeLayer(layer.uid);
                            sound.whoosh();
                          }}
                        >
                          <Trash2 size={13} strokeWidth={1.5} />
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="layer-actions">
        <button
          type="button"
          className="btn btn--outline-dark btn--sm"
          onClick={() => {
            const name = surpriseLook();
            sound.whoosh();
            toast.magic('Surprise, styled', `“${name}” is now on the muse.`);
          }}
        >
          <Shuffle size={13} strokeWidth={1.6} />
          Surprise
        </button>
        <button
          type="button"
          className="btn btn--outline-dark btn--sm"
          onClick={() => {
            resetLook();
            sound.click();
            toast.show('Back to the opening look', {
              description: 'The Atelier Shirt, leather trousers and tuxedo are restored.',
            });
          }}
        >
          <RotateCcw size={13} strokeWidth={1.6} />
          Reset
        </button>
        <button
          type="button"
          className="btn btn--ghost-dark btn--sm"
          onClick={() => {
            clearLook();
            sound.whoosh();
            toast.show('The canvas is bare', {
              description: 'Use ⌘Z or the undo arrow to bring the look back.',
            });
          }}
          disabled={layers.length === 0}
        >
          <Trash2 size={13} strokeWidth={1.6} />
          Clear
        </button>
      </div>

      <div className="look-score">
        <div className="look-score__head">
          <div className="look-score__ring">
            <MatchRing score={score.total} size={74} />
          </div>
          <div className="look-score__copy">
            <span className="panel-kicker">Atelier verdict</span>
            <strong>{score.label}</strong>
            <p>
              {score.total >= 90
                ? 'A complete editorial statement. Ready for the flash.'
                : score.total >= 78
                  ? 'Strong composition. One more detail could take it further.'
                  : score.total >= 60
                    ? 'The foundation is good. Add a finishing layer.'
                    : 'A look in progress — keep styling.'}
            </p>
          </div>
        </div>
        <div className="score-breakdown">
          <div className="score-bar">
            <span>
              Colour harmony <em>{score.harmony}</em>
            </span>
            <div>
              <i style={{ width: `${score.harmony}%` }} />
            </div>
          </div>
          <div className="score-bar">
            <span>
              Completeness <em>{score.completeness}</em>
            </span>
            <div>
              <i style={{ width: `${score.completeness}%` }} />
            </div>
          </div>
          <div className="score-bar">
            <span>
              Interest &amp; layering <em>{score.interest}</em>
            </span>
            <div>
              <i style={{ width: `${score.interest}%` }} />
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
