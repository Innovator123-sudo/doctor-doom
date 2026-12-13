'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, RotateCcw, X } from 'lucide-react';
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

const DIM_MS = 1650;
const THUNDER_MS = 2350;
const REVEAL_MS = 3900;

function getStageDimensions() {
  const dpr = Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 1.5);
  const maxPixels = 1_350_000;
  const vw = Math.max(320, typeof window === 'undefined' ? 720 : window.innerWidth);
  const vh = Math.max(480, typeof window === 'undefined' ? 960 : window.innerHeight);
  let width = vw * dpr;
  let height = vh * dpr;
  const scale = Math.min(1, Math.sqrt(maxPixels / Math.max(1, width * height)));
  width = Math.max(320, Math.round(width * scale));
  height = Math.max(480, Math.round(height * scale));
  return { width, height };
}

function drawVideo(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dstW: number,
  dstH: number,
  mode: 'cover' | 'contain',
  mirror = true,
) {
  const srcW = video.videoWidth;
  const srcH = video.videoHeight;
  if (!srcW || !srcH) return false;
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;

  ctx.save();
  if (mirror) {
    ctx.translate(dstW, 0);
    ctx.scale(-1, 1);
  }

  if (mode === 'cover') {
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
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dstW, dstH);
  } else {
    const scale = Math.min(dstW / srcW, dstH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    ctx.drawImage(video, 0, 0, srcW, srcH, (dstW - drawW) * 0.5, (dstH - drawH) * 0.5, drawW, drawH);
  }

  ctx.restore();
  return true;
}

function renderCameraFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  background: HTMLCanvasElement,
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  if (!video.videoWidth || !video.videoHeight) return;

  const bgW = Math.max(48, Math.round(w * 0.12));
  const bgH = Math.max(48, Math.round(h * 0.12));
  if (background.width !== bgW || background.height !== bgH) {
    background.width = bgW;
    background.height = bgH;
  }
  const bgCtx = background.getContext('2d');
  if (bgCtx) {
    bgCtx.clearRect(0, 0, bgW, bgH);
    bgCtx.filter = 'blur(3px) brightness(0.45) saturate(0.72)';
    drawVideo(bgCtx, video, bgW, bgH, 'cover');
    bgCtx.filter = 'none';
    ctx.drawImage(background, 0, 0, w, h);
  }

  ctx.fillStyle = 'rgba(2, 11, 6, 0.26)';
  ctx.fillRect(0, 0, w, h);
  drawVideo(ctx, video, w, h, 'contain');

  // Cinematic grade: cool edges, warm skin, and a soft floor shadow.
  const sideShade = ctx.createLinearGradient(0, 0, w, 0);
  sideShade.addColorStop(0, 'rgba(1, 8, 4, 0.42)');
  sideShade.addColorStop(0.16, 'rgba(1, 8, 4, 0)');
  sideShade.addColorStop(0.84, 'rgba(1, 8, 4, 0)');
  sideShade.addColorStop(1, 'rgba(1, 8, 4, 0.42)');
  ctx.fillStyle = sideShade;
  ctx.fillRect(0, 0, w, h);

  const vignette = ctx.createRadialGradient(
    w * 0.5,
    h * 0.46,
    Math.min(w, h) * 0.28,
    w * 0.5,
    h * 0.46,
    Math.max(w, h) * 0.72,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(0.72, 'rgba(0, 5, 2, 0.16)');
  vignette.addColorStop(1, 'rgba(0, 4, 2, 0.52)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

function renderTrackFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = '#04100a';
  ctx.fillRect(0, 0, w, h);
  drawVideo(ctx, video, w, h, 'contain');
}

export function SimpleDoom() {
  const displayRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const workRef = useRef<HTMLCanvasElement | null>(null);
  const trackRef = useRef<HTMLCanvasElement | null>(null);
  const snappedRef = useRef<HTMLCanvasElement | null>(null);
  const bgRef = useRef<HTMLCanvasElement | null>(null);

  const trackerRef = useRef<DoomBodyTracker | null>(null);
  const rendererRef = useRef<DoomOverlayRenderer | null>(null);
  const costumeRef = useRef<ForgedDoomCostume | null>(null);
  const realAssetsRef = useRef<RealCosplayAssets | null>(null);
  const scanRef = useRef<BodyScanFrame | null>(null);
  const stageSizeRef = useRef({ width: 720, height: 960 });
  const lockedRef = useRef(false);
  const bodyLockedRef = useRef(false);
  const scannerReadyRef = useRef(false);

  const stageRef = useRef<Stage>('landing');
  const stageStartRef = useRef(0);
  const prevTsRef = useRef(0);
  const lastMlAtRef = useRef(0);
  const cueFlagsRef = useRef(new Set<string>());

  const [stage, setStage] = useState<Stage>('landing');
  const [bodyLocked, setBodyLocked] = useState(false);
  const [scannerReady, setScannerReady] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const setStageSync = useCallback((next: Stage) => {
    stageRef.current = next;
    stageStartRef.current = performance.now();
    cueFlagsRef.current.clear();
    setStage(next);
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const resizeStage = useCallback((force = false) => {
    if (!force && lockedRef.current) return;
    const { width, height } = getStageDimensions();
    stageSizeRef.current = { width, height };

    const display = displayRef.current;
    if (display) {
      display.width = width;
      display.height = height;
    }

    if (!workRef.current) workRef.current = document.createElement('canvas');
    if (!trackRef.current) trackRef.current = document.createElement('canvas');
    if (!snappedRef.current) snappedRef.current = document.createElement('canvas');
    if (!bgRef.current) bgRef.current = document.createElement('canvas');

    [workRef.current, trackRef.current, snappedRef.current].forEach((canvas) => {
      canvas.width = width;
      canvas.height = height;
    });
  }, []);

  useEffect(() => {
    trackerRef.current = new DoomBodyTracker();
    rendererRef.current = new DoomOverlayRenderer();
    resizeStage(true);

    const onResize = () => {
      if (
        stageRef.current === 'landing' ||
        stageRef.current === 'requesting' ||
        stageRef.current === 'scanning' ||
        stageRef.current === 'error'
      ) {
        resizeStage(true);
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    void loadRealCosplayAssets()
      .then((assets) => {
        realAssetsRef.current = assets;
      })
      .catch(() => {});

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      stopCamera();
      sound.stopAmbient(0.2);
      trackerRef.current?.dispose();
    };
  }, [resizeStage, stopCamera]);

  useEffect(() => {
    let raf = 0;

    const tick = (now: number) => {
      const display = displayRef.current;
      const work = workRef.current;
      const track = trackRef.current;
      const snapped = snappedRef.current;
      const tracker = trackerRef.current;
      const renderer = rendererRef.current;
      const curStage = stageRef.current;

      if (
        display &&
        work &&
        track &&
        snapped &&
        tracker &&
        renderer &&
        curStage !== 'landing' &&
        curStage !== 'requesting' &&
        curStage !== 'error'
      ) {
        const dCtx = display.getContext('2d');
        const wCtx = work.getContext('2d', { willReadFrequently: true });
        const tCtx = track.getContext('2d', { willReadFrequently: true });

        if (dCtx) {
          const elapsed = now - stageStartRef.current;

          if (curStage === 'scanning') {
            const video = videoRef.current;
            if (video && video.readyState >= 2 && video.videoWidth > 0) {
              if (wCtx && dCtx) {
                renderCameraFrame(wCtx, video, bgRef.current ?? document.createElement('canvas'));
                dCtx.clearRect(0, 0, display.width, display.height);
                dCtx.drawImage(work, 0, 0);
              }
              if (tCtx) renderTrackFrame(tCtx, video);
            }

            if (scannerReadyRef.current && now - lastMlAtRef.current >= 30) {
              lastMlAtRef.current = now;
              const monoTs = Math.max(prevTsRef.current + 1, Math.round(now));
              prevTsRef.current = monoTs;
              scanRef.current = tracker.scanFrame(track, monoTs);
            }

            if (scanRef.current) {
              renderer.drawBodyScanHud(dCtx, scanRef.current, elapsed);
              const locked = scannerReadyRef.current && scanRef.current.personFound;
              if (locked !== bodyLockedRef.current) {
                bodyLockedRef.current = locked;
                setBodyLocked(locked);
              }
            }
          } else if (curStage === 'dimming') {
            const p = clamp(elapsed / DIM_MS, 0, 1);
            dCtx.clearRect(0, 0, display.width, display.height);
            dCtx.drawImage(snapped, 0, 0);
            if (scanRef.current) {
              renderer.drawDramaticStormAndReveal(dCtx, scanRef.current, 'dimming', p);
            }
            if (elapsed >= DIM_MS) {
              sound.thunder(0.95, -0.35, 0.22);
              sound.thunder(1.18, 0.38, 1.12);
              sound.thunder(1.36, 0.0, 1.96);
              setStageSync('thunder');
            }
          } else if (curStage === 'thunder') {
            const p = clamp(elapsed / THUNDER_MS, 0, 1);
            const costume = costumeRef.current ?? forgeDoctorDoomCostume();
            costumeRef.current = costume;

            if (scanRef.current) {
              const realAssets = realAssetsRef.current ?? getLoadedRealCosplayAssets();
              renderer.drawDoomSuitComposite(dCtx, snapped, scanRef.current, costume, elapsed, realAssets);
              renderer.drawDramaticStormAndReveal(dCtx, scanRef.current, 'thunder', p);
            }

            if (elapsed >= THUNDER_MS) {
              sound.emberSparkle();
              setStageSync('revealing');
            }
          } else if (curStage === 'revealing') {
            const p = clamp(elapsed / REVEAL_MS, 0, 1);
            const costume = costumeRef.current ?? forgeDoctorDoomCostume();
            costumeRef.current = costume;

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

  const handleConvertToDoom = useCallback(async () => {
    sound.ensure();
    sound.pop();
    setErrorMsg('');
    setBodyLocked(false);
    bodyLockedRef.current = false;
    scannerReadyRef.current = false;
    setScannerReady(false);
    scanRef.current = null;
    lockedRef.current = false;
    sound.stopAmbient(0.2);
    resizeStage(true);
    setStageSync('requesting');

    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.isSecureContext
    ) {
      setErrorMsg('Camera access needs HTTPS or a supported browser.');
      setStageSync('error');
      return;
    }

    try {
      stopCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1080 },
          height: { ideal: 1440 },
        },
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      trackerRef.current?.resetSmoothing();
      setStageSync('scanning');
      const ready = await trackerRef.current?.init();
      scannerReadyRef.current = Boolean(ready);
      setScannerReady(Boolean(ready));
      if (!ready) {
        stopCamera();
        setErrorMsg('The body scanner could not start. Check your browser and try again.');
        setStageSync('error');
      }
    } catch {
      setErrorMsg('Camera access is needed to scan your body and build the costume.');
      setStageSync('error');
    }
  }, [resizeStage, setStageSync, stopCamera]);

  const handleSnap = useCallback(() => {
    const display = displayRef.current;
    const work = workRef.current;
    const snapped = snappedRef.current;
    const track = trackRef.current;
    const tracker = trackerRef.current;
    if (!display || !work || !snapped || !track || !tracker || !scanRef.current) return;

    const wCtx = work.getContext('2d');
    const video = videoRef.current;
    if (wCtx && video && video.readyState >= 2 && video.videoWidth > 0) {
      renderCameraFrame(wCtx, video, bgRef.current ?? document.createElement('canvas'));
    }

    const sCtx = snapped.getContext('2d');
    if (sCtx) {
      sCtx.clearRect(0, 0, snapped.width, snapped.height);
      sCtx.drawImage(work, 0, 0);
    }

    // Re-read the locked body at the exact instant of the snap, then freeze the stage.
    const monoTs = Math.max(prevTsRef.current + 1, Math.round(performance.now()));
    prevTsRef.current = monoTs;
    scanRef.current = tracker.scanFrame(track, monoTs);
    costumeRef.current = forgeDoctorDoomCostume();
    lockedRef.current = true;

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
    lockedRef.current = false;
    bodyLockedRef.current = false;
    scannerReadyRef.current = false;
    scanRef.current = null;
    setBodyLocked(false);
    setScannerReady(false);
    setErrorMsg('');
    setStageSync('landing');
  }, [setStageSync, stopCamera]);

  const handleSave = useCallback(() => {
    const canvas = displayRef.current;
    if (!canvas) return;
    sound.shutter();
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/jpeg', 0.95);
    link.download = 'doctor-doom.jpg';
    link.click();
  }, []);

  const particleMode =
    stage === 'landing' || stage === 'requesting' || stage === 'error'
      ? 'landing'
      : stage === 'scanning'
        ? 'working'
        : stage === 'dimming' || stage === 'thunder' || stage === 'revealing'
          ? 'working'
          : 'doom';

  const showCanvas =
    stage === 'scanning' ||
    stage === 'dimming' ||
    stage === 'thunder' ||
    stage === 'revealing' ||
    stage === 'done';

  const scanningStatus = !scannerReady
    ? 'Calibrating scanner'
    : bodyLocked
      ? 'Body locked · hold still'
      : 'Step into frame';

  return (
    <main
      className={`doom${showCanvas ? ' is-live' : ''}${stage === 'done' ? ' is-doom' : ''}${
        stage === 'dimming' || stage === 'thunder' || stage === 'revealing' ? ' is-storm' : ''
      }`}
    >
      <div className="doom__aura" aria-hidden="true" />
      <DoomParticles mode={particleMode} />
      <div className="doom__grain" aria-hidden="true" />

      <video ref={videoRef} className="doom__video" playsInline muted autoPlay aria-hidden="true" />

      <div className={`doom__stage${showCanvas ? ' is-visible' : ''}`}>
        <canvas
          ref={displayRef}
          className="doom__canvas"
          aria-label="Live body scan and Doctor Doom costume overlay"
        />
        <div className="doom__stage-vignette" aria-hidden="true" />
      </div>

      {stage === 'landing' || stage === 'requesting' || stage === 'error' ? (
        <section className="doom__hero" aria-label="Turn into Doctor Doom">
          <div className="doom__sigil" aria-hidden="true" />
          {stage === 'landing' ? (
            <>
              <p className="doom__kicker">SNAPSTYLE · LATVERIA</p>
              <h1 className="doom__title">
                Doctor <em>Doom</em>
              </h1>
              <button
                type="button"
                className="doom__button doom__button--hero"
                onClick={() => void handleConvertToDoom()}
              >
                <span className="doom__button-label">Turn into Doctor Doom</span>
              </button>
            </>
          ) : null}

          {stage === 'requesting' ? (
            <div className="doom__wait" role="status" aria-live="polite">
              <span className="doom__spinner" aria-hidden="true" />
              <span>Allow camera access to begin the body scan…</span>
            </div>
          ) : null}

          {stage === 'error' ? (
            <>
              <p className="doom__error" role="alert">
                {errorMsg}
              </p>
              <button
                type="button"
                className="doom__button doom__button--hero"
                onClick={() => void handleConvertToDoom()}
              >
                <span className="doom__button-label">Turn into Doctor Doom</span>
              </button>
            </>
          ) : null}
        </section>
      ) : null}

      {stage === 'scanning' ? (
        <div className="doom__hud">
          <div className="doom__scan-head">
            <span className="doom__scan-brand">
              <span className={`doom__dot${bodyLocked ? ' is-locked' : ''}`} aria-hidden="true" />
              Body scan
            </span>
            <button
              type="button"
              className="doom__close"
              onClick={handleReset}
              aria-label="Cancel body scan"
              title="Cancel"
            >
              <X size={17} strokeWidth={1.8} />
            </button>
          </div>

          <div className="doom__scan-foot">
            <p className={`doom__scan-state${bodyLocked ? ' is-locked' : ''}`} aria-live="polite">
              {scanningStatus}
            </p>
            <button
              type="button"
              className="doom__button doom__button--snap"
              onClick={handleSnap}
              disabled={!bodyLocked}
            >
              <span className="doom__button-label">Snap</span>
            </button>
            <p className="doom__scan-caption">Head and torso in frame</p>
          </div>
        </div>
      ) : null}

      {stage === 'done' ? (
        <>
          <div className="doom__finish-actions">
            <button
              type="button"
              className="doom__icon-btn"
              onClick={handleReset}
              aria-label="Return to start"
              title="Return to start"
            >
              <RotateCcw size={16} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="doom__icon-btn"
              onClick={handleSave}
              aria-label="Download your Doctor Doom portrait"
              title="Download portrait"
            >
              <Download size={16} strokeWidth={1.8} />
            </button>
          </div>
          <div className="doom__finish-foot">
            <button
              type="button"
              className="doom__button doom__button--retake"
              onClick={() => void handleConvertToDoom()}
            >
              <span className="doom__button-label">Turn into Doctor Doom</span>
            </button>
          </div>
        </>
      ) : null}
    </main>
  );
}
