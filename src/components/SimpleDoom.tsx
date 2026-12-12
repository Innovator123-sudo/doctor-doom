'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { DoomParticles } from '@/components/DoomParticles';
import { DoomBodyTracker, type BodyScanFrame } from '@/lib/doom/bodyTracker';
import {
  forgeDoctorDoomCostume,
  getLoadedRealCosplayAssets,
  loadRealCosplayAssets,
  type ForgedDoomCostume,
  type RealCosplayAssets,
} from '@/lib/doom/costumeForger';
import { DoomOverlayRenderer } from '@/lib/doom/overlayRenderer';
import { sound } from '@/lib/sound';
import { clamp } from '@/lib/utils';

type Stage =
  | 'landing'
  | 'requesting'
  | 'scanning'
  | 'dimming'
  | 'thunder'
  | 'revealing'
  | 'done'
  | 'error';

const STAGE_WIDTH = 480;
const STAGE_HEIGHT = 640;

const DIM_MS = 1800;
const THUNDER_MS = 2850;
const REVEAL_MS = 4300;

function drawVideoCoverMirrored(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dstW: number,
  dstH: number,
) {
  const srcW = video.videoWidth || dstW;
  const srcH = video.videoHeight || dstH;
  const srcRatio = srcW / Math.max(1, srcH);
  const dstRatio = dstW / dstH;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcRatio > dstRatio) {
    sw = srcH * dstRatio;
    sx = (srcW - sw) * 0.5;
  } else {
    sh = srcW / dstRatio;
    sy = (srcH - sh) * 0.5;
  }
  ctx.save();
  ctx.translate(dstW, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dstW, dstH);
  ctx.restore();
}

