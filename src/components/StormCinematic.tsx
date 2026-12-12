'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { FastForward, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { GARMENT_BY_ID } from '@/lib/catalog';
import { sound } from '@/lib/sound';
import { cn } from '@/lib/utils';
import type { ActiveLayer, Zone } from '@/types';

type Timings = {
  freezeEnd: number;
  dimEnd: number;
  blackEnd: number;
  strikes: number[];
  emberStart: number;
  buildStart: number;
  buildEnd: number;
  revealStart: number;
  total: number;
};

const NORMAL: Timings = {
  freezeEnd: 600,
  dimEnd: 1100,
  blackEnd: 1450,
  strikes: [1550, 2100, 2650],
  emberStart: 3050,
  buildStart: 3650,
  buildEnd: 5700,
  revealStart: 5700,
  total: 6500,
};

const SAFE: Timings = {
  freezeEnd: 500,
  dimEnd: 1000,
  blackEnd: 1300,
  strikes: [1450, 1900, 2350],
  emberStart: 2600,
  buildStart: 3100,
  buildEnd: 4600,
  revealStart: 4600,
  total: 5200,
};

const SEQUENCE = ['Freeze', 'Dim', 'Black', 'Lightning', 'Ember', 'Dress', 'Reveal'];

const PHASE_COPY = [
  'Hold the frame. Let the room fall quiet.',
  'The lights lower on their own.',
  'A held breath in the dark.',
  'Three strikes. The silhouette answers.',
  'Ash lifts. Fabric begins to remember.',
  'The look is being draped to the light.',
  'The look, worn.',
];

const ZONE_ORDER: { zone: Zone; label: string; fallbackTop: number }[] = [
  { zone: 'feet', label: 'Footwear', fallbackTop: 82 },
  { zone: 'legs', label: 'Tailoring', fallbackTop: 56 },
  { zone: 'waist', label: 'The waist', fallbackTop: 43 },
  { zone: 'torso', label: 'The bodice', fallbackTop: 27 },
  { zone: 'arms', label: 'The sleeves', fallbackTop: 22 },
  { zone: 'neck', label: 'The neckline', fallbackTop: 15 },
  { zone: 'face', label: 'The face', fallbackTop: 9 },
  { zone: 'head', label: 'The finishing touch', fallbackTop: 3 },
];

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value));
}

function smoother(value: number) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

