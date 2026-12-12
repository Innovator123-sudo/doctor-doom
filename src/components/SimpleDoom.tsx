'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, ImagePlus } from 'lucide-react';
import { DoomParticles } from '@/components/DoomParticles';
import { createDemoPortrait } from '@/lib/demoPortrait';
import { prepareImage, validateImageFile } from '@/lib/media';
import { sound } from '@/lib/sound';
import { localTryOnProvider } from '@/lib/tryon/localProvider';
import type { ActiveLayer } from '@/types';

const DOOM_LAYER: ActiveLayer = {
  uid: 'doom-transform',
  garmentId: 'doom-sovereign',
  color: '#244834',
  visible: true,
};

type Phase = 'idle' | 'working' | 'done';

export function SimpleDoom() {
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const demoStarted = useRef(false);

  const [source, setSource] = useState('');
  const [result, setResult] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [usingDemo, setUsingDemo] = useState(true);

  useEffect(() => {
    if (demoStarted.current) return;
    demoStarted.current = true;
    try {
      setSource(createDemoPortrait());
    } catch {
      setError('Add your own portrait to continue.');
    }
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const onFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) {
      setError(problem);
      return;
    }
    abortRef.current?.abort();
    setError('');
    setPhase('idle');
    setResult('');
    setProgress(0);
    try {
      const prepared = await prepareImage(file, 1500);
      setSource(prepared.dataUrl);
      setUsingDemo(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That portrait could not be read.');
    }
    if (fileRef.current) fileRef.current.value = '';
  }, []);

  const transform = useCallback(async () => {
    if (!source || phase === 'working') return;
    sound.pop();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('working');
    setResult('');
    setError('');
    setProgress(4);
    try {
      const outcome = await localTryOnProvider.process(
        { image: source, layers: [DOOM_LAYER], signal: controller.signal },
        (update) => {
          if (controller.signal.aborted) return;
          setProgress(update.progress);
        },
      );
      if (controller.signal.aborted) return;
      setResult(outcome.image);
      setPhase('done');
      setProgress(100);
      sound.reveal();
    } catch (caught) {
      if (controller.signal.aborted) return;
      setPhase('idle');
      setError(
        caught instanceof Error
          ? caught.message
          : 'The transformation could not finish. Try another portrait.',
      );
    }
  }, [phase, source]);

  const shown = result || source || null;
  const working = phase === 'working';
  const isDoom = phase === 'done' && Boolean(result);
  const particleMode = working ? 'working' : isDoom ? 'doom' : 'idle';

  return (
    <main
      className={`doom${working ? ' is-working' : ''}${isDoom ? ' is-doom' : ''}`}
    >
      <div className="doom__aura" aria-hidden="true" />
      <DoomParticles mode={particleMode} />
      <div className="doom__grain" aria-hidden="true" />

      <section className="doom__panel" aria-labelledby="doom-title">
        <h1 id="doom-title" className="doom__title">
          <em>Doctor Doom</em>
        </h1>

        <div className={`doom__frame${working ? ' is-working' : ''}${isDoom ? ' is-doom' : ''}`}>
          <input
            ref={fileRef}
            id="doom-photo"
            className="doom__file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => void onFile(event.target.files?.[0])}
            disabled={working}
          />
          <label className="doom__portrait" htmlFor="doom-photo" aria-label="Choose your portrait">
            {shown ? (
              <Image
                src={shown}
                alt={result ? 'Doctor Doom portrait' : usingDemo ? 'Demo portrait' : 'Your portrait'}
                fill
                unoptimized
                sizes="(max-width: 720px) 86vw, 380px"
                className="doom__image"
                priority
              />
            ) : (
              <span className="doom__placeholder">{error ? 'Tap to add photo' : 'Preparing…'}</span>
            )}
            {working ? (
              <span className="doom__scan" aria-hidden="true">
                <span style={{ width: `${Math.max(6, progress)}%` }} />
              </span>
            ) : null}
            <span className="doom__photo-pill">
              <ImagePlus size={13} strokeWidth={1.8} />
              <span>{usingDemo ? 'Your Photo' : 'Change'}</span>
            </span>
          </label>
          {isDoom ? (
            <a
              className="doom__save"
              href={result}
              download="doctor-doom.jpg"
              aria-label="Download Doctor Doom portrait"
              title="Save photo"
            >
              <Download size={14} strokeWidth={1.9} />
            </a>
          ) : null}
        </div>

        <button
          type="button"
          className="doom__button"
          onClick={() => void transform()}
          disabled={!source || working}
          aria-busy={working}
        >
          <span
            className="doom__button-fill"
            style={working ? { transform: `scaleX(${Math.max(0.06, progress / 100)})` } : undefined}
            aria-hidden="true"
          />
          <span className="doom__button-label">
            {working ? `Turn into Doctor Doom · ${progress}%` : 'Turn into Doctor Doom'}
          </span>
        </button>

        {error ? (
          <p className="doom__hint" aria-live="polite">
            <span className="doom__error">{error}</span>
          </p>
        ) : null}
      </section>
    </main>
  );
}
