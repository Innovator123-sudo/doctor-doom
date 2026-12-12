'use client';

import { ArrowRight, Camera, CloudLightning, Heart, ShieldCheck, Sparkles, Wand2 } from 'lucide-react';
import { requestMagicSnap, scrollToId } from '@/lib/launchSnap';
import { useUIStore } from '@/store/useUIStore';
import { Modal } from './ui/Modal';

const STEPS = [
  {
    icon: Wand2,
    title: 'Style the muse',
    copy: 'Thirty-two pieces, six costumes and a layering engine that resolves collisions for you. Reorder, recolour, undo fifty times.',
  },
  {
    icon: Camera,
    title: 'Offer a portrait',
    copy: 'Use the camera or upload a JPG, PNG or WebP up to 15 MB. Face the light; leave a little room above your head.',
  },
  {
    icon: CloudLightning,
    title: 'Let the storm dress you',
    copy: 'Pose and silhouette are read on-device. The exact look is draped onto your photo, then revealed through a 6.5-second storm.',
  },
  {
    icon: Heart,
    title: 'Keep the moment',
    copy: 'Download the polaroid card, share it, save the look to this browser, or re-snap and adjust the fit until it sits right.',
  },
];

const SEQUENCE = ['Freeze', 'Dim', 'Black', 'Lightning ×3', 'Ember', 'Dress', 'Reveal'];

export function HowItWorks() {
  const open = useUIStore((state) => state.howItWorksOpen);
  const close = useUIStore((state) => state.closeHowItWorks);
  const setSettingsOpen = useUIStore((state) => state.setSettingsOpen);

  return (
    <Modal
      open={open}
      onClose={close}
      labelledBy="how-title"
      className="how-modal"
      initialFocusSelector=".how-modal__close-cta"
    >
      <div className="how-modal__hero">
        <p className="eyebrow eyebrow--gold">The method</p>
        <h2 id="how-title">
          Three acts. <em>One storm.</em>
        </h2>
        <p>
          SNAPSTYLE is a complete dressing room, not a filter. The muse is hand-drawn, the wardrobe is
          a real layering system, and the try-on runs entirely inside your browser.
        </p>
      </div>

      <div className="how-steps">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <article key={step.title} className="how-step">
              <span className="how-step__number">{String(index + 1).padStart(2, '0')}</span>
              <span className="how-step__icon">
                <Icon size={18} strokeWidth={1.5} />
              </span>
              <h3>{step.title}</h3>
              <p>{step.copy}</p>
            </article>
          );
        })}
      </div>

      <div className="how-sequence">
        <div className="how-sequence__head">
          <span className="panel-kicker">The signature reveal</span>
          <span>6.5 seconds / adaptive score</span>
        </div>
        <ol>
          {SEQUENCE.map((item, index) => (
            <li key={item}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              {item}
            </li>
          ))}
        </ol>
      </div>

      <div className="how-notes">
        <article>
          <ShieldCheck size={18} strokeWidth={1.5} />
          <div>
            <h3>Private by default</h3>
            <p>
              Your portrait is decoded, read and composited in this tab. Nothing is uploaded. The
              only network requests are the local model and font files that ship with the site.
            </p>
          </div>
        </article>
        <article>
          <Sparkles size={18} strokeWidth={1.5} />
          <div>
            <h3>A graceful ladder</h3>
            <p>
              Photoreal drape when the pose is clear. A stylized adjustable overlay when it isn’t.
              A silhouette study when no person is found. No dead ends, no broken magic.
            </p>
          </div>
        </article>
        <article>
          <CloudLightning size={18} strokeWidth={1.5} />
          <div>
            <h3>Kinder to the eyes</h3>
            <p>
              The storm includes lightning flashes. Flash-safe mode is on automatically when your
              system asks for reduced motion — and can be switched on at any time.
            </p>
          </div>
        </article>
      </div>

      <div className="how-modal__actions">
        <button
          type="button"
          className="btn btn--primary how-modal__close-cta"
          onClick={() => {
            close();
            window.setTimeout(() => scrollToId('studio'), 120);
          }}
        >
          Enter the studio
          <ArrowRight size={15} strokeWidth={1.7} />
        </button>
        <button
          type="button"
          className="btn btn--outline-dark"
          onClick={() => {
            close();
            scrollToId('studio');
            requestMagicSnap();
          }}
        >
          <Sparkles size={15} strokeWidth={1.6} />
          Go straight to Magic Snap
        </button>
        <button
          type="button"
          className="text-link text-link--ink"
          onClick={() => {
            close();
            setSettingsOpen(true);
          }}
        >
          Flash-safe settings
        </button>
      </div>
    </Modal>
  );
}
