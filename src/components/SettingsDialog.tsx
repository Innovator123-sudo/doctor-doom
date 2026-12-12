'use client';

import {
  Camera,
  CloudLightning,
  Database,
  ShieldCheck,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { sound } from '@/lib/sound';
import { useAppStore } from '@/store/useAppStore';
import { useUIStore } from '@/store/useUIStore';
import { toast } from '@/store/useToastStore';
import { Modal } from './ui/Modal';

function SettingToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="setting-row">
      <div>
        <strong>{label}</strong>
        <p>{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch__thumb" />
        <span className="sr-only">{label}</span>
      </button>
    </div>
  );
}

export function SettingsDialog() {
  const open = useUIStore((state) => state.settingsOpen);
  const setOpen = useUIStore((state) => state.setSettingsOpen);
  const openHowItWorks = useUIStore((state) => state.openHowItWorks);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const savedLooks = useAppStore((state) => state.savedLooks);
  const reducedMotion = usePrefersReducedMotion();
  const flashSafe = settings.reduceFlashes || reducedMotion;
  const close = () => setOpen(false);

  return (
    <Modal open={open} onClose={close} labelledBy="settings-title" className="settings-modal">
      <header className="settings-head">
        <p className="eyebrow eyebrow--gold">The console</p>
        <h2 id="settings-title">
          Set the <em>atmosphere</em>.
        </h2>
        <p>Small controls for sound, light and the keepsake.</p>
      </header>

      <div className="settings-group">
        <div className="settings-group__title">
          <Volume2 size={15} strokeWidth={1.6} />
          <span>Sound &amp; vision</span>
        </div>
        <SettingToggle
          label="Procedural sound"
          description="A synthesised score for the storm — drone, thunder, heartbeat and a final chord. No audio files."
          checked={settings.sound}
          onChange={(next) => {
            updateSettings({ sound: next });
            if (next) {
              sound.ensure();
              sound.chime();
            }
          }}
        />
        <SettingToggle
          label="Flash-safe reveal"
          description={`Soften the lightning and remove hard cuts from the cinematic. ${
            reducedMotion ? 'Your system asks for reduced motion, so this is on automatically.' : 'Recommended for photosensitivity.'
          }`}
          checked={flashSafe}
          onChange={(next) => {
            updateSettings({ reduceFlashes: next });
            toast.show(next ? 'Flash-safe reveal on' : 'Full storm restored', {
              description: next
                ? 'Lightning is softened and rapid cuts are removed.'
                : 'The lightning strikes and blackout are back in full.',
            });
          }}
        />
        <SettingToggle
          label="Watermark the card"
          description="Adds a quiet “Styled on SNAPSTYLE” line to downloaded and shared polaroid cards."
          checked={settings.watermark}
          onChange={(next) => updateSettings({ watermark: next })}
        />
      </div>

      <div className="settings-group">
        <div className="settings-group__title">
          <ShieldCheck size={15} strokeWidth={1.6} />
          <span>Privacy &amp; processing</span>
        </div>
        <div className="settings-fact">
          <Camera size={17} strokeWidth={1.5} />
          <div>
            <strong>On-device try-on</strong>
            <p>
              MediaPipe pose and selfie segmentation run from local files. Compositing happens in a
              Web Worker. Portraits are never transmitted.
            </p>
          </div>
          <span className="settings-fact__tag">Local</span>
        </div>
        <div className="settings-fact">
          <Database size={17} strokeWidth={1.5} />
          <div>
            <strong>This browser holds the archive</strong>
            <p>
              {savedLooks.length} of 12 look slots used. Saved looks, the current outfit and settings
              live in localStorage. Export before clearing site data.
            </p>
          </div>
          <span className="settings-fact__tag">localStorage</span>
        </div>
        <div className="settings-fact">
          <CloudLightning size={17} strokeWidth={1.5} />
          <div>
            <strong>Graceful fallback ladder</strong>
            <p>
              If vision models are unavailable, the silhouette compositor takes over. If no person is
              found, the look becomes a tinted couture study instead of failing.
            </p>
          </div>
          <Sparkles size={15} strokeWidth={1.5} />
        </div>
      </div>

      <div className="settings-foot">
        <button type="button" className="text-link text-link--ink" onClick={() => {
          close();
          openHowItWorks();
        }}>
          How the try-on works
        </button>
        <span>SNAPSTYLE v1.0 · Local atelier</span>
      </div>
    </Modal>
  );
}
