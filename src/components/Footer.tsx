'use client';

import { ArrowUp, Sparkles } from 'lucide-react';
import { useUIStore } from '@/store/useUIStore';

export function Footer() {
  const openHowItWorks = useUIStore((state) => state.openHowItWorks);
  const setSettingsOpen = useUIStore((state) => state.setSettingsOpen);

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div className="footer-brand">
            <span className="footer-brand__mark" aria-hidden="true">
              <span />
            </span>
            <p className="eyebrow eyebrow--gold">The virtual atelier</p>
            <h2>
              Style the muse.
              <br />
              <em>Become the look.</em>
            </h2>
            <p className="footer-brand__note">
              A private dressing room, a 32-piece archive and a storm that lasts exactly as long as
              the reveal deserves.
            </p>
            <a href="#studio" className="btn btn--gold btn--sm">
              <Sparkles size={14} strokeWidth={1.6} />
              Return to the studio
            </a>
          </div>

          <div className="footer-col">
            <span className="footer-col__title">The house</span>
            <a href="#top">Top</a>
            <a href="#studio">The Studio</a>
            <a href="#archive">The Archive</a>
            <a href="#looks">My Looks</a>
          </div>

          <div className="footer-col">
            <span className="footer-col__title">The details</span>
            <button type="button" onClick={openHowItWorks}>
              How it works
            </button>
            <button type="button" onClick={() => setSettingsOpen(true)}>
              Settings
            </button>
            <a href="/catalog/source/fdwjjfd.pdf" target="_blank" rel="noreferrer">
              Source dossier
            </a>
            <a href="#archive">Archive plates</a>
          </div>

          <div className="footer-col footer-col--note">
            <span className="footer-col__title">The fine print</span>
            <p>
              Portraits are processed locally and never uploaded. Try-on results are an editorial
              approximation, not a guarantee of fit. Saved looks live in your browser and can be
              exported as JSON.
            </p>
            <p>
              Archive capsule inspired by the supplied costume reference dossier. Independent design
              study, not affiliated with Marvel.
            </p>
          </div>
        </div>

        <div className="footer-wordmark" aria-hidden="true">
          <span>SNAPSTYLE</span>
        </div>

        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} SNAPSTYLE Atelier</span>
          <span className="footer-bottom__dot" aria-hidden="true" />
          <span>Designed for the mirror. Built for the browser.</span>
          <span className="footer-bottom__dot" aria-hidden="true" />
          <span>6.5s · Storm dressing</span>
          <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Back to top">
            Back to top
            <ArrowUp size={13} strokeWidth={1.6} />
          </button>
        </div>
      </div>
    </footer>
  );
}