export function StormCinematic({
  sourceImage,
  resultImage,
  zones,
  layers,
  flashSafe,
  muted,
  onToggleMute,
  onSkip,
  onComplete,
}: {
  sourceImage: string;
  resultImage: string;
  zones?: Partial<Record<Zone, [number, number, number, number]>>;
  layers: ActiveLayer[];
  flashSafe: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onSkip: () => void;
  onComplete: () => void;
}) {
  const timings = flashSafe ? SAFE : NORMAL;
  const [elapsed, setElapsed] = useState(0);
  const fired = useRef(new Set<string>());
  const completeRef = useRef(false);

  const steps = useMemo(() => {
    const hasZones = zones && Object.keys(zones).length > 0;
    const base = ZONE_ORDER.filter((entry) => (hasZones ? Boolean(zones?.[entry.zone]) : entry.fallbackTop < 90));
    const list = base.length > 0 ? base : ZONE_ORDER.slice(0, 6);
    let previousTop = 100;
    return list.map((entry) => {
      const raw = zones?.[entry.zone] ? zones[entry.zone]![1] * 100 : entry.fallbackTop;
      const top = Math.min(previousTop, Math.max(1, raw));
      previousTop = top;
      return { ...entry, top, box: zones?.[entry.zone] };
    });
  }, [zones]);

  const stepDuration = (timings.buildEnd - timings.buildStart) / Math.max(1, steps.length);

  useEffect(() => {
    sound.startStorm();
    let frame = 0;
    let last = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(timings.total, now - started);
      if (now - last > 28) {
        setElapsed(t);
        last = now;
      }

      const cue = (key: string, at: number) => {
        if (t >= at && !fired.current.has(key)) {
          fired.current.add(key);
          return true;
        }
        return false;
      };

      if (cue('heart-1', timings.freezeEnd + 120)) sound.heartbeat();
      if (cue('heart-2', timings.dimEnd + 150)) sound.heartbeat();
      timings.strikes.forEach((strike, index) => {
        if (cue(`thunder-${index}`, strike)) {
          sound.thunder(index === 2 ? 1.12 : 0.68 + index * 0.18, index === 1 ? 0.3 : -0.25, 0);
        }
      });
      if (cue('ember', timings.emberStart)) sound.emberSparkle();
      if (cue('riser', timings.buildStart - 120)) {
        sound.riser((timings.buildEnd - timings.buildStart) / 1000 + 0.2);
      }
      steps.forEach((step, index) => {
        if (cue(`zone-${index}`, timings.buildStart + index * stepDuration)) {
          sound.zoneIgnite(index);
        }
      });
      if (cue('reveal', timings.revealStart)) sound.reveal();

      if (t >= timings.total) {
        if (!completeRef.current) {
          completeRef.current = true;
          sound.stopAmbient(0.5);
          onComplete();
        }
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      sound.stopAmbient(0.45);
    };
  }, [onComplete, stepDuration, steps, timings]);

  const buildProgress = clamp01(
    (elapsed - timings.buildStart) / (timings.buildEnd - timings.buildStart),
  );
  const activeStepIndex = Math.min(
    steps.length - 1,
    Math.floor(buildProgress * steps.length),
  );
  const activeStep = steps[Math.max(0, activeStepIndex)];

  let revealTop = 100;
  if (elapsed >= timings.buildStart && elapsed < timings.buildEnd) {
    const local = clamp01(buildProgress * steps.length - activeStepIndex);
    const previousTop = activeStepIndex === 0 ? 100 : steps[activeStepIndex - 1].top;
    revealTop = previousTop + (activeStep.top - previousTop) * smoother(Math.min(1, local * 1.85));
  } else if (elapsed >= timings.buildEnd) {
    const lastTop = steps[steps.length - 1]?.top ?? 0;
    const revealProgress = smoother((elapsed - timings.revealStart) / 620);
    revealTop = lastTop * (1 - revealProgress);
  }

  let black = 0;
  if (elapsed > timings.freezeEnd) {
    black = 0.26 * smoother((elapsed - timings.freezeEnd) / (timings.dimEnd - timings.freezeEnd));
  }
  if (elapsed > timings.dimEnd) {
    black = 0.26 + 0.62 * smoother((elapsed - timings.dimEnd) / (timings.blackEnd - timings.dimEnd));
  }
  if (elapsed > timings.blackEnd) {
    black = 0.88;
    if (elapsed > timings.emberStart) {
      black = 0.88 - 0.48 * smoother((elapsed - timings.emberStart) / 600);
    }
    if (elapsed > timings.buildStart) {
      black = 0.4 - 0.22 * smoother((elapsed - timings.buildStart) / 700);
    }
    if (elapsed >= timings.revealStart) {
      black = 0.18 * (1 - smoother((elapsed - timings.revealStart) / 420));
    }
  }

  let strikePulse = 0;
  for (const strike of timings.strikes) {
    const delta = elapsed - strike;
    if (delta >= 0 && delta < 520) {
      strikePulse = Math.max(strikePulse, 1 - delta / 520);
    }
  }
  let flashOpacity = 0;
  if (!flashSafe) {
    for (const strike of timings.strikes) {
      const delta = elapsed - strike;
      if (delta >= 0 && delta < 110) flashOpacity = Math.max(flashOpacity, 0.9 * (1 - delta / 110));
      else if (delta >= 110 && delta < 190) flashOpacity = Math.max(flashOpacity, 0.16);
    }
  }
  const safePulse = flashSafe ? strikePulse * 0.2 : 0;
  const shaking = !flashSafe && flashOpacity > 0.15;
  const phase =
    elapsed < timings.freezeEnd
      ? 0
      : elapsed < timings.dimEnd
        ? 1
        : elapsed < timings.blackEnd
          ? 2
          : elapsed < timings.emberStart
            ? 3
            : elapsed < timings.buildStart
              ? 4
              : elapsed < timings.revealStart
                ? 5
                : 6;

  const zoneBox = activeStep?.box;
  const showEmbers = elapsed >= timings.emberStart && elapsed < timings.buildEnd + 500;
  const showBolts = strikePulse > 0.02;
  const revealText = phase === 6 ? smoother((elapsed - timings.revealStart) / 500) : 0;
  const buildLabel = activeStep?.label ?? 'The finishing touches';
  const visibleLayers = layers.filter((layer) => layer.visible);
  const heroPiece =
    visibleLayers
      .map((layer) => GARMENT_BY_ID.get(layer.garmentId)?.name)
      .filter(Boolean)
      .slice(0, 2)
      .join(' · ') || 'The look';

  return (
    <div className={cn('storm-cinematic', flashSafe && 'is-safe')} data-phase={phase}>
      <div className="storm-top">
        <div className="storm-brand">
          <span className="storm-brand__mark" aria-hidden="true">
            <span />
          </span>
          <div>
            <strong>SNAPSTYLE</strong>
            <span>Storm dressing / 01</span>
          </div>
        </div>
        <div className="storm-phase" aria-live="polite">
          <span>Phase {phase + 1} / 7</span>
          <strong>{SEQUENCE[phase]}</strong>
        </div>
        <div className="storm-controls">
          <span className={cn('storm-safe-badge', flashSafe && 'is-on')}>
            {flashSafe ? 'Flash-safe' : 'Full storm'}
          </span>
          <button
            type="button"
            className="icon-button icon-button--glass"
            onClick={onToggleMute}
            aria-label={muted ? 'Turn storm sound on' : 'Turn storm sound off'}
            aria-pressed={!muted}
          >
            {muted ? <VolumeX size={16} strokeWidth={1.6} /> : <Volume2 size={16} strokeWidth={1.6} />}
          </button>
          <button
            type="button"
            className="btn btn--glass btn--sm"
            onClick={() => {
              sound.stopAmbient(0.2);
              onSkip();
            }}
          >
            Skip
            <FastForward size={14} strokeWidth={1.7} />
          </button>
        </div>
      </div>

      <div className="storm-center">
        <div className={cn('cinema-photo', shaking && 'is-striking')}>
          <Image
            src={sourceImage}
            alt=""
            fill
            unoptimized
            sizes="(max-width: 800px) 86vw, 540px"
            className="cinema-photo__base"
          />
          <div className="cinema-photo__result" style={{ clipPath: `inset(${revealTop}% 0 0 0)` }}>
            <Image
              src={resultImage}
              alt="The look being draped onto your portrait"
              fill
              unoptimized
              sizes="(max-width: 800px) 86vw, 540px"
              className="cinema-photo__result-image"
            />
          </div>
          <div className="cinema-photo__grade" aria-hidden="true" />
          <div className="cinema-photo__grain" aria-hidden="true" />

          {showBolts ? (
            <svg
              className="cinema-bolts"
              viewBox="0 0 400 600"
              preserveAspectRatio="none"
              aria-hidden="true"
              style={{ opacity: flashSafe ? 0.38 * strikePulse : 0.9 * strikePulse }}
            >
              <path d="M116 0 L86 214 L126 202 L82 410 L112 242 L78 254 Z" />
              <path d="M298 12 L270 188 L302 180 L266 354 L290 208 L264 218 Z" />
              <path d="M196 60 L180 164 L200 160 L178 268 L196 180 L180 188 Z" />
            </svg>
          ) : null}

          <div className="cinema-black" style={{ opacity: black }} aria-hidden="true" />
          <div className="cinema-flash" style={{ opacity: flashOpacity }} aria-hidden="true" />
          <div className="cinema-safe-pulse" style={{ opacity: safePulse }} aria-hidden="true" />

          {showEmbers ? (
            <div className="cinema-embers" aria-hidden="true">
              {Array.from({ length: 22 }).map((_, index) => (
                <span
                  key={index}
                  style={{
                    left: `${8 + ((index * 41) % 84)}%`,
                    animationDelay: `${(index % 8) * 0.09}s`,
                    animationDuration: `${0.8 + (index % 5) * 0.14}s`,
                    width: `${1.5 + (index % 3)}px`,
                    height: `${1.5 + (index % 3)}px`,
                    opacity: 0.35 + (index % 4) * 0.12,
                  }}
                />
              ))}
            </div>
          ) : null}

          {phase === 5 && elapsed < timings.buildEnd ? (
            <>
              <div className="cinema-scan" style={{ top: `${revealTop}%` }} aria-hidden="true" />
              <div className="cinema-build-label" style={{ top: `${Math.min(82, revealTop + 2)}%` }}>
                <span>{String(activeStepIndex + 1).padStart(2, '0')}</span>
                <strong>{buildLabel}</strong>
                <i>{heroPiece}</i>
              </div>
              {zoneBox ? (
                <span
                  className="cinema-zone-box"
                  aria-hidden="true"
                  style={{
                    left: `${zoneBox[0] * 100}%`,
                    top: `${zoneBox[1] * 100}%`,
                    width: `${zoneBox[2] * 100}%`,
                    height: `${zoneBox[3] * 100}%`,
                  }}
                />
              ) : null}
            </>
          ) : null}

          {phase === 6 ? (
            <div className="cinema-reveal" style={{ opacity: revealText }} aria-hidden="true">
              <span className="cinema-reveal__eyebrow">
                <Sparkles size={13} strokeWidth={1.6} />
                The reveal
              </span>
              <strong>
                The look,
                <br />
                <em>worn.</em>
              </strong>
              <span className="cinema-reveal__brand">SNAPSTYLE</span>
            </div>
          ) : null}
        </div>

        <div className="storm-caption">
          <span>
            {SEQUENCE[phase]} · {String(Math.round(elapsed)).padStart(4, '0')} ms
          </span>
          <p>{phase === 5 ? `Draping ${buildLabel.toLowerCase()} — the fabric takes the light.` : PHASE_COPY[phase]}</p>
        </div>
      </div>

      <div className="storm-bottom">
        <div className="storm-progress" aria-hidden="true">
          <span style={{ transform: `scaleX(${clamp01(elapsed / timings.total)})` }} />
        </div>
        <ol className="storm-beats">
          {SEQUENCE.map((item, index) => (
            <li
              key={item}
              className={cn(index < phase && 'is-done', index === phase && 'is-active')}
            >
              <span />
              {item}
            </li>
          ))}
        </ol>
        <p>
          {flashSafe ? 'Flash-safe reveal' : 'Storm dressing · 6.5 seconds'} · adaptive procedural score ·{' '}
          {Math.max(40, Math.round(elapsed / 65))}% of the storm
        </p>
      </div>
    </div>
  );
}
