'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Download, ImagePlus, RotateCcw } from 'lucide-react';
import { DoomParticles } from '@/components/DoomParticles';
import { createDemoPortrait } from '@/lib/demoPortrait';
import { DoomBodyTracker, type BodyScanFrame } from '@/lib/doom/bodyTracker';
import { forgeDoctorDoomCostume, type ForgedDoomCostume } from '@/lib/doom/costumeForger';
import { DoomOverlayRenderer } from '@/lib/doom/overlayRenderer';
import { prepareImage, validateImageFile } from '@/lib/media';
import { sound } from '@/lib/sound';
import { loadImage } from '@/lib/utils';

type Stage = 'idle' | 'scanning' | 'creating' | 'overlaying' | 'active';
type SourceMode = 'camera' | 'photo';

const STAGE_WIDTH = 480;
const STAGE_HEIGHT = 640;

const STAGE_LABEL: Record<Exclude<Stage, 'idle' | 'active'>, string> = {
  scanning: '01 · Scanning Body',
  creating: '02 · Creating Costume',
  overlaying: '03 · Overlaying Armor',
};

const SCAN_MS = 1650;
const CREATE_MS = 1550;
const OVERLAY_MS = 1350;

function drawCoverMirrored(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  mirror: boolean,
) {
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
  if (mirror) {
    ctx.translate(dstW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dstW, dstH);
  ctx.restore();
}

export function SimpleDoom() {
  const displayRef = useRef<HTMLCanvasElement>(null);
  const workRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const photoImgRef = useRef<HTMLImageElement | null>(null);

  const trackerRef = useRef<DoomBodyTracker | null>(null);
  const rendererRef = useRef<DoomOverlayRenderer | null>(null);
  const costumeRef = useRef<ForgedDoomCostume | null>(null);
  const scanRef = useRef<BodyScanFrame | null>(null);

  const stageRef = useRef<Stage>('idle');
  const stageStartRef = useRef(0);
  const sourceModeRef = useRef<SourceMode>('photo');
  const prevTsRef = useRef(0);
  const lastMlAtRef = useRef(0);
  const forgedChimeRef = useRef(false);
  const overlayChimeRef = useRef(false);
  const staticMlDoneRef = useRef(false);

  const [stage, setStage] = useState<Stage>('idle');
  const [sourceMode, setSourceMode] = useState<SourceMode>('photo');
  const [cameraReady, setCameraReady] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const setStageSync = useCallback((next: Stage) => {
    stageRef.current = next;
    stageStartRef.current = performance.now();
    setStage(next);
  }, []);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
  }, []);

  const loadPhotoUrl = useCallback(async (url: string) => {
    const img = await loadImage(url);
    photoImgRef.current = img;
    scanRef.current = null;
    staticMlDoneRef.current = false;
    trackerRef.current?.resetSmoothing();
  }, []);

  const startCamera = useCallback(async (userTriggered = false) => {
    stopCamera();
    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.isSecureContext
    ) {
      if (userTriggered) {
        setError('Camera requires HTTPS. Tap Photo to upload an image instead.');
      }
      return false;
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
        await video.play().catch(() => undefined);
      }
      setCameraReady(true);
      sourceModeRef.current = 'camera';
      setSourceMode('camera');
      scanRef.current = null;
      trackerRef.current?.resetSmoothing();
      setError('');
      // Pre-warm live tracker models smoothly
      void trackerRef.current?.init('VIDEO');
      return true;
    } catch {
      if (userTriggered) {
        setError('Camera permission was blocked. Tap Photo to upload your picture.');
      }
      return false;
    }
  }, [stopCamera]);

  // Boot tracker, demo fallback portrait, and attempt camera body mirror
  useEffect(() => {
    let active = true;
    const tracker = new DoomBodyTracker();
    const renderer = new DoomOverlayRenderer();
    const work = document.createElement('canvas');
    work.width = STAGE_WIDTH;
    work.height = STAGE_HEIGHT;

    trackerRef.current = tracker;
    rendererRef.current = renderer;
    workRef.current = work;

    const boot = async () => {
      try {
        const demoUrl = createDemoPortrait();
        if (active) await loadPhotoUrl(demoUrl);
      } catch {
        // ignore if demo fallback fails
      }
      if (!active) return;
      await startCamera(false);
      void tracker.init('VIDEO');
    };
    void boot();

    return () => {
      active = false;
      stopCamera();
      tracker.dispose();
    };
  }, [loadPhotoUrl, startCamera, stopCamera]);

  // Continuous 60fps stage render & scan -> create -> overlay state machine loop
  useEffect(() => {
    let raf = 0;

    const tick = (now: number) => {
      const display = displayRef.current;
      const work = workRef.current;
      const tracker = trackerRef.current;
      const renderer = rendererRef.current;
      if (!display || !work || !tracker || !renderer) {
        raf = window.requestAnimationFrame(tick);
        return;
      }

      if (display.width !== STAGE_WIDTH || display.height !== STAGE_HEIGHT) {
        display.width = STAGE_WIDTH;
        display.height = STAGE_HEIGHT;
      }

      const dCtx = display.getContext('2d');
      const wCtx = work.getContext('2d', { willReadFrequently: true });
      if (!dCtx || !wCtx) {
        raf = window.requestAnimationFrame(tick);
        return;
      }

      // 1. Draw current source (mirrored 3:4 camera or uploaded portrait) into work buffer
      const video = videoRef.current;
      const useCam =
        sourceModeRef.current === 'camera' &&
        Boolean(video && video.readyState >= 2 && video.videoWidth > 0);

      if (useCam && video) {
        drawCoverMirrored(
          wCtx,
          video,
          video.videoWidth,
          video.videoHeight,
          STAGE_WIDTH,
          STAGE_HEIGHT,
          true,
        );
      } else if (photoImgRef.current) {
        const img = photoImgRef.current;
        drawCoverMirrored(
          wCtx,
          img,
          img.naturalWidth,
          img.naturalHeight,
          STAGE_WIDTH,
          STAGE_HEIGHT,
          false,
        );
      } else {
        wCtx.fillStyle = '#082617';
        wCtx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
      }

      // Copy raw video/photo to display canvas before applying scan/overlay passes
      dCtx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
      dCtx.drawImage(work, 0, 0);

      const curStage = stageRef.current;
      const elapsed = now - stageStartRef.current;

      // 2. Run MediaPipe body scanner/tracker whenever scanning, creating, overlaying, or active
      const trackMode = useCam ? 'VIDEO' : 'IMAGE';
      const mlReady = tracker.isReady(trackMode);
      if (curStage !== 'idle') {
        const shouldScanCam = useCam && now - lastMlAtRef.current >= 28;
        const needStaticScan = !useCam && (!scanRef.current || (!staticMlDoneRef.current && mlReady));
        if (shouldScanCam || needStaticScan) {
          lastMlAtRef.current = now;
          const monoTs = Math.max(prevTsRef.current + 1, Math.round(now));
          prevTsRef.current = monoTs;
          scanRef.current = tracker.scanFrame(work, monoTs, trackMode);
          if (!useCam && mlReady) staticMlDoneRef.current = true;
        }
      }

      const scan = scanRef.current;

      // 3. Sequential Doctor Doom pipeline rendering
      if (curStage === 'scanning') {
        if (scan) {
          renderer.drawBodyScan(dCtx, scan, elapsed);
        }
        if (elapsed >= SCAN_MS && (mlReady || elapsed >= 3400)) {
          // Synthesize realistic wool/steel/gold costume sprites & transition to Step 2
          costumeRef.current = forgeDoctorDoomCostume();
          if (!forgedChimeRef.current) {
            forgedChimeRef.current = true;
            sound.emberSparkle();
          }
          setStageSync('creating');
          setStatus('Forging Latverian armor & cloak…');
        }
      } else if (curStage === 'creating') {
        const p = Math.min(1, elapsed / CREATE_MS);
        if (scan) {
          renderer.drawCostumeForge(dCtx, scan, p, elapsed);
        }
        if (elapsed >= CREATE_MS) {
          if (!overlayChimeRef.current) {
            overlayChimeRef.current = true;
            sound.whoosh();
          }
          setStageSync('overlaying');
          setStatus('Applying costume overlay…');
        }
      } else if (curStage === 'overlaying') {
        const p = Math.min(1, elapsed / OVERLAY_MS);
        const costume = costumeRef.current ?? forgeDoctorDoomCostume();
        costumeRef.current = costume;
        if (scan) {
          renderer.drawDoomOverlay(dCtx, scan, costume, p, elapsed);
        }
        if (elapsed >= OVERLAY_MS) {
          sound.reveal();
          setStageSync('active');
          setStatus('');
        }
      } else if (curStage === 'active') {
        const costume = costumeRef.current ?? forgeDoctorDoomCostume();
        costumeRef.current = costume;
        if (scan) {
          renderer.drawDoomOverlay(dCtx, scan, costume, 1, elapsed);
        }
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [setStageSync]);

  const onFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      const problem = validateImageFile(file);
      if (problem) {
        setError(problem);
        return;
      }
      setError('');
      setStatus('Preparing portrait…');
      try {
        const prepared = await prepareImage(file, 1500);
        stopCamera();
        sourceModeRef.current = 'photo';
        setSourceMode('photo');
        await loadPhotoUrl(prepared.dataUrl);
        setStageSync('idle');
        setStatus('');
      } catch (caught) {
        setStatus('');
        setError(caught instanceof Error ? caught.message : 'That image could not be read.');
      }
      if (fileRef.current) fileRef.current.value = '';
    },
    [loadPhotoUrl, setStageSync, stopCamera],
  );

  const startDoomTransform = useCallback(async () => {
    const cur = stageRef.current;
    if (cur === 'scanning' || cur === 'creating' || cur === 'overlaying') return;

    setError('');
    forgedChimeRef.current = false;
    overlayChimeRef.current = false;
    sound.pop();
    setStatus('Scanning your body…');
    setStageSync('scanning');

    const tracker = trackerRef.current;
    if (tracker) {
      const mode = sourceModeRef.current === 'camera' && cameraReady ? 'VIDEO' : 'IMAGE';
      await tracker.init(mode);
      if (mode === 'IMAGE') {
        scanRef.current = null;
        staticMlDoneRef.current = false;
      }
    }
  }, [cameraReady, setStageSync]);

  const saveSnapshot = useCallback(() => {
    const canvas = displayRef.current;
    if (!canvas) return;
    sound.shutter();
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/jpeg', 0.94);
    link.download = 'doctor-doom.jpg';
    link.click();
  }, []);

  const resetToScan = useCallback(() => {
    sound.click();
    setStageSync('idle');
    setStatus('');
  }, [setStageSync]);

  const working = stage === 'scanning' || stage === 'creating' || stage === 'overlaying';
  const isDoom = stage === 'active';
  const particleMode = working ? 'working' : isDoom ? 'doom' : 'idle';

  return (
    <main className={`doom${working ? ' is-working' : ''}${isDoom ? ' is-doom' : ''}`}>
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
            onChange={(e) => void onFile(e.target.files?.[0])}
            disabled={working}
          />
          <video ref={videoRef} className="doom__video" playsInline muted autoPlay aria-hidden="true" />

          <div className="doom__portrait">
            <canvas
              ref={displayRef}
              className="doom__canvas"
              aria-label="Live camera body scanner and Doctor Doom costume overlay"
            />

            {working ? (
              <span className="doom__stage-pill" aria-live="polite">
                {STAGE_LABEL[stage]}
              </span>
            ) : null}

            <div className="doom__frame-tools">
              {sourceMode === 'photo' ? (
                <button
                  type="button"
                  className="doom__tool-pill"
                  onClick={() => void startCamera(true)}
                  disabled={working}
                  title="Use live camera"
                >
                  <Camera size={13} strokeWidth={1.8} />
                  <span>Camera</span>
                </button>
              ) : null}
              <label className="doom__tool-pill" htmlFor="doom-photo" title="Upload a photo">
                <ImagePlus size={13} strokeWidth={1.8} />
                <span>Photo</span>
              </label>
            </div>

            {isDoom ? (
              <div className="doom__frame-top-actions">
                <button
                  type="button"
                  className="doom__icon-btn"
                  onClick={resetToScan}
                  aria-label="Reset view"
                  title="Reset"
                >
                  <RotateCcw size={14} strokeWidth={1.9} />
                </button>
                <button
                  type="button"
                  className="doom__icon-btn"
                  onClick={saveSnapshot}
                  aria-label="Download snapshot"
                  title="Save photo"
                >
                  <Download size={14} strokeWidth={1.9} />
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          className="doom__button"
          onClick={() => void startDoomTransform()}
          disabled={working}
          aria-busy={working}
        >
          <span className="doom__button-label">
            {working ? STAGE_LABEL[stage] : 'Turn into Doctor Doom'}
          </span>
        </button>

        {error || status ? (
          <p className="doom__hint" aria-live="polite">
            {error ? <span className="doom__error">{error}</span> : status}
          </p>
        ) : null}
      </section>
    </main>
  );
}
