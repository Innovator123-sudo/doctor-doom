'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Plus,
  ScanLine,
  Sparkles,
} from 'lucide-react';
import { ARCHIVE_PLATES, ARCHIVE_WEARABLES } from '@/lib/archive';
import { GARMENT_BY_ID } from '@/lib/catalog';
import { scrollToId } from '@/lib/launchSnap';
import { sound } from '@/lib/sound';
import { cn, formatPrice } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { toast } from '@/store/useToastStore';
import { Modal } from './ui/Modal';

export function ArchiveFeature() {
  const [activePlate, setActivePlate] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const addGarment = useAppStore((state) => state.addGarment);
  const layers = useAppStore((state) => state.activeLayers);
  const plate = ARCHIVE_PLATES[activePlate];
  const isFront = plate.name === 'doom-front';

  const wearArchivePiece = (id: string) => {
    const garment = GARMENT_BY_ID.get(id);
    if (!garment) return;
    if (layers.some((layer) => layer.garmentId === id)) {
      toast.show('Already in the look', { description: `${garment.name} is on the muse.` });
      return;
    }
    const outcome = addGarment(id);
    sound.pop();
    if (outcome.conflict === 'costume') {
      toast.magic('The archive takes the stage', `${garment.name} cleared the main outfit and kept the accessories.`);
    } else {
      toast.success('Archive piece added', `${garment.name} is now on the muse.`);
    }
  };

  const wearFullArchive = () => {
    wearArchivePiece('doom-sovereign');
    window.setTimeout(() => scrollToId('studio'), 480);
  };

  return (
    <section id="archive" className="archive-section section">
      <div className="archive-section__aura" aria-hidden="true" />
      <div className="container">
        <header className="archive-head">
          <div>
            <p className="eyebrow eyebrow--gold">
              <span className="eyebrow__line eyebrow__line--gold" aria-hidden="true" />
              Act II — The archive capsule
            </p>
            <h2 className="archive-head__title">
              A dossier, <em>re-cut</em>.
            </h2>
          </div>
          <p className="archive-head__lead">
            The source catalogue is a schematic costume dossier — twelve plates of a classic
            villain’s wardrobe, drawn in flat green, steel and gold. We treated it like a couture
            archive: study the plate, redraw the seam, wear the idea.
          </p>
        </header>

        <div className="archive-grid">
          <div className="archive-visual">
            <figure className="archive-plate">
              <div className="archive-plate__bar">
                <span>Source plate</span>
                <span>
                  Page {plate.page} / 07 · {plate.label}
                </span>
              </div>
              <div className="archive-plate__frame">
                <Image
                  src={plate.file}
                  alt={`${plate.label} from the archive dossier`}
                  width={471}
                  height={353}
                  className="archive-plate__image"
                  priority={false}
                />
                {isFront ? (
                  <>
                    <span className="archive-callout archive-callout--hood">
                      <i>01</i>
                      Hood &amp; faceplate
                    </span>
                    <span className="archive-callout archive-callout--cape">
                      <i>02</i>
                      Clasped cape
                    </span>
                    <span className="archive-callout archive-callout--belt">
                      <i>03</i>
                      Belted tunic
                    </span>
                  </>
                ) : null}
                <span className="archive-plate__corner archive-plate__corner--tl" aria-hidden="true" />
                <span className="archive-plate__corner archive-plate__corner--tr" aria-hidden="true" />
                <span className="archive-plate__corner archive-plate__corner--bl" aria-hidden="true" />
                <span className="archive-plate__corner archive-plate__corner--br" aria-hidden="true" />
              </div>
              <figcaption>
                <span>{plate.note}</span>
                <button type="button" onClick={() => setGalleryOpen(true)}>
                  All 12 plates
                  <ArrowRight size={13} strokeWidth={1.6} />
                </button>
              </figcaption>
            </figure>

            <div className="archive-thumbs" aria-label="Archive views">
              {[0, 1, 2, 4].map((index) => {
                const item = ARCHIVE_PLATES[index];
                return (
                  <button
                    key={item.name}
                    type="button"
                    className={cn('archive-thumb', activePlate === index && 'is-active')}
                    onClick={() => {
                      setActivePlate(index);
                      sound.click();
                    }}
                    aria-pressed={activePlate === index}
                  >
                    <Image src={item.file} alt={item.label} width={471} height={353} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="archive-copy">
            <div className="archive-stats">
              <div>
                <strong>12</strong>
                <span>Extracted plates</span>
              </div>
              <div>
                <strong>06</strong>
                <span>Wearable studies</span>
              </div>
              <div>
                <strong>02</strong>
                <span>Source pages</span>
              </div>
              <div>
                <strong>01</strong>
                <span>Fictional nation</span>
              </div>
            </div>

            <p>
              We pulled the dossier apart: the hood’s silhouette, the cape’s weighted fall, the round
              clasps, the segmented gauntlet, the shin plate. Each component was redrawn as a
              contemporary piece, then assembled back into a full costume that behaves like clothing
              rather than cosplay.
            </p>

            <div className="archive-wearables" aria-label="Archive pieces">
              {ARCHIVE_WEARABLES.map((piece) => {
                const garment = GARMENT_BY_ID.get(piece.id);
                if (!garment) return null;
                const active = layers.some((layer) => layer.garmentId === piece.id);
                return (
                  <button
                    key={piece.id}
                    type="button"
                    className={cn('archive-wearable', active && 'is-active')}
                    onClick={() => wearArchivePiece(piece.id)}
                  >
                    <span className="archive-wearable__thumb">
                      <Image src={piece.plate} alt="" width={471} height={353} />
                    </span>
                    <span className="archive-wearable__copy">
                      <strong>{garment.name}</strong>
                      <small>
                        {piece.note} · {formatPrice(garment.price)}
                      </small>
                    </span>
                    <span className="archive-wearable__action" aria-hidden="true">
                      {active ? <Sparkles size={14} strokeWidth={1.6} /> : <Plus size={14} strokeWidth={1.8} />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="archive-actions">
              <button type="button" className="btn btn--gold" onClick={wearFullArchive}>
                <Sparkles size={15} strokeWidth={1.6} />
                Wear the full archive
              </button>
              <button type="button" className="btn btn--outline" onClick={() => setGalleryOpen(true)}>
                <ScanLine size={15} strokeWidth={1.6} />
                Open the dossier
              </button>
            </div>

            <div className="archive-note">
              <span>Provenance</span>
              <p>
                Source: <em>fdwjjfd.pdf</em>, a classic costume reference supplied as the catalogue.
                Reconstructed as an independent fashion study. Not affiliated with Marvel.
              </p>
              <a href="/catalog/source/fdwjjfd.pdf" target="_blank" rel="noreferrer">
                View source PDF
                <ExternalLink size={12} strokeWidth={1.6} />
              </a>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={galleryOpen}
        onClose={() => setGalleryOpen(false)}
        labelledBy="plate-gallery-title"
        className="plate-gallery"
      >
        <header className="plate-gallery__head">
          <p className="eyebrow">The dossier / 12 plates</p>
          <h2 id="plate-gallery-title">
            Every seam, <em>documented</em>.
          </h2>
          <p>
            Six elevations and six construction details, extracted from the source PDF and preserved
            as working references for the Archive Capsule.
          </p>
        </header>
        <div className="plate-gallery__grid">
          {ARCHIVE_PLATES.map((item, index) => (
            <a
              key={item.name}
              className="plate-tile"
              href={item.file}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${item.label} in a new tab`}
            >
              <div className="plate-tile__image">
                <Image src={item.file} alt={item.label} width={471} height={353} unoptimized />
              </div>
              <div className="plate-tile__meta">
                <span>{String(index + 1).padStart(2, '0')}</span>
                <div>
                  <strong>{item.label}</strong>
                  <small>{item.note}</small>
                </div>
                <ExternalLink size={13} strokeWidth={1.5} />
              </div>
            </a>
          ))}
        </div>
        <footer className="plate-gallery__foot">
          <p>Pages 6–7 · Classic costume reference · Supplied catalogue</p>
          <a className="btn btn--outline btn--sm" href="/catalog/source/fdwjjfd.pdf" download>
            <Download size={14} strokeWidth={1.6} />
            Download source PDF
          </a>
        </footer>
      </Modal>
    </section>
  );
}
