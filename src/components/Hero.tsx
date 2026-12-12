'use client';

import {
  ArrowDown,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { FabricParticles } from '@/components/ui/FabricParticles';
import { MatchRing } from '@/components/ui/MatchRing';
import { HERO_LOOK } from '@/lib/catalog';
import { requestMagicSnap, scrollToId } from '@/lib/launchSnap';
import type { ActiveLayer } from '@/types';
import { LookFigure } from './LookFigure';

const heroLayers: ActiveLayer[] = HERO_LOOK.ids.map((garmentId, index) => ({
  uid: `hero_${index}_${garmentId}`,
  garmentId,
  color: HERO_LOOK.colors[index] ?? '#244834',
  visible: true,
}));

const TICKER_ITEMS = [
  'The Archive Capsule',
  '32 pieces',
  'Local try-on',
  'Zero uploads',
  'Storm dressing',
  'Six costumes',
  'Undo the whole night',
  'Made for your mirror',
];

export function Hero() {
  return (
    <>
      <section id="top" className="hero">
        <div className="hero__grain" aria-hidden="true" />
        <div className="hero__halo hero__halo--coral" aria-hidden="true" />
        <div className="hero__halo hero__halo--magenta" aria-hidden="true" />
        <div className="hero__rule" aria-hidden="true" />

        <div className="container hero__grid">
          <div className="hero__copy">
            <p className="eyebrow hero__eyebrow">
              <span className="eyebrow__line" aria-hidden="true" />
              The virtual atelier · Issue 01
            </p>
            <h1 className="hero__title">
              <span>
                Style the <em>muse</em>.
              </span>
              <span>
                Then <span className="text-gradient">become</span> the look.
              </span>
            </h1>
            <p className="hero__lead">
              Thirty-two editorial pieces. A living layering engine. And MAGIC SNAP — a private,
              on-device try-on that drapes the exact look onto your own portrait, then reveals it in
              a six-second storm.
            </p>

            <div className="hero__actions">
              <button type="button" className="btn btn--primary" onClick={() => scrollToId('studio')}>
                Enter the studio
                <ArrowRight size={15} strokeWidth={1.7} />
              </button>
              <button type="button" className="btn btn--outline" onClick={requestMagicSnap}>
                <Wand2 size={15} strokeWidth={1.6} />
                Try the magic
              </button>
            </div>

            <dl className="hero__stats">
              <div>
                <dt>Pieces in the wardrobe</dt>
                <dd>32</dd>
              </div>
              <div>
                <dt>Archive costumes</dt>
                <dd>06</dd>
              </div>
              <div>
                <dt>Storm reveal</dt>
                <dd>
                  6.5<small>s</small>
                </dd>
              </div>
              <div>
                <dt>Portrait privacy</dt>
                <dd className="hero__stats-word">Local</dd>
              </div>
            </dl>

            <p className="hero__note">
              <ShieldCheck size={14} strokeWidth={1.6} />
              Your portrait never leaves this browser. No account, no API key, no upload.
            </p>
          </div>

          <div className="hero__visual">
            <div className="hero-card">
              <div className="hero-card__rail">
                <span>Archive capsule / 01</span>
                <span>Latveria — 2026</span>
              </div>
              <div className="hero-stage">
                <div className="hero-stage__ring" aria-hidden="true" />
                <div className="hero-stage__spot" aria-hidden="true" />
                <FabricParticles count={20} />
                <LookFigure
                  layers={heroLayers}
                  pose="front"
                  stageLabel={false}
                  animate
                  className="hero-look"
                />
                <div className="hero-stage__plate">
                  <span>Plate 01</span>
                  <strong>The Doom Sovereign</strong>
                </div>
              </div>
              <div className="hero-card__foot">
                <div className="hero-card__look">
                  <span>Look 01 / The archive</span>
                  <strong>Wool, steel &amp; a little thunder.</strong>
                </div>
                <div className="hero-card__score">
                  <MatchRing score={96} size={46} />
                  <span>Editorial match</span>
                </div>
              </div>
            </div>

            <div className="hero-float hero-float--snap">
              <span className="hero-float__icon" aria-hidden="true">
                <Sparkles size={16} strokeWidth={1.7} />
              </span>
              <div>
                <strong>Magic Snap</strong>
                <span>Six seconds of storm</span>
              </div>
            </div>

            <div className="hero-float hero-float--local">
              <ShieldCheck size={16} strokeWidth={1.6} aria-hidden="true" />
              <div>
                <strong>100% local</strong>
                <span>Your portrait stays yours</span>
              </div>
            </div>

            <div className="hero-seal" aria-hidden="true">
              <span>6.5</span>
              <small>Seconds / storm dressing</small>
            </div>
          </div>
        </div>

        <a className="hero__scroll" href="#studio">
          <span className="hero__scroll-track" aria-hidden="true">
            <span />
          </span>
          Scroll to dress
          <ArrowDown size={13} strokeWidth={1.6} />
        </a>
      </section>

      <div className="ticker" aria-hidden="true">
        <div className="ticker__track">
          {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, index) => (
            <span key={`${item}_${index}`} className="ticker__item">
              {item}
              <span className="ticker__diamond" />
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
