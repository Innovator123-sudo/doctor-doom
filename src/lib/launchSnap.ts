'use client';

import { sound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { useUIStore } from '@/store/useUIStore';
import { toast } from '@/store/useToastStore';

export function scrollToId(id: string, behavior: ScrollBehavior = 'smooth') {
  if (typeof document === 'undefined') return;
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ behavior, block: 'start' });
}

export function hasVisibleLook() {
  return useAppStore.getState().activeLayers.some((layer) => layer.visible);
}

export function requestMagicSnap() {
  if (typeof window === 'undefined') return;
  if (!hasVisibleLook()) {
    toast.action(
      'The muse needs a look first',
      'Add at least one piece from the wardrobe, then MAGIC SNAP will drape it onto your portrait.',
      'Open the wardrobe',
      () => scrollToId('studio'),
      'magic',
    );
    return;
  }
  const audio = sound.ensure();
  if (audio && useAppStore.getState().settings.sound) {
    sound.whoosh();
    sound.chime();
  }
  useUIStore.getState().openSnap();
}
