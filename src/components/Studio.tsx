'use client';

import { useCallback, useState } from 'react';
import { Layers3, ShieldCheck, Sparkles, Undo2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { GarmentDetail } from './GarmentDetail';
import { LayerPanel } from './LayerPanel';
import { ModelStage } from './ModelStage';
import { Wardrobe } from './Wardrobe';

export function Studio() {
  const [previewGarmentId, setPreviewGarmentId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'wardrobe' | 'layers'>('wardrobe');
  const layers = useAppStore((state) => state.activeLayers);
  const visible = layers.filter((layer) => layer.visible).length;

  const openWardrobe = useCallback(() => {
    setMobileTab('wardrobe');
    window.requestAnimationFrame(() => {
      const target = document.getElementById('wardrobe-title');
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, []);

  return (
    <section id="studio" className="studio-section section">
      <div className="container">
        <header className="studio-head">
          <div className="studio-head__copy">
            <p className="eyebrow eyebrow--ink">
              <span className="eyebrow__line eyebrow__line--ink" aria-hidden="true" />
              Act I — The dressing room
            </p>
            <h2 className="studio-head__title">
              Compose your <em>look</em>.
            </h2>
            <p className="studio-head__lead">
              Build the silhouette piece by piece. The atelier resolves collisions, keeps the layering
              honest, and scores the composition as you go.
            </p>
          </div>
          <div className="studio-head__acts">
            <div className="act-chip is-active">
              <span>01</span>
              <div>
                <strong>Style</strong>
                <small>32 pieces, 50 undos</small>
              </div>
            </div>
            <div className="act-chip">
              <span>02</span>
              <div>
                <strong>Snap</strong>
                <small>Your portrait, your mirror</small>
              </div>
            </div>
            <div className="act-chip">
              <span>03</span>
              <div>
                <strong>Become</strong>
                <small>The look, worn</small>
              </div>
            </div>
          </div>
        </header>

        <div className="studio-layout">
          <div className={cn('studio-col studio-col--wardrobe', mobileTab !== 'wardrobe' && 'is-mobile-hidden')}>
            <Wardrobe onPreview={setPreviewGarmentId} onInspect={setDetailId} />
          </div>

          <div className="studio-col studio-col--stage">
            <ModelStage
              previewGarmentId={previewGarmentId}
              onOpenWardrobe={openWardrobe}
            />
          </div>

          <div className={cn('studio-col studio-col--layers', mobileTab !== 'layers' && 'is-mobile-hidden')}>
            <LayerPanel onPreview={setPreviewGarmentId} />
          </div>

          <div className="studio-mobile-tabs" role="tablist" aria-label="Studio panels">
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'wardrobe'}
              className={cn(mobileTab === 'wardrobe' && 'is-active')}
              onClick={() => setMobileTab('wardrobe')}
            >
              <Sparkles size={15} strokeWidth={1.6} />
              Wardrobe
              <span>32</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'layers'}
              className={cn(mobileTab === 'layers' && 'is-active')}
              onClick={() => setMobileTab('layers')}
            >
              <Layers3 size={15} strokeWidth={1.6} />
              The look
              <span>{visible}</span>
            </button>
          </div>
        </div>

        <div className="studio-footnotes">
          <span>
            <ShieldCheck size={14} strokeWidth={1.6} />
            Every change is saved in this browser only
          </span>
          <span>
            <Undo2 size={14} strokeWidth={1.6} />
            Fifty steps of undo, always
          </span>
          <span>
            <Sparkles size={14} strokeWidth={1.6} />
            Costumes and dresses clear the line for you
          </span>
        </div>
      </div>

      <GarmentDetail
        key={detailId ?? 'closed'}
        itemId={detailId}
        onClose={() => setDetailId(null)}
      />
    </section>
  );
}
