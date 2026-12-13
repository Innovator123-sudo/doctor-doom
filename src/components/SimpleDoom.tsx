'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Download, RotateCcw, X } from 'lucide-react';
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

const STAGE_WIDTH = 1280;
const STAGE_HEIGHT = 720;
const TRACK_WIDTH = 384;
const TRACK_HEIGHT = 216;

const DIM_MS = 1650;
const THUNDER_MS = 2350;
const REVEAL_MS = 3900;

function getStageDimensions() {
  return { width: STAGE_WIDTH, height: STAGE_HEIGHT };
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
  _background: HTMLCanvasElement,
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  if (!video.videoWidth || !video.videoHeight) return;

  ctx.clearRect(0, 0, w, h);
  drawVideo(ctx, video, w, h, 'cover');

  // Subtle 16:9 cinema vignette around edges
  const vignette = ctx.createRadialGradient(
    w * 0.5,
    h * 0.46,
    Math.min(w, h) * 0.34,
    w * 0.5,
    h * 0.46,
    Math.max(w, h) * 0.72,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(0.75, 'rgba(0, 5, 2, 0.14)');
  vignette.addColorStop(1, 'rgba(0, 4, 2, 0.46)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}

function renderTrackFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = '#04100a';
  ctx.fillRect(0, 0, w, h);
  drawVideo(ctx, video, w, h, 'cover');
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
  const stageSizeRef = useRef({ width: STAGE_WIDTH, height: STAGE_HEIGHT });
  const lockedRef = useRef(false);
  const bodyLockedRef = useRef(false);
  const scannerReadyRef = useRef(false);

  const stageRef = useRef<Stage>('landing');
  const stageStartRef = useRef(0);
  const prevTsRef = useRef(0);
  const lastMlAtRef = useRef(0);
  const cueFlagsRef = useRef(new Set<string>());
  const handleSnapRef = useRef<(() => void) | null>(null);
  const snapMicRef = useRef<{
    ctx: AudioContext;
    analyser: AnalyserNode;
    bins: Uint8Array<ArrayBuffer>;
    avgHigh: number;
  } | null>(null);

  const [stage, setStage] = useState<Stage>('landing');
  const [bodyLocked, setBodyLocked] = useState(false);
  const [scannerReady, setScannerReady] = useState(false);
  const [screenDimOpacity, setScreenDimOpacity] = useState(0);
  const [stormFlash, setStormFlash] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const setStageSync = useCallback((next: Stage) => {
    stageRef.current = next;
    stageStartRef.current = performance.now();
    cueFlagsRef.current.clear();
    setStage(next);
  }, []);

  const stopSnapMic = useCallback(() => {
    const mic = snapMicRef.current;
    if (mic) {
      void mic.ctx.close().catch(() => {});
      snapMicRef.current = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    stopSnapMic();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, [stopSnapMic]);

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

    [workRef.current, snappedRef.current].forEach((canvas) => {
      canvas.width = width;
      canvas.height = height;
    });
    trackRef.current.width = TRACK_WIDTH;
    trackRef.current.height = TRACK_HEIGHT;
  }, []);

  useEffect(() => {
    const tracker = new DoomBodyTracker();
    trackerRef.current = tracker;
    rendererRef.current = new DoomOverlayRenderer();
    resizeStage(true);

    // Preload MediaPipe models & cosplay assets right on page load so Snap is instant
    void tracker
      .init()
      .then((ready) => {
        if (ready) {
          scannerReadyRef.current = true;
          setScannerReady(true);
        }
      })
      .catch(() => {});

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

            if ((scannerReadyRef.current || tracker.isReady()) && now - lastMlAtRef.current >= 16) {
              lastMlAtRef.current = now;
              const monoTs = Math.max(prevTsRef.current + 1, Math.round(now));
              prevTsRef.current = monoTs;
              scanRef.current = tracker.scanFrame(track, monoTs, STAGE_WIDTH, STAGE_HEIGHT, true);
            }

            // Detect finger snap via HandLandmarker OR microphone percussive snap (armed after 650ms)
            let snapTriggered = Boolean(elapsed > 650 && scanRef.current?.handSnapDetected);
            const mic = snapMicRef.current;
            if (!snapTriggered && mic && elapsed > 650) {
              mic.analyser.getByteFrequencyData(mic.bins);
              let highSum = 0;
              let highN = 0;
              let lowSum = 0;
              let lowN = 0;
              for (let i = 1; i <= 7 && i < mic.bins.length; i += 1) {
                lowSum += mic.bins[i] / 255;
                lowN += 1;
              }
              for (let i = 18; i <= 62 && i < mic.bins.length; i += 1) {
                highSum += mic.bins[i] / 255;
                highN += 1;
              }
              const lowMean = lowN ? lowSum / lowN : 0;
              const highMean = highN ? highSum / highN : 0;
              if (highMean > Math.max(0.11, mic.avgHigh * 4.4) && highMean > lowMean * 1.25) {
                snapTriggered = true;
              } else {
                mic.avgHigh = mic.avgHigh * 0.92 + highMean * 0.08;
              }
            }

            if (snapTriggered) {
              handleSnapRef.current?.();
            } else if (scanRef.current) {
              renderer.drawBodyScanHud(dCtx, scanRef.current, elapsed);
              const locked = scanRef.current.personFound;
              if (locked !== bodyLockedRef.current) {
                bodyLockedRef.current = locked;
                setBodyLocked(locked);
              }
            }
          } else if (curStage === 'dimming') {
            const p = clamp(elapsed / DIM_MS, 0, 1);
            // Step-by-step whole-screen darkening curve ("black dim by dim")
            const stepDim = p < 0.34 ? 0.42 : p < 0.68 ? 0.76 : 0.96;
            setScreenDimOpacity(stepDim);

            dCtx.clearRect(0, 0, display.width, display.height);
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

            const isStrike =
              (p > 0.08 && p < 0.16) || (p > 0.40 && p < 0.48) || (p > 0.70 && p < 0.79);
            setStormFlash(isStrike);

            if (scanRef.current) {
              const realAssets = realAssetsRef.current ?? getLoadedRealCosplayAssets();
              renderer.drawDoomSuitComposite(dCtx, snapped, scanRef.current, costume, elapsed, realAssets, true);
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
              renderer.drawDoomSuitComposite(dCtx, snapped, scanRef.current, costume, elapsed, realAssets, true);
              renderer.drawDramaticStormAndReveal(dCtx, scanRef.current, 'revealing', p);
            }

            if (elapsed >= REVEAL_MS) {
              setScreenDimOpacity(0);
              tracker.resetSmoothing();
              renderer.resetClothInertia();
              lastMlAtRef.current = 0;
              setStageSync('done');
            }
          } else if (curStage === 'done') {
            const costume = costumeRef.current ?? forgeDoctorDoomCostume();
            costumeRef.current = costume;
            const realAssets = realAssetsRef.current ?? getLoadedRealCosplayAssets();
            const video = videoRef.current;

            // Live wearable AR mode: keep video running and track every move smoothly
            if (video && video.videoWidth > 0 && wCtx) {
              if (video.paused) {
                void video.play().catch(() => {});
              }
              if (video.readyState >= 2) {
                renderCameraFrame(wCtx, video, bgRef.current ?? document.createElement('canvas'));
                if (tCtx) renderTrackFrame(tCtx, video);

                if ((scannerReadyRef.current || tracker.isReady()) && now - lastMlAtRef.current >= 16) {
                  lastMlAtRef.current = now;
                  const monoTs = Math.max(prevTsRef.current + 1, Math.round(now));
                  prevTsRef.current = monoTs;
                  scanRef.current = tracker.scanFrame(track, monoTs, STAGE_WIDTH, STAGE_HEIGHT, false);
                }
                if (scanRef.current) {
                  renderer.drawDoomSuitComposite(dCtx, work, scanRef.current, costume, elapsed, realAssets, false);
                }
              }
            } else if (scanRef.current) {
              renderer.drawDoomSuitComposite(dCtx, snapped, scanRef.current, costume, elapsed, realAssets, true);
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
    setScreenDimOpacity(0);
    setStormFlash(false);
    setBodyLocked(false);
    bodyLockedRef.current = false;
    const alreadyReady = Boolean(trackerRef.current?.isReady());
    scannerReadyRef.current = alreadyReady;
    setScannerReady(alreadyReady);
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
      const videoConstraints: MediaTrackConstraints = {
        facingMode: 'user',
        aspectRatio: { ideal: 16 / 9 },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      };
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          video: videoConstraints,
        });
      } catch {
        // Fallback seamlessly to video-only if microphone permission was denied
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraints,
        });
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      // Attach lightweight acoustic finger-snap analyser if mic track is available
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length > 0 && typeof AudioContext !== 'undefined') {
        try {
          const audioCtx = new AudioContext();
          const src = audioCtx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          analyser.smoothingTimeConstant = 0.2;
          src.connect(analyser);
          snapMicRef.current = {
            ctx: audioCtx,
            analyser,
            bins: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
            avgHigh: 0.04,
          };
        } catch {
          stopSnapMic();
        }
      }
      trackerRef.current?.resetSmoothing();
      setStageSync('scanning');
      void trackerRef.current
        ?.init()
        .then((ready) => {
          scannerReadyRef.current = Boolean(ready);
          setScannerReady(Boolean(ready));
        })
        .catch(() => {});
    } catch {
      setErrorMsg('Camera access is needed to scan your body and build the costume.');
      setStageSync('error');
    }
  }, [resizeStage, setStageSync, stopCamera, stopSnapMic]);

  const handleSnap = useCallback(() => {
    const display = displayRef.current;
    const work = workRef.current;
    const snapped = snappedRef.current;
    const track = trackRef.current;
    const tracker = trackerRef.current;
    if (!display || !work || !snapped || !track || !tracker) return;

    const wCtx = work.getContext('2d');
    const tCtx = track.getContext('2d');
    const video = videoRef.current;
    if (video && video.readyState >= 2 && video.videoWidth > 0) {
      if (wCtx) {
        renderCameraFrame(wCtx, video, bgRef.current ?? document.createElement('canvas'));
      }
      if (tCtx) {
        renderTrackFrame(tCtx, video);
      }
    }

    const sCtx = snapped.getContext('2d');
    if (sCtx) {
      sCtx.clearRect(0, 0, snapped.width, snapped.height);
      sCtx.drawImage(work, 0, 0);
    }

    // Stop acoustic mic trigger once snap occurs, while keeping camera video running live!
    stopSnapMic();
    const monoTs = Math.max(prevTsRef.current + 1, Math.round(performance.now()));
    prevTsRef.current = monoTs;
    scanRef.current = tracker.scanFrame(track, monoTs, STAGE_WIDTH, STAGE_HEIGHT, false);
    costumeRef.current = forgeDoctorDoomCostume();
    rendererRef.current?.resetClothInertia();
    lockedRef.current = true;

    sound.shutter();
    sound.startStorm();
    sound.thunder(0.55, -0.4, 0.25);
    setStageSync('dimming');
  }, [setStageSync, stopSnapMic]);

  useEffect(() => {
    handleSnapRef.current = handleSnap;
  }, [handleSnap]);

  const handleReset = useCallback(() => {
    sound.stopAmbient(0.25);
    sound.click();
    stopCamera();
    rendererRef.current?.resetClothInertia();
    setScreenDimOpacity(0);
    setStormFlash(false);
    lockedRef.current = false;
    bodyLockedRef.current = false;
    const stillReady = Boolean(trackerRef.current?.isReady());
    scannerReadyRef.current = stillReady;
    scanRef.current = null;
    setBodyLocked(false);
    setScannerReady(stillReady);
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
    ? 'Camera live · warming AI tracker (Snap ready)'
    : bodyLocked
      ? 'Locked · snap fingers or press Snap'
      : 'Step into frame · snap fingers or press Snap';

  return (
    <main
      className={`doom${showCanvas ? ' is-live' : ''}${stage === 'done' ? ' is-doom' : ''}${
        stage === 'dimming' || stage === 'thunder' || stage === 'revealing' ? ' is-storm' : ''
      }`}
    >
      <div className="doom__aura" aria-hidden="true" />
      <DoomParticles mode={particleMode} />
      <div className="doom__grain" aria-hidden="true" />
      <div
        className={`doom__blackout${stormFlash ? ' is-flash' : ''}`}
        style={{ opacity: screenDimOpacity }}
        aria-hidden="true"
      />

      <video ref={videoRef} className="doom__video" playsInline muted autoPlay aria-hidden="true" />

      <div className={`doom__frame${showCanvas ? ' is-visible' : ''}`}>
        <div className={`doom__stage${showCanvas ? ' is-visible' : ''}`}>
          <canvas
            ref={displayRef}
            className="doom__canvas"
            aria-label="Live body scan and Doctor Doom costume overlay"
          />
          <div className="doom__stage-vignette" aria-hidden="true" />
        </div>

        {stage === 'scanning' ? (
          <div className="doom__hud">
            <div className="doom__scan-head">
              <span className="doom__scan-brand">
                <span className={`doom__dot${bodyLocked ? ' is-locked' : ''}`} aria-hidden="true" />
                Doom Armor Scan · 16:9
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
              >
                <span className="doom__button-label">Snap</span>
              </button>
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
                title="Download 16:9 portrait"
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
                <span className="doom__button-label">Scan Again</span>
              </button>
            </div>
          </>
        ) : null}
      </div>

      {stage === 'landing' || stage === 'requesting' || stage === 'error' ? (
        <section className="doom__hero" aria-label="Convert to Doom">
          <div className="doom__cape-bg" aria-hidden="true" />
          <div className="doom__sigil" aria-hidden="true" />
          {stage === 'landing' ? (
            <button
              type="button"
              className="doom__button doom__button--cam"
              onClick={() => void handleConvertToDoom()}
              aria-label="Open camera and convert to Doctor Doom"
            >
              <span className="doom__cam-icon" aria-hidden="true">
                <Camera size={22} strokeWidth={1.9} />
              </span>
              <span className="doom__button-label">Convert to Doom</span>
            </button>
          ) : null}

          {stage === 'requesting' ? (
            <div className="doom__wait" role="status" aria-live="polite">
              <span className="doom__spinner" aria-hidden="true" />
              <span>Allow camera access to scan your face and body…</span>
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
                <span className="doom__button-label">Convert to Doom</span>
              </button>
            </>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
