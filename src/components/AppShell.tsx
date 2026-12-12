'use client';

import { useEffect, useState } from 'react';
import { ArchiveFeature } from '@/components/ArchiveFeature';
import { Footer } from '@/components/Footer';
import { Hero } from '@/components/Hero';
import { HowItWorks } from '@/components/HowItWorks';
import { MyLooks } from '@/components/MyLooks';
import { Nav } from '@/components/Nav';
import { SettingsDialog } from '@/components/SettingsDialog';
import { SnapExperience } from '@/components/SnapExperience';
import { Studio } from '@/components/Studio';
import { ToastViewport } from '@/components/ui/ToastViewport';
import { sound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { useUIStore } from '@/store/useUIStore';

function ScrollProgress() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0);
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="scroll-progress" aria-hidden="true">
      <span style={{ transform: `scaleX(${progress})` }} />
    </div>
  );
}

export function AppShell() {
  const soundOn = useAppStore((state) => state.settings.sound);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    void useAppStore.persist.rehydrate();
  }, []);

  useEffect(() => {
    sound.setMuted(!soundOn);
  }, [soundOn]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (useUIStore.getState().snapOpen) return;
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) useAppStore.getState().redo();
        else useAppStore.getState().undo();
      } else if (key === 'y') {
        event.preventDefault();
        useAppStore.getState().redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to the atelier
      </a>
      <ScrollProgress />
      <Nav />
      <main id="main">
        <Hero />
        <Studio />
        <ArchiveFeature />
        <MyLooks />
      </main>
      <Footer />
      <HowItWorks />
      <SettingsDialog />
      <SnapExperience />
      <ToastViewport />
    </>
  );
}
