'use client';

import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Menu,
  Settings2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { requestMagicSnap } from '@/lib/launchSnap';
import { sound } from '@/lib/sound';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useUIStore } from '@/store/useUIStore';
import { toast } from '@/store/useToastStore';

const LINKS = [
  { href: '#studio', label: 'The Studio' },
  { href: '#archive', label: 'The Archive' },
  { href: '#looks', label: 'My Looks' },
];

export function Nav() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const openHowItWorks = useUIStore((state) => state.openHowItWorks);
  const setSettingsOpen = useUIStore((state) => state.setSettingsOpen);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 18);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const toggleSound = () => {
    if (settings.sound) {
      updateSettings({ sound: false });
      toast.show('Sound off', { description: 'The storm will run silently.' });
      return;
    }
    updateSettings({ sound: true });
    sound.ensure();
    sound.chime();
    toast.show('Sound on', { description: 'The reveal has a score now.' });
  };

  return (
    <header className={cn('site-nav', scrolled && 'is-scrolled', menuOpen && 'is-open')}>
      <div className="nav-ribbon">
        <div className="container nav-ribbon__inner">
          <span>
            <span className="nav-ribbon__dot" aria-hidden="true" />
            The Archive Capsule — 32 pieces, one dossier, zero uploads
          </span>
          <a href="#archive">
            Discover the plates
            <ArrowUpRight size={12} strokeWidth={1.6} />
          </a>
        </div>
      </div>

      <div className="container nav-main">
        <a className="brand" href="#top" aria-label="SNAPSTYLE — back to top" onClick={() => setMenuOpen(false)}>
          <span className="brand__mark" aria-hidden="true">
            <span />
          </span>
          <span className="brand__type">
            <span className="brand__word">SNAPSTYLE</span>
            <span className="brand__sub">Virtual atelier · Est. 2026</span>
          </span>
        </a>

        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href} className="nav-link">
              {link.label}
            </a>
          ))}
          <button type="button" className="nav-link" onClick={openHowItWorks}>
            How it works
          </button>
        </nav>

        <div className="nav-actions">
          <button
            type="button"
            className="icon-button icon-button--quiet"
            onClick={toggleSound}
            aria-label={settings.sound ? 'Turn sound off' : 'Turn sound on'}
            aria-pressed={settings.sound}
            title={settings.sound ? 'Sound on' : 'Sound off'}
          >
            {settings.sound ? <Volume2 size={17} strokeWidth={1.6} /> : <VolumeX size={17} strokeWidth={1.6} />}
          </button>
          <button
            type="button"
            className="icon-button icon-button--quiet"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            title="Settings"
          >
            <Settings2 size={17} strokeWidth={1.6} />
          </button>
          <button type="button" className="btn btn--primary btn--sm nav-snap" onClick={requestMagicSnap}>
            <Sparkles size={14} strokeWidth={1.7} />
            Magic Snap
          </button>
          <button
            type="button"
            className="icon-button nav-burger"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={19} strokeWidth={1.6} /> : <Menu size={19} strokeWidth={1.6} />}
          </button>
        </div>
      </div>

      <div className={cn('nav-sheet', menuOpen && 'is-open')}>
        <div className="container nav-sheet__inner">
          <nav aria-label="Mobile primary">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>
                {link.label}
                <ArrowUpRight size={15} strokeWidth={1.5} />
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                openHowItWorks();
              }}
            >
              How it works
              <ArrowUpRight size={15} strokeWidth={1.5} />
            </button>
          </nav>
          <div className="nav-sheet__foot">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                setMenuOpen(false);
                setSettingsOpen(true);
              }}
            >
              <Settings2 size={14} strokeWidth={1.6} />
              Settings
            </button>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                setMenuOpen(false);
                requestMagicSnap();
              }}
            >
              <Sparkles size={14} strokeWidth={1.7} />
              Magic Snap
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