export function SimpleDoom() {
  const displayRef = useRef<HTMLCanvasElement>(null);
  const workRef = useRef<HTMLCanvasElement | null>(null);
  const snappedFrameRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const trackerRef = useRef<DoomBodyTracker | null>(null);
  const rendererRef = useRef<DoomOverlayRenderer | null>(null);
  const costumeRef = useRef<ForgedDoomCostume | null>(null);
  const realAssetsRef = useRef<RealCosplayAssets | null>(null);
  const scanRef = useRef<BodyScanFrame | null>(null);

  const stageRef = useRef<Stage>('landing');
  const stageStartRef = useRef(0);
  const prevTsRef = useRef(0);
  const lastMlAtRef = useRef(0);
  const cueFlagsRef = useRef(new Set<string>());

  const [stage, setStage] = useState<Stage>('landing');
  const [screenDimOpacity, setScreenDimOpacity] = useState(0);
  const [stormFlash, setStormFlash] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const setStageSync = useCallback((next: Stage) => {
    stageRef.current = next;
    stageStartRef.current = performance.now();
    cueFlagsRef.current.clear();
    setStage(next);
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    const tracker = new DoomBodyTracker();
    const renderer = new DoomOverlayRenderer();
    const work = document.createElement('canvas');
    work.width = STAGE_WIDTH;
    work.height = STAGE_HEIGHT;
    const snapped = document.createElement('canvas');
    snapped.width = STAGE_WIDTH;
    snapped.height = STAGE_HEIGHT;

    trackerRef.current = tracker;
    rendererRef.current = renderer;
    workRef.current = work;
    snappedFrameRef.current = snapped;

    void loadRealCosplayAssets()
      .then((assets) => {
        realAssetsRef.current = assets;
      })
      .catch(() => {});

    return () => {
      stopCamera();
      sound.stopAmbient(0.2);
      tracker.dispose();
    };
  }, [stopCamera]);

  // Continuous loop handling live camera scanning + dim-by-dim -> thunder -> zone reveal
  useEffect(() => {
    let raf = 0;

    const tick = (now: number) => {
      const display = displayRef.current;
      const work = workRef.current;
      const snapped = snappedFrameRef.current;
      const tracker = trackerRef.current;
      const renderer = rendererRef.current;
      const curStage = stageRef.current;

      if (
        display &&
        work &&
        snapped &&
        tracker &&
        renderer &&
        curStage !== 'landing' &&
        curStage !== 'requesting' &&
        curStage !== 'error'
      ) {
        if (display.width !== STAGE_WIDTH || display.height !== STAGE_HEIGHT) {
          display.width = STAGE_WIDTH;
          display.height = STAGE_HEIGHT;
        }
        const dCtx = display.getContext('2d');
        const wCtx = work.getContext('2d', { willReadFrequently: true });

        if (dCtx && wCtx) {
          const elapsed = now - stageStartRef.current;

          if (curStage === 'scanning') {
            const video = videoRef.current;
            if (video && video.readyState >= 2 && video.videoWidth > 0) {
              drawVideoCoverMirrored(wCtx, video, STAGE_WIDTH, STAGE_HEIGHT);
            }
            dCtx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
            dCtx.drawImage(work, 0, 0);

            if (now - lastMlAtRef.current >= 26) {
              lastMlAtRef.current = now;
              const monoTs = Math.max(prevTsRef.current + 1, Math.round(now));
              prevTsRef.current = monoTs;
              scanRef.current = tracker.scanFrame(work, monoTs);
            }
            if (scanRef.current) {
              renderer.drawBodyScanHud(dCtx, scanRef.current, elapsed);
            }
          } else if (curStage === 'dimming') {
            const p = clamp(elapsed / DIM_MS, 0, 1);
            // Step-by-step whole-screen darkening curve ("black dim by dim")
            const stepDim = p < 0.34 ? 0.38 : p < 0.68 ? 0.72 : 0.96;
            setScreenDimOpacity(stepDim);

            // Render snapped photo underneath darkening curtain
            dCtx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
            dCtx.drawImage(snapped, 0, 0);
            if (scanRef.current) {
              renderer.drawDramaticStormAndReveal(dCtx, scanRef.current, 'dimming', p);
            }

            if (elapsed >= DIM_MS) {
              setScreenDimOpacity(0.97);
              sound.thunder(0.95, -0.35, 0.22);
              sound.thunder(1.18, 0.38, 1.12);
              sound.thunder(1.36, 0.0, 1.96);
              setStageSync('thunder');
            }
          } else if (curStage === 'thunder') {
            const p = clamp(elapsed / THUNDER_MS, 0, 1);
            const costume = costumeRef.current ?? forgeDoctorDoomCostume();
            costumeRef.current = costume;

            // Brief ambient lightning flash on screen backdrop synced with bolts
            const isStrike =
              (p > 0.08 && p < 0.16) || (p > 0.40 && p < 0.48) || (p > 0.70 && p < 0.79);
            setStormFlash(isStrike);

            if (scanRef.current) {
              const realAssets = realAssetsRef.current ?? getLoadedRealCosplayAssets();
              renderer.drawDoomSuitComposite(dCtx, snapped, scanRef.current, costume, elapsed, realAssets);
              renderer.drawDramaticStormAndReveal(dCtx, scanRef.current, 'thunder', p);
            }

            if (elapsed >= THUNDER_MS) {
              setStormFlash(false);
              sound.emberSparkle();
              setStageSync('revealing');
            }
          } else if (curStage === 'revealing') {
            const p = clamp(elapsed / REVEAL_MS, 0, 1);
            const costume = costumeRef.current ?? forgeDoctorDoomCostume();
            costumeRef.current = costume;

            // Lift outer page darkness gradually after face/upper/lower spotlights finish
            const liftOuter = p > 0.65 ? (p - 0.65) / 0.35 : 0;
            setScreenDimOpacity(0.96 * (1 - liftOuter));

            if (p >= 0.32 && !cueFlagsRef.current.has('upper')) {
              cueFlagsRef.current.add('upper');
              sound.zoneIgnite(2);
            }
            if (p >= 0.66 && !cueFlagsRef.current.has('lower')) {
              cueFlagsRef.current.add('lower');
              sound.reveal();
              sound.stopAmbient(1.4);
            }

            if (scanRef.current) {
              const realAssets = realAssetsRef.current ?? getLoadedRealCosplayAssets();
              renderer.drawDoomSuitComposite(dCtx, snapped, scanRef.current, costume, elapsed, realAssets);
              renderer.drawDramaticStormAndReveal(dCtx, scanRef.current, 'revealing', p);
            }

            if (elapsed >= REVEAL_MS) {
              setScreenDimOpacity(0);
              setStageSync('done');
            }
          } else if (curStage === 'done') {
            const costume = costumeRef.current ?? forgeDoctorDoomCostume();
            costumeRef.current = costume;
            if (scanRef.current) {
              const realAssets = realAssetsRef.current ?? getLoadedRealCosplayAssets();
              renderer.drawDoomSuitComposite(dCtx, snapped, scanRef.current, costume, elapsed, realAssets);
            }
          }
        }
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [setStageSync]);

  // Only ask camera permission when the user clicks "Convert to Doom"
  const handleConvertToDoom = useCallback(async () => {
    sound.ensure();
    sound.pop();
    setErrorMsg('');
    setScreenDimOpacity(0);
    setStormFlash(false);
    setStageSync('requesting');

    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.isSecureContext
    ) {
      setErrorMsg('Camera access requires HTTPS or a supported browser.');
      setStageSync('error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 720 },
          height: { ideal: 960 },
        },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      trackerRef.current?.resetSmoothing();
      scanRef.current = null;
      setStageSync('scanning');
      void trackerRef.current?.init();
      void loadRealCosplayAssets()
        .then((assets) => {
          realAssetsRef.current = assets;
        })
        .catch(() => {});
    } catch {
      setErrorMsg('Camera permission is needed to scan your body and clothing.');
      setStageSync('error');
    }
  }, [setStageSync]);

  const handleSnap = useCallback(() => {
    const work = workRef.current;
    const snapped = snappedFrameRef.current;
    const tracker = trackerRef.current;
    if (!work || !snapped || !tracker) return;

    const sCtx = snapped.getContext('2d');
    if (sCtx) {
      sCtx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
      sCtx.drawImage(work, 0, 0);
    }

    // Lock exact body, face & cloth measurements from snapped frame
    const monoTs = Math.max(prevTsRef.current + 1, Math.round(performance.now()));
    prevTsRef.current = monoTs;
    scanRef.current = tracker.scanFrame(snapped, monoTs);
    costumeRef.current = forgeDoctorDoomCostume();

    stopCamera();
    sound.shutter();
    sound.startStorm();
    sound.thunder(0.55, -0.4, 0.25);
    setStageSync('dimming');
  }, [setStageSync, stopCamera]);

  const handleReset = useCallback(() => {
    sound.stopAmbient(0.25);
    sound.click();
    stopCamera();
    setScreenDimOpacity(0);
    setStormFlash(false);
    setErrorMsg('');
    setStageSync('landing');
  }, [setStageSync, stopCamera]);

  const handleSave = useCallback(() => {
    const canvas = displayRef.current;
    if (!canvas) return;
    sound.shutter();
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/jpeg', 0.94);
    link.download = 'doctor-doom.jpg';
    link.click();
  }, []);

  const particleMode =
    stage === 'landing'
      ? 'landing'
      : stage === 'scanning' || stage === 'dimming' || stage === 'thunder' || stage === 'revealing'
        ? 'working'
        : stage === 'done'
          ? 'doom'
          : 'idle';

  const showStage =
    stage === 'scanning' ||
    stage === 'dimming' ||
    stage === 'thunder' ||
    stage === 'revealing' ||
    stage === 'done';

  const isStormCinematic = stage === 'dimming' || stage === 'thunder' || stage === 'revealing';

  return (
    <main className={`doom${isStormCinematic ? ' is-storm' : ''}${stage === 'done' ? ' is-doom' : ''}`}>
      <div className="doom__aura" aria-hidden="true" />
      <DoomParticles mode={particleMode} />
      <div
        className={`doom__curtain${stormFlash ? ' is-flash' : ''}`}
        style={{ opacity: screenDimOpacity }}
        aria-hidden="true"
      />
      <div className="doom__grain" aria-hidden="true" />

      <video ref={videoRef} className="doom__video" playsInline muted autoPlay aria-hidden="true" />

      <section className="doom__panel" aria-label="Convert to Doctor Doom">
        {stage === 'landing' ? (
          <div className="doom__hero">
            <h1 className="doom__title">
              <em>Doctor Doom</em>
            </h1>
            <button
              type="button"
              className="doom__button"
              onClick={() => void handleConvertToDoom()}
            >
              <span className="doom__button-label">Convert to Doom</span>
            </button>
          </div>
        ) : null}

        {stage === 'requesting' ? (
          <div className="doom__hero">
            <p className="doom__status-msg">Allow camera access to scan your body…</p>
          </div>
        ) : null}

        {stage === 'error' ? (
          <div className="doom__hero">
            <p className="doom__error">{errorMsg}</p>
            <button
              type="button"
              className="doom__button"
              onClick={() => void handleConvertToDoom()}
            >
              <span className="doom__button-label">Convert to Doom</span>
            </button>
          </div>
        ) : null}

        {showStage ? (
          <>
            <div className={`doom__frame${stage === 'done' ? ' is-doom' : ''}`}>
              <div className="doom__portrait">
                <canvas
                  ref={displayRef}
                  className="doom__canvas"
                  aria-label="Doctor Doom body scan and transformation"
                />
                {stage === 'done' ? (
                  <div className="doom__frame-top-actions">
                    <button
                      type="button"
                      className="doom__icon-btn"
                      onClick={handleReset}
                      aria-label="Reset"
                      title="Reset"
                    >
                      <RotateCcw size={14} strokeWidth={1.9} />
                    </button>
                    <button
                      type="button"
                      className="doom__icon-btn"
                      onClick={handleSave}
                      aria-label="Download Doctor Doom photo"
                      title="Save photo"
                    >
                      <Download size={14} strokeWidth={1.9} />
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            {stage === 'scanning' ? (
              <button type="button" className="doom__button" onClick={handleSnap}>
                <span className="doom__button-label">Snap</span>
              </button>
            ) : null}

            {stage === 'done' ? (
              <button
                type="button"
                className="doom__button"
                onClick={() => void handleConvertToDoom()}
              >
                <span className="doom__button-label">Convert to Doom</span>
              </button>
            ) : null}
          </>
        ) : null}
      </section>
    </main>
  );
}
