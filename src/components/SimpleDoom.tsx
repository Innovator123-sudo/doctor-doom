'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Download, RotateCcw, Sparkles, X } from 'lucide-react';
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
import {
  forgeIronManSuit,
  getLoadedIronManAssets,
  loadIronManAssets,
  type IronManSuit,
} from '@/lib/ironman/ironManCostume';
import { IronManOverlayRenderer, SCAN_PASS_LABELS } from '@/lib/ironman/ironManRenderer';
import { sound } from '@/lib/sound';
import { clamp } from '@/lib/utils';

type Stage =
  | 'landing'
  | 'requesting'
  | 'scanning'
  | 'designing'
  | 'analyzing'
  | 'dimming'
  | 'thunder'
  | 'revealing'
  | 'done'
  | 'error';

const STAGE_WIDTH = 1280;
const STAGE_HEIGHT = 720;
const TRACK_WIDTH = 384;
const TRACK_HEIGHT = 216;

const SCAN_PASS_COUNT = SCAN_PASS_LABELS.length;
const SCAN_PASS_MS = 950;
const ANALYSIS_MS = SCAN_PASS_COUNT * SCAN_PASS_MS;
// How long a person must stay detected before the suit auto-designs onto them.
const PERSON_HOLD_MS = 550;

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
  const ironRendererRef = useRef<IronManOverlayRenderer | null>(null);
  const ironSuitRef = useRef<IronManSuit | null>(null);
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
  const scanPassRef = useRef(0);
  const designProgressRef = useRef(0);
  const snapMicRef = useRef<{
    ctx: AudioContext;
    analyser: AnalyserNode;
    bins: Uint8Array<ArrayBuffer>;
    avgHigh: number;
    prevHigh: number;
  } | null>(null);

  const [stage, setStage] = useState<Stage>('landing');
  const [bodyLocked, setBodyLocked] = useState(false);
  const [scannerReady, setScannerReady] = useState(false);
  const [screenDimOpacity, setScreenDimOpacity] = useState(0);
  const [stormFlash, setStormFlash] = useState(false);
  const [scanPass, setScanPass] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [designProgress, setDesignProgress] = useState(0);
  const [liveSuit, setLiveSuit] = useState<'doom' | 'ironman'>('doom');
  const liveSuitRef = useRef<'doom' | 'ironman'>('doom');
  const personSeenAtRef = useRef<number | null>(null);

  const setStageSync = useCallback((next: Stage) => {
    stageRef.current = next;
    stageStartRef.current = performance.now();
    cueFlagsRef.current.clear();
    scanPassRef.current = 0;
    setScanPass(0);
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
    ironRendererRef.current = new IronManOverlayRenderer();
    resizeStage(true);

    // Load photoreal PBR Iron Man Mark LXXXV assets right away (use zero-circle fallback only while downloading).
    ironSuitRef.current = getLoadedIronManAssets() ?? forgeIronManSuit();
    void loadIronManAssets()
      .then((suit) => {
        ironSuitRef.current = suit;
      })
      .catch(() => {});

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

  // Browsers can suspend the snap-microphone AudioContext created after the
  // permission prompt. Resume it on the next tap/keypress so the acoustic
  // fallback never silently dies.
  useEffect(() => {
    const resumeMic = () => {
      const mic = snapMicRef.current;
      if (mic && mic.ctx.state === 'suspended') {
        void mic.ctx.resume().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', resumeMic, { passive: true });
    window.addEventListener('keydown', resumeMic);
    return () => {
      window.removeEventListener('pointerdown', resumeMic);
      window.removeEventListener('keydown', resumeMic);
    };
  }, []);

  useEffect(() => {
    let raf = 0;

    const tick = (now: number) => {
      const display = displayRef.current;
      const work = workRef.current;
      const track = trackRef.current;
      const snapped = snappedRef.current;
      const tracker = trackerRef.current;
      const renderer = rendererRef.current;
      const ironRenderer = ironRendererRef.current;
      const curStage = stageRef.current;

      if (
        display &&
        work &&
        track &&
        snapped &&
        tracker &&
        renderer &&
        ironRenderer &&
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
            const hasFrame = Boolean(video && video.readyState >= 2 && video.videoWidth > 0);
            if (hasFrame && video) {
              if (wCtx) renderCameraFrame(wCtx, video, bgRef.current ?? document.createElement('canvas'));
              if (tCtx) renderTrackFrame(tCtx, video);
            }

            if ((scannerReadyRef.current || tracker.isReady()) && now - lastMlAtRef.current >= 16) {
              lastMlAtRef.current = now;
              const monoTs = Math.max(prevTsRef.current + 1, Math.round(now));
              prevTsRef.current = monoTs;
              // Pass full 1280×720 `work` canvas to HandLandmarker so small/distant hands
              // yield sharp thumb-tip (4) & middle-finger (12/11) collision detection!
              scanRef.current = tracker.scanFrame(track, monoTs, STAGE_WIDTH, STAGE_HEIGHT, true, work);
            }

            const scan = scanRef.current;
            const suit = ironSuitRef.current;

            if (scan) {
              const locked = scan.personFound;
              if (locked !== bodyLockedRef.current) {
                bodyLockedRef.current = locked;
                setBodyLocked(locked);
              }

              // Clean camera view until a person is detected; then the suit
              // auto-designs onto them over a short forge sweep.
              if (!locked) {
                personSeenAtRef.current = null;
                if (designProgressRef.current !== 0) {
                  designProgressRef.current = 0;
                  setDesignProgress(0);
                }
                dCtx.clearRect(0, 0, display.width, display.height);
                if (hasFrame) dCtx.drawImage(work, 0, 0);
                renderer.drawBodyScanHud(dCtx, scan, elapsed);
              } else {
                const seenAt = personSeenAtRef.current ?? now;
                personSeenAtRef.current = seenAt;
                const held = now - seenAt;
                const target = clamp(held / PERSON_HOLD_MS, 0, 1);
                // Ease the forge sweep so plates materialize rather than pop.
                const eased = target * target * (3 - 2 * target);
                if (Math.abs(eased - designProgressRef.current) > 0.004) {
                  designProgressRef.current = eased;
                  setDesignProgress(eased);
                }

                if (suit && eased > 0.02) {
                  // Sweep-wipe the armour on: draw the suit composite, then erase
                  // a rising band so it reads as nanotech assembling up the body.
                  ironRenderer.drawIronManComposite(dCtx, work, scan, suit, elapsed, false);
                  const wipeY = display.height * (1.15 - eased * 1.3);
                  dCtx.save();
                  dCtx.globalCompositeOperation = 'destination-out';
                  const grad = dCtx.createLinearGradient(0, wipeY, 0, wipeY + 120);
                  grad.addColorStop(0, 'rgba(0,0,0,1)');
                  grad.addColorStop(1, 'rgba(0,0,0,0)');
                  dCtx.fillStyle = grad;
                  dCtx.fillRect(0, 0, display.width, display.height);
                  dCtx.restore();
                  ironRenderer.drawIronManHud(dCtx, scan, elapsed);
                } else {
                  dCtx.clearRect(0, 0, display.width, display.height);
                  if (hasFrame) dCtx.drawImage(work, 0, 0);
                  renderer.drawBodyScanHud(dCtx, scan, elapsed);
                }
              }
            } else {
              dCtx.clearRect(0, 0, display.width, display.height);
              if (hasFrame) dCtx.drawImage(work, 0, 0);
            }

            // Primary trigger: webcam HandLandmarker thumb + middle-finger collision!
            // Starts right after 400ms so camera warm-up never misfires.
            let snapTriggered = Boolean(elapsed > 400 && scan?.handSnapDetected);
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
              const highTransient = highMean - mic.prevHigh;
              mic.prevHigh = mic.prevHigh * 0.55 + highMean * 0.45;
              // Strict backup acoustic snap check so ambient noise never hijacks webcam hand-collision mode
              if (
                highTransient > 0.085 &&
                highMean > Math.max(0.11, mic.avgHigh * 2.2) &&
                highMean > lowMean * 1.15
              ) {
                snapTriggered = true;
              } else {
                mic.avgHigh = mic.avgHigh * 0.92 + highMean * 0.08;
              }
            }

            if (snapTriggered) handleSnapRef.current?.();
          } else if (curStage === 'designing') {
            // Brief hold on the fully-suited Iron Man before the scan passes begin.
            const scan = scanRef.current;
            const suit = ironSuitRef.current;
            if (scan && suit) {
              ironRenderer.drawIronManComposite(dCtx, snapped, scan, suit, elapsed, true);
              ironRenderer.drawIronManHud(dCtx, scan, elapsed);
            } else if (scan) {
              dCtx.clearRect(0, 0, display.width, display.height);
              dCtx.drawImage(snapped, 0, 0);
            }
            if (elapsed >= 700) {
              sound.pop();
              setStageSync('analyzing');
            }
          } else if (curStage === 'analyzing') {
            const scan = scanRef.current;
            const suit = ironSuitRef.current;
            if (scan) {
              const pass = Math.min(SCAN_PASS_COUNT - 1, Math.floor(elapsed / SCAN_PASS_MS));
              const passProgress = clamp((elapsed - pass * SCAN_PASS_MS) / SCAN_PASS_MS, 0, 1);
              if (pass !== scanPassRef.current) {
                scanPassRef.current = pass;
                setScanPass(pass);
                if (pass === SCAN_PASS_COUNT - 1) sound.riser(1.15);
                else sound.pop();
              }

              if (suit) {
                ironRenderer.drawIronManComposite(dCtx, snapped, scan, suit, elapsed, true);
              } else {
                dCtx.clearRect(0, 0, display.width, display.height);
                dCtx.drawImage(snapped, 0, 0);
              }
              ironRenderer.drawScanPass(dCtx, scan, pass, SCAN_PASS_COUNT, passProgress, elapsed);

              if (elapsed >= ANALYSIS_MS) {
                sound.thunder(0.95, -0.35, 0.22);
                sound.thunder(1.18, 0.38, 1.12);
                sound.thunder(1.36, 0.0, 1.96);
                setStageSync('dimming');
              }
            } else if (elapsed >= 1300) {
              setStageSync('dimming');
            }
          } else if (curStage === 'dimming') {
            const p = clamp(elapsed / DIM_MS, 0, 1);
            // Step-by-step whole-screen darkening curve ("black dim by dim")
            const stepDim = p < 0.34 ? 0.42 : p < 0.68 ? 0.76 : 0.96;
            setScreenDimOpacity(stepDim);

            const frozenScan = scanRef.current;
            const ironSuit = ironSuitRef.current;
            if (frozenScan && ironSuit) {
              ironRenderer.drawIronManComposite(dCtx, snapped, frozenScan, ironSuit, elapsed, true);
            } else {
              dCtx.clearRect(0, 0, display.width, display.height);
              dCtx.drawImage(snapped, 0, 0);
            }
            if (frozenScan) {
              renderer.drawDramaticStormAndReveal(dCtx, frozenScan, 'dimming', p);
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
                  if (liveSuitRef.current === 'ironman') {
                    const suit = ironSuitRef.current ?? getLoadedIronManAssets() ?? forgeIronManSuit();
                    ironSuitRef.current = suit;
                    ironRenderer.drawIronManComposite(dCtx, work, scanRef.current, suit, elapsed, false);
                  } else {
                    renderer.drawDoomSuitComposite(dCtx, work, scanRef.current, costume, elapsed, realAssets, false);
                  }
                }
              }
            } else if (scanRef.current) {
              if (liveSuitRef.current === 'ironman') {
                const suit = ironSuitRef.current ?? getLoadedIronManAssets() ?? forgeIronManSuit();
                ironSuitRef.current = suit;
                ironRenderer.drawIronManComposite(dCtx, snapped, scanRef.current, suit, elapsed, true);
              } else {
                renderer.drawDoomSuitComposite(dCtx, snapped, scanRef.current, costume, elapsed, realAssets, true);
              }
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
    scanPassRef.current = 0;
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
            prevHigh: 0.04,
          };
          if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
        } catch {
          stopSnapMic();
        }
      }
      if (!ironSuitRef.current) {
        try {
          ironSuitRef.current = forgeIronManSuit();
        } catch {
          ironSuitRef.current = null;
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
    if (stageRef.current !== 'scanning') return;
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
    if (!ironSuitRef.current) {
      try {
        ironSuitRef.current = forgeIronManSuit();
      } catch {
        ironSuitRef.current = null;
      }
    }
    costumeRef.current = forgeDoctorDoomCostume();
    rendererRef.current?.resetClothInertia();
    ironRendererRef.current?.resetCache();
    lockedRef.current = true;
    scanPassRef.current = 0;
    designProgressRef.current = 1;

    sound.shutter();
    sound.startStorm();
    sound.thunder(0.55, -0.4, 0.25);
    setStageSync('designing');
  }, [setStageSync, stopSnapMic]);

  useEffect(() => {
    handleSnapRef.current = handleSnap;
  }, [handleSnap]);

  // Space / Enter snaps too, so the transformation is never blocked by a
  // missed hand gesture or a mic-less laptop.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (stageRef.current !== 'scanning') return;
      if (event.code !== 'Space' && event.code !== 'Enter') return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      event.preventDefault();
      sound.ensure();
      handleSnapRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleReset = useCallback(() => {
    sound.stopAmbient(0.25);
    sound.click();
    stopCamera();
    rendererRef.current?.resetClothInertia();
    ironRendererRef.current?.resetCache();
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
      : stage === 'scanning' || stage === 'designing' || stage === 'analyzing'
        ? 'working'
        : stage === 'dimming' || stage === 'thunder' || stage === 'revealing'
          ? 'working'
          : 'doom';

  const showCanvas =
    stage === 'scanning' ||
    stage === 'designing' ||
    stage === 'analyzing' ||
    stage === 'dimming' ||
    stage === 'thunder' ||
    stage === 'revealing' ||
    stage === 'done';

  const scanningStatus = !scannerReady
    ? 'Loading body & hand snap model…'
    : !bodyLocked
      ? 'Step into frame · armor auto-fits to your body'
      : 'Join thumb + middle finger to snap & transform';

  return (
    <main
      className={`doom${showCanvas ? ' is-live' : ''}${stage === 'done' ? ' is-doom' : ''}${
        stage === 'dimming' || stage === 'thunder' || stage === 'revealing' ? ' is-storm' : ''
      }${stage === 'scanning' || stage === 'designing' || stage === 'analyzing' ? ' is-ironman' : ''}${
        stage === 'analyzing' ? ' is-analyzing' : ''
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
                {bodyLocked ? 'Forging Mark LXXXV · Fitting' : 'Camera Live · Looking for You'}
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
              {designProgress > 0.02 ? (
                <>
                  <div className={`doom__forge-bar${designProgress > 0.02 ? ' is-active' : ''}`} aria-hidden="true">
                    <span style={{ width: `${Math.round(designProgress * 100)}%` }} />
                  </div>
                  <p className={`doom__scan-state${bodyLocked ? ' is-locked' : ''}`} aria-live="polite">
                    {bodyLocked
                      ? 'Suit fitted · snap to transform'
                      : 'Person detected · designing your Iron Man suit'}
                  </p>
                  <p className="doom__scan-caption">
                    {bodyLocked
                      ? 'TOUCH / JOIN THUMB + MIDDLE FINGER TO TRIGGER'
                      : 'STAY STILL · ARMOR IS FORMING'}
                  </p>
                </>
              ) : (
                <>
                  <p className={`doom__scan-state${bodyLocked ? ' is-locked' : ''}`} aria-live="polite">
                    {scanningStatus}
                  </p>
                  <p className="doom__scan-caption">
                    {bodyLocked ? 'SNAP FINGERS TO TRANSFORM' : 'FACE THE CAMERA · STAY IN FRAME'}
                  </p>
                </>
              )}
            </div>
          </div>
        ) : null}

        {stage === 'analyzing' ? (
          <div className="doom__analyze" role="status" aria-live="polite">
            <div className="doom__scan-head">
              <span className="doom__scan-brand doom__scan-brand--iron">
                <span className="doom__dot is-locked" aria-hidden="true" />
                Stark OS · Body Scan {scanPass + 1}/{SCAN_PASS_COUNT}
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

            <div className="doom__analyze-foot">
              <p className="doom__analyze-label">{SCAN_PASS_LABELS[scanPass]}</p>
              <ol className="doom__analyze-steps">
                {SCAN_PASS_LABELS.map((label, index) => (
                  <li
                    key={label}
                    className={`doom__analyze-step${
                      index === scanPass ? ' is-active' : index < scanPass ? ' is-done' : ''
                    }`}
                  >
                    <span className="doom__analyze-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="doom__analyze-name">{label}</span>
                  </li>
                ))}
              </ol>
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
                className={`doom__button doom__button--suit${liveSuit === 'doom' ? ' is-active' : ''}`}
                onClick={() => {
                  liveSuitRef.current = 'doom';
                  setLiveSuit('doom');
                }}
              >
                <span className="doom__button-label">Doctor Doom</span>
              </button>
              <button
                type="button"
                className={`doom__button doom__button--suit is-iron${liveSuit === 'ironman' ? ' is-active' : ''}`}
                onClick={() => {
                  liveSuitRef.current = 'ironman';
                  setLiveSuit('ironman');
                }}
              >
                <span className="doom__button-label">Iron Man</span>
              </button>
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
            <>
              <button
                type="button"
                className="doom__button doom__button--cam"
                onClick={() => void handleConvertToDoom()}
                aria-label="Open camera and suit up as Iron Man"
              >
                <span className="doom__cam-icon" aria-hidden="true">
                  <Camera size={22} strokeWidth={1.9} />
                </span>
                <span className="doom__button-label">Suit Up as Iron Man</span>
              </button>
              <p className="doom__hero-hint">
                <Sparkles size={13} strokeWidth={1.9} aria-hidden="true" />
                Snap your fingers to reveal Doctor Doom
              </p>
            </>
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
                <span className="doom__button-label">Try Camera Again</span>
              </button>
            </>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
