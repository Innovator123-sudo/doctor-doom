'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import {
  Download,
  FileJson,
  ImagePlus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { GarmentThumb } from '@/components/GarmentThumb';
import { dataUrlToBlob } from '@/lib/media';
import { scrollToId } from '@/lib/launchSnap';
import { sound } from '@/lib/sound';
import { downloadBlob, formatDate, formatTimestamp } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { toast } from '@/store/useToastStore';
import type { StoredLook } from '@/types';

export function MyLooks() {
  const savedLooks = useAppStore((state) => state.savedLooks);
  const loadLookLayers = useAppStore((state) => state.loadLookLayers);
  const setPose = useAppStore((state) => state.setPose);
  const setScene = useAppStore((state) => state.setScene);
  const deleteLook = useAppStore((state) => state.deleteLook);
  const importLooks = useAppStore((state) => state.importLooks);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleLoad = (look: StoredLook) => {
    loadLookLayers(look.layers);
    setPose(look.pose);
    setScene(look.scene);
    sound.chime();
    toast.magic('Back on the muse', 'The saved layers are live in the studio. Restyle freely — undo is waiting.');
    window.setTimeout(() => scrollToId('studio'), 240);
  };

  const handleDelete = (id: string) => {
    if (confirmId !== id) {
      setConfirmId(id);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      confirmTimer.current = setTimeout(() => setConfirmId(null), 3200);
      return;
    }
    deleteLook(id);
    setConfirmId(null);
    sound.click();
    toast.show('Look removed', { description: 'The snapshot is no longer stored in this browser.' });
  };

  const handleDownload = async (look: StoredLook) => {
    try {
      setBusyId(look.id);
      const blob = await dataUrlToBlob(look.resultImage);
      downloadBlob(blob, `snapstyle-look-${look.createdAt}.jpg`);
      toast.success('Downloaded', 'The saved try-on is yours.');
    } catch {
      toast.error('Could not download that look', 'The stored image may be incomplete. Re-snap to create a fresh one.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = () => {
    if (savedLooks.length === 0) return;
    const payload = {
      app: 'SNAPSTYLE',
      version: 1,
      exportedAt: new Date().toISOString(),
      looks: savedLooks,
    };
    try {
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      downloadBlob(blob, `snapstyle-looks-${new Date().toISOString().slice(0, 10)}.json`);
      sound.chime();
      toast.success('Archive exported', `${savedLooks.length} look${savedLooks.length === 1 ? '' : 's'} packed with every layer and colour.`);
    } catch {
      toast.error('The export did not complete');
    }
  };

  const handleImport = async (file: File) => {
    if (file.size > 24 * 1024 * 1024) {
      toast.error('That archive is too large', 'Keep the JSON under 24 MB. The atelier stores twelve looks.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { looks?: unknown }).looks)
          ? (parsed as { looks: unknown[] }).looks
          : null;
      if (!list) throw new Error('missing looks');
      const count = importLooks(list as StoredLook[]);
      if (!count) {
        toast.error('No new looks found', 'The archive was empty or every look was already in this browser.');
        return;
      }
      sound.chime();
      toast.magic('Archive restored', `${count} look${count === 1 ? '' : 's'} imported into this browser.`);
    } catch {
      toast.error('That file is not a SNAPSTYLE archive', 'Export a JSON file from this page, then try importing it again.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <section id="looks" className="looks-section section">
      <div className="container">
        <header className="looks-head">
          <div>
            <p className="eyebrow eyebrow--ink">
              <span className="eyebrow__line eyebrow__line--ink" aria-hidden="true" />
              Act III — The keepsakes
            </p>
            <h2 className="looks-head__title">
              Your looks, <em>kept</em>.
            </h2>
          </div>
          <div className="looks-head__side">
            <p>
              Up to twelve snapshots live in this browser. Export the archive before clearing site
              data — it carries the image, every layer and the exact colours.
            </p>
            <div className="looks-tools">
              <button type="button" className="btn btn--outline-dark btn--sm" onClick={handleExport} disabled={savedLooks.length === 0}>
                <Download size={14} strokeWidth={1.6} />
                Export
              </button>
              <button type="button" className="btn btn--outline-dark btn--sm" onClick={() => fileRef.current?.click()}>
                <Upload size={14} strokeWidth={1.6} />
                Import
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleImport(file);
                }}
              />
            </div>
          </div>
        </header>

        {savedLooks.length === 0 ? (
          <div className="looks-empty">
            <div className="looks-empty__stack" aria-hidden="true">
              <span className="looks-empty__card looks-empty__card--back">
                <GarmentThumb itemId="bias-gown" />
              </span>
              <span className="looks-empty__card looks-empty__card--mid">
                <GarmentThumb itemId="doom-helm" />
              </span>
              <span className="looks-empty__card looks-empty__card--front">
                <GarmentThumb itemId="doom-sovereign" />
              </span>
            </div>
            <div className="looks-empty__copy">
              <p className="panel-kicker">No snapshots yet</p>
              <h3>The first reveal is the best one.</h3>
              <p>
                Style the muse, open MAGIC SNAP, and the atelier will drape the exact look onto your
                portrait — then keep the card here.
              </p>
              <button type="button" className="btn btn--primary" onClick={() => scrollToId('studio')}>
                <Sparkles size={15} strokeWidth={1.6} />
                Start styling
              </button>
            </div>
            <div className="looks-empty__note">
              <ImagePlus size={15} strokeWidth={1.6} />
              <span>Saved locally. No upload, no cloud, no account.</span>
            </div>
          </div>
        ) : (
          <>
            <div className="looks-meta">
              <span>
                {String(savedLooks.length).padStart(2, '0')} / 12 kept
              </span>
              <span className="looks-meta__line" aria-hidden="true" />
              <span>Stored in this browser</span>
            </div>
            <div className="looks-grid">
              {savedLooks.map((look) => {
                const names = look.layers
                  .filter((layer) => layer.visible)
                  .map((layer) => layer.garmentId.replace(/-/g, ' '))
                  .slice(0, 2);
                return (
                  <article key={look.id} className="look-card">
                    <div className="look-card__image">
                      <Image
                        src={look.resultImage}
                        alt={`Saved try-on from ${formatDate(look.createdAt)}`}
                        fill
                        unoptimized
                        sizes="(max-width: 700px) 90vw, (max-width: 1100px) 45vw, 30vw"
                      />
                      <div className="look-card__veil" aria-hidden="true" />
                      <span className="look-card__score">
                        <strong>{look.score}</strong>
                        <small>match</small>
                      </span>
                      <span className="look-card__mode">{look.mode}</span>
                    </div>
                    <div className="look-card__body">
                      <div className="look-card__top">
                        <div>
                          <span className="look-card__date">{formatTimestamp(look.createdAt)}</span>
                          <h3>{names.join(' · ') || 'A saved look'}</h3>
                        </div>
                        <span className="look-card__count">{look.layers.length} pcs</span>
                      </div>
                      <div className="look-card__actions">
                        <button type="button" className="btn btn--outline-dark btn--sm" onClick={() => handleLoad(look)}>
                          <Wand2 size={14} strokeWidth={1.6} />
                          Wear it again
                        </button>
                        <button
                          type="button"
                          className="icon-button icon-button--paper"
                          onClick={() => void handleDownload(look)}
                          disabled={busyId === look.id}
                          aria-label="Download this saved look"
                          title="Download"
                        >
                          <Download size={15} strokeWidth={1.6} />
                        </button>
                        <button
                          type="button"
                          className={`icon-button icon-button--paper look-card__delete ${confirmId === look.id ? 'is-confirming' : ''}`}
                          onClick={() => handleDelete(look.id)}
                          aria-label={confirmId === look.id ? 'Confirm removal' : 'Remove this saved look'}
                          title={confirmId === look.id ? 'Tap again to remove' : 'Remove'}
                        >
                          {confirmId === look.id ? <span>Sure?</span> : <Trash2 size={15} strokeWidth={1.6} />}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}

              <button
                type="button"
                className="look-card look-card--new"
                onClick={() => scrollToId('studio')}
              >
                <span className="look-card--new__icon">
                  <Sparkles size={20} strokeWidth={1.5} />
                </span>
                <strong>Create the next one</strong>
                <span>Return to the studio, restyle, and let the storm do the rest.</span>
                <span className="look-card--new__cta">
                  Open the studio
                  <FileJson size={13} strokeWidth={1.5} />
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
