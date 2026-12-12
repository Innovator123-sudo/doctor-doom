'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  ImagePlus,
  Loader2,
  Lock,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SunMedium,
  Upload,
  UserRound,
  Users,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { GarmentThumb } from '@/components/GarmentThumb';
import { LookFigure } from '@/components/LookFigure';
import { SnapshotCard } from '@/components/SnapshotCard';
import { StormCinematic } from '@/components/StormCinematic';
import { MatchRing } from '@/components/ui/MatchRing';
import { Modal } from '@/components/ui/Modal';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { createDemoPortrait } from '@/lib/demoPortrait';
import { scrollToId } from '@/lib/launchSnap';
import { GARMENT_BY_ID } from '@/lib/catalog';
import { calculateMatchScore } from '@/lib/matchScore';
import {
  captureVideoFrame,
  compressImageDataUrl,
  prepareImage,
  validateImageFile,
} from '@/lib/media';
import { sound } from '@/lib/sound';
import { localTryOnProvider } from '@/lib/tryon/localProvider';
import type { TryOnFit, TryOnProgress, TryOnResult } from '@/lib/tryon/types';
import { cn, formatPrice } from '@/lib/utils';
import { useAppStore } from '@/store/useAppStore';
import { useUIStore } from '@/store/useUIStore';
import { toast } from '@/store/useToastStore';
import type { ActiveLayer } from '@/types';

type Stage = 'choose' | 'camera' | 'processing' | 'cinematic' | 'error' | 'result';
type CameraState = 'idle' | 'starting' | 'ready' | 'error';
type SourceKind = 'camera' | 'upload' | 'demo';

interface SnapSource {
  image: string;
  width: number;
  height: number;
  kind: SourceKind;
}

interface SnapResult extends TryOnResult {
  source: SnapSource;
  layers: ActiveLayer[];
  score: number;
  createdAt: number;
  fit: TryOnFit;
}

const DEFAULT_FIT: TryOnFit = { scale: 1, offsetX: 0, offsetY: 0, rotation: 0 };

const MODE_LABEL: Record<SnapResult['mode'], string> = {
  photoreal: 'Photoreal drape',
  stylized: 'Stylized drape',
  tint: 'Silhouette study',
};

function cameraErrorCopy(error: unknown) {
  const name = (error as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was declined. Your browser is protecting the lens — upload a portrait instead and the atelier will take it from there.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found. You can upload a JPG, PNG or WebP portrait, or try the illustrated demo muse.';
  }
  if (name === 'NotReadableError') {
    return 'The camera is busy in another app. Close that app, or upload a portrait instead.';
  }
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'The camera needs a secure (https) page. Upload a portrait instead, or run the atelier locally.';
  }
  return 'The camera could not start. Upload a portrait instead — everything else works the same way.';
}

function errorCopy(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/at least one piece|empty/i.test(message)) {
    return 'The look is empty. Return to the studio, add a piece, and try the snap again.';
  }
  if (/decode|image|portrait/i.test(message)) {
    return 'That portrait could not be read. Try a JPG, PNG or WebP under 15 MB, with normal orientation.';
  }
  if (/worker|compositor|canvas/i.test(message)) {
    return 'The local compositor hit a snag. Try again — or use another portrait. Nothing was uploaded.';
  }
  return 'The atelier could not finish this drape. Try another portrait, or take a fresh snap. Nothing leaves your browser.';
}

export function SnapExperience() {
  const open = useUIStore((state) => state.snapOpen);
  const session = useUIStore((state) => state.snapSession);
  const closeSnap = useUIStore((state) => state.closeSnap);
  const activeLayers = useAppStore((state) => state.activeLayers);
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const saveLook = useAppStore((state) => state.saveLook);
  const reducedMotion = usePrefersReducedMotion();
  const flashSafe = settings.reduceFlashes || reducedMotion;

  const [stage, setStage] = useState<Stage>('choose');
  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [cameraSupported, setCameraSupported] = useState(true);
  const [source, setSource] = useState<SnapSource | null>(null);
  const [result, setResult] = useState<SnapResult | null>(null);
  const [progress, setProgress] = useState<TryOnProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fit, setFit] = useState<TryOnFit>(DEFAULT_FIT);
  const [showAdjust, setShowAdjust] = useState(false);
  const [refitting, setRefitting] = useState(false);
  const [refitProgress, setRefitProgress] = useState<TryOnProgress | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const countdownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownActive = useRef(false);
  const shutterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionRef = useRef(session);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const stopCamera = useCallback(() => {
    stopTracks();
    setCameraState('idle');
    setCountdown(null);
    countdownActive.current = false;
    if (countdownTimer.current) {
      clearTimeout(countdownTimer.current);
      countdownTimer.current = null;
    }
  }, [stopTracks]);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopCamera();
    setStage('choose');
    setSource(null);
    setResult(null);
    setProgress(null);
    setError(null);
    setCameraError(null);
    setFit(DEFAULT_FIT);
    setShowAdjust(false);
    setRefitting(false);
    setRefitProgress(null);
    setSavedId(null);
    setSaving(false);
    if (shutterTimer.current) clearTimeout(shutterTimer.current);
    setShutterFlash(false);
  }, [stopCamera]);

  useEffect(() => {
    setCameraSupported(
      typeof window !== 'undefined' &&
        window.isSecureContext &&
        typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices?.getUserMedia),
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    if (sessionRef.current === session) return;
    sessionRef.current = session;
    reset();
    const warm = window.setTimeout(() => {
      void localTryOnProvider.preload();
    }, 500);
    return () => window.clearTimeout(warm);
  }, [open, reset, session]);

  useEffect(() => {
    return () => {
      stopTracks();
      abortRef.current?.abort();
      if (countdownTimer.current) clearTimeout(countdownTimer.current);
      if (shutterTimer.current) clearTimeout(shutterTimer.current);
    };
  }, [stopTracks]);

  useEffect(() => {
    if (stage !== 'camera' || cameraState !== 'ready' || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    if (video.srcObject !== streamRef.current) video.srcObject = streamRef.current;
    void video.play().catch(() => {
      setCameraError('The camera preview was blocked. Tap the preview or try again.');
    });
  }, [cameraState, stage]);

  const startCamera = async () => {
    stopTracks();
    setStage('camera');
    setCameraError(null);
    setCameraState('starting');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError(
        typeof window !== 'undefined' && !window.isSecureContext
          ? 'The camera needs an https page. Upload a portrait instead.'
          : 'This browser does not expose a camera. Upload a portrait instead — the try-on is identical.',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
      });
      streamRef.current = stream;
      setCameraState('ready');
    } catch (caught) {
      setCameraState('error');
      setCameraError(cameraErrorCopy(caught));
    }
  };

  const beginTryOn = useCallback(
    async (nextSource: SnapSource, nextFit: TryOnFit = DEFAULT_FIT) => {
      const snapshot = activeLayers.map((layer) => ({ ...layer }));
      if (!snapshot.some((layer) => layer.visible)) {
        toast.error('The look is empty', 'Add a piece in the studio before opening the mirror.');
        setStage('choose');
        return;
      }
      const controller = new AbortController();
      abortRef.current?.abort();
      abortRef.current = controller;
      setStage('processing');
      setSource(nextSource);
      setResult(null);
      setSavedId(null);
      setShowAdjust(false);
      setFit(nextFit);
      setError(null);
      setProgress({ progress: 2, stage: 'reading', label: 'Opening the portrait…' });
      sound.duck(500);
      try {
        const outcome = await localTryOnProvider.process(
          {
            image: nextSource.image,
            layers: snapshot,
            fit: nextFit,
            signal: controller.signal,
          },
          (next) => {
            if (!controller.signal.aborted) setProgress(next);
          },
        );
        if (controller.signal.aborted) return;
        const score = calculateMatchScore(snapshot, (id) => GARMENT_BY_ID.get(id)).total;
        setResult({
          ...outcome,
          source: nextSource,
          layers: snapshot,
          score,
          createdAt: Date.now(),
          fit: nextFit,
        });
        setStage('cinematic');
      } catch (caught) {
        if (controller.signal.aborted || (caught as { name?: string })?.name === 'AbortError') return;
        setError(errorCopy(caught));
        setStage('error');
      }
    },
    [activeLayers],
  );

  const refitLook = useCallback(
    async (nextFit: TryOnFit) => {
      if (!result || refitting) return;
      const controller = new AbortController();
      abortRef.current?.abort();
      abortRef.current = controller;
      setRefitting(true);
      setRefitProgress({ progress: 4, stage: 'reading', label: 'Re-reading the frame…' });
      try {
        const outcome = await localTryOnProvider.process(
          {
            image: result.source.image,
            layers: result.layers,
            fit: nextFit,
            signal: controller.signal,
          },
          (next) => {
            if (!controller.signal.aborted) setRefitProgress(next);
          },
        );
        if (controller.signal.aborted) return;
        setResult({
          ...result,
          ...outcome,
          fit: nextFit,
          createdAt: Date.now(),
        });
        setSavedId(null);
        sound.chime();
        toast.success('Re-draped', 'The fit is updated. Save it if this is the one.');
      } catch (caught) {
        if (controller.signal.aborted || (caught as { name?: string })?.name === 'AbortError') return;
        toast.error('Could not re-drape the look', errorCopy(caught));
      } finally {
        setRefitting(false);
        setRefitProgress(null);
      }
    },
    [refitting, result],
  );

  const captureFromCamera = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) {
      setCameraError('The camera preview was not ready. Give it a moment, then try again.');
      return;
    }
    try {
      const { dataUrl } = captureVideoFrame(video);
      sound.shutter();
      setShutterFlash(true);
      if (shutterTimer.current) clearTimeout(shutterTimer.current);
      shutterTimer.current = setTimeout(() => setShutterFlash(false), 240);
      stopCamera();
      const prepared = await prepareImage(dataUrl, 1600);
      const nextSource: SnapSource = {
        image: prepared.dataUrl,
        width: prepared.width,
        height: prepared.height,
        kind: 'camera',
      };
      await beginTryOn(nextSource);
    } catch (caught) {
      setCameraError(errorCopy(caught));
      setCameraState('error');
      setStage('camera');
    }
  }, [beginTryOn, stopCamera]);

  const startCountdown = () => {
    if (countdownActive.current || cameraState !== 'ready') return;
    countdownActive.current = true;
    let value = 3;
    setCountdown(value);
    sound.click();
    const tick = () => {
      value -= 1;
      if (value <= 0) {
        countdownActive.current = false;
        countdownTimer.current = null;
        setCountdown(null);
        void captureFromCamera();
        return;
      }
      setCountdown(value);
      sound.click();
      countdownTimer.current = setTimeout(tick, 900);
    };
    countdownTimer.current = setTimeout(tick, 900);
  };

  const cancelCountdown = () => {
    if (countdownTimer.current) clearTimeout(countdownTimer.current);
    countdownTimer.current = null;
    countdownActive.current = false;
    setCountdown(null);
  };

  const handleFile = async (file: File) => {
    const validation = validateImageFile(file);
    if (validation) {
      toast.error('That portrait won’t open', validation);
      return;
    }
    setStage('processing');
    setProgress({ progress: 2, stage: 'reading', label: 'Developing the portrait…' });
    setError(null);
    try {
      const prepared = await prepareImage(file, 1600);
      const nextSource: SnapSource = {
        image: prepared.dataUrl,
        width: prepared.width,
        height: prepared.height,
        kind: 'upload',
      };
      await beginTryOn(nextSource);
    } catch (caught) {
      setError(errorCopy(caught));
      setStage('error');
    }
  };

  const handleDemo = async () => {
    setStage('processing');
    setProgress({ progress: 3, stage: 'reading', label: 'Illustrating a demo muse…' });
    setError(null);
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 260));
      const dataUrl = createDemoPortrait();
      const prepared = await prepareImage(dataUrl, 1200);
      const nextSource: SnapSource = {
        image: prepared.dataUrl,
        width: prepared.width,
        height: prepared.height,
        kind: 'demo',
      };
      await beginTryOn(nextSource);
    } catch (caught) {
      setError(errorCopy(caught));
      setStage('error');
    }
  };

  const handleClose = () => {
    abortRef.current?.abort();
    stopCamera();
    sound.stopAmbient(0.2);
    closeSnap();
    reset();
  };

  const handleResnap = () => {
    abortRef.current?.abort();
    stopCamera();
    setStage('choose');
    setSource(null);
    setResult(null);
    setError(null);
    setShowAdjust(false);
    setSavedId(null);
    setFit(DEFAULT_FIT);
    setProgress(null);
  };

  const handleTweak = () => {
    handleClose();
    window.setTimeout(() => scrollToId('studio'), 180);
    toast.magic('The look is still on the muse', 'Restyle, add a layer, then return to the mirror.');
  };

  const handleSave = async () => {
    if (!result || savedId || saving) return;
    setSaving(true);
    try {
      let storedImage = result.image;
      try {
        storedImage = await compressImageDataUrl(result.image, 900, 0.82);
      } catch {
        // Keep the full result if the compress pass fails.
      }
      const saved = saveLook({
        resultImage: storedImage,
        score: result.score,
        mode: result.mode,
        layers: result.layers,
        createdAt: result.createdAt,
      });
      setSavedId(saved.id);
      sound.chime();
      toast.magic('Kept in the archive', 'The look is in My Looks. Export it any time before clearing site data.');
    } catch {
      toast.error(
        'The browser is out of room',
        'Remove a saved look or two from My Looks, then save this one again.',
      );
    } finally {
      setSaving(false);
    }
  };

  const onCinematicComplete = useCallback(() => {
    setStage('result');
    setShowAdjust(false);
  }, []);

  const activeVisible = activeLayers.filter((layer) => layer.visible);
  const score = calculateMatchScore(activeLayers, (id) => GARMENT_BY_ID.get(id));
  const modeLabel = result ? MODE_LABEL[result.mode] : '';
  const sourceLabel = source?.kind === 'camera' ? 'Camera frame' : source?.kind === 'demo' ? 'Illustrated demo' : 'Uploaded portrait';

  return (
    <Modal
      open={open}
      onClose={handleClose}
      hideClose
      labelledBy="snap-title"
      className={cn('snap-modal', stage === 'cinematic' && 'snap-modal--cinematic')}
      overlayClassName="modal-overlay--snap"
      closeOnBackdrop={stage !== 'processing' && stage !== 'cinematic'}
    >
      {stage !== 'cinematic' ? (
        <header className="snap-topbar">
          <div className="snap-topbar__brand">
            <span className="snap-topbar__mark" aria-hidden="true">
              <span />
            </span>
            <div>
              <strong>MAGIC SNAP</strong>
              <span>An on-device try-on</span>
            </div>
          </div>
          <ol className="snap-steps" aria-label="Snap progress">
            <li className={cn((stage === 'choose' || stage === 'camera' || stage === 'processing' || stage === 'error') && 'is-active')}>
              <span>01</span> Portrait
            </li>
            <li className={cn(stage === 'result' && 'is-done')}>
              <span>02</span> Storm
            </li>
            <li className={cn(stage === 'result' && 'is-active')}>
              <span>03</span> Keepsake
            </li>
          </ol>
          <div className="snap-topbar__actions">
            <span className="snap-topbar__privacy">
              <Lock size={12} strokeWidth={1.6} />
              Stays local
            </span>
            <button type="button" className="icon-button icon-button--glass" onClick={handleClose} aria-label="Close Magic Snap">
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>
        </header>
      ) : null}

      {stage === 'choose' ? (
        <div className="snap-choose">
          <section className="snap-choose__intro">
            <p className="eyebrow eyebrow--gold">The mirror / Act III</p>
            <h2 id="snap-title">
              Step into
              <br />
              the <em>look.</em>
            </h2>
            <p className="snap-choose__lead">
              Offer a portrait and the atelier will drape the exact pieces from the muse onto you —
              then reveal it through six seconds of storm. No account. No upload. No retouching.
            </p>

            <div className="snap-look-preview">
              <div className="snap-look-preview__stage">
                {activeVisible.length > 0 ? (
                  <LookFigure layers={activeLayers} pose="front" stageLabel={false} />
                ) : (
                  <div className="snap-look-preview__empty">
                    <Sparkles size={20} strokeWidth={1.5} />
                    <p>An empty rail</p>
                  </div>
                )}
              </div>
              <div className="snap-look-preview__copy">
                <div>
                  <span>On the muse</span>
                  <strong>
                    {activeVisible.length} piece{activeVisible.length === 1 ? '' : 's'}
                  </strong>
                </div>
                <MatchRing score={score.total} size={48} />
                <ul>
                  {activeVisible.slice(0, 4).map((layer) => {
                    const garment = GARMENT_BY_ID.get(layer.garmentId);
                    if (!garment) return null;
                    return (
                      <li key={layer.uid}>
                        <span style={{ backgroundColor: layer.color }} />
                        {garment.name}
                      </li>
                    );
                  })}
                  {activeVisible.length > 4 ? <li className="snap-look-preview__more">+{activeVisible.length - 4} more</li> : null}
                </ul>
              </div>
            </div>

            <div className="snap-safety">
              <div>
                <Zap size={15} strokeWidth={1.6} />
                <p>
                  The reveal includes three lightning flashes and a brief blackout. Flash-safe mode
                  removes the hard flashes.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={flashSafe}
                className={cn('switch switch--dark', flashSafe && 'is-on')}
                onClick={() => {
                  if (reducedMotion) {
                    toast.show('Your system prefers reduced motion', {
                      description: 'Flash-safe mode is locked on for this session.',
                    });
                    return;
                  }
                  updateSettings({ reduceFlashes: !settings.reduceFlashes });
                }}
                disabled={reducedMotion}
                title={reducedMotion ? 'Reduced motion is enabled by your system' : 'Toggle flash-safe reveal'}
              >
                <span className="switch__thumb" />
                <span className="sr-only">Flash-safe reveal</span>
              </button>
            </div>
          </section>

          <section className="snap-options" aria-label="Choose a portrait source">
            <div className="snap-options__head">
              <p className="panel-kicker">Step 01 / the portrait</p>
              <h3>How shall we see you?</h3>
            </div>

            <button
              type="button"
              className="snap-option snap-option--camera"
              onClick={startCamera}
            >
              <span className="snap-option__icon">
                <Camera size={22} strokeWidth={1.5} />
              </span>
              <span className="snap-option__copy">
                <strong>Use the camera</strong>
                <small>A three-second countdown, then the storm.</small>
              </span>
              <span className="snap-option__meta">
                {cameraSupported ? 'Best' : 'Upload only'}
                <span className="snap-option__arrow">→</span>
              </span>
            </button>

            <button
              type="button"
              className="snap-option snap-option--upload"
              onClick={() => fileRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files?.[0];
                if (file) void handleFile(file);
              }}
            >
              <span className="snap-option__icon">
                <Upload size={22} strokeWidth={1.5} />
              </span>
              <span className="snap-option__copy">
                <strong>Upload a portrait</strong>
                <small>JPG, PNG or WebP · up to 15 MB · drop it here.</small>
              </span>
              <span className="snap-option__meta">
                <span className="snap-option__arrow">→</span>
              </span>
            </button>

            <button type="button" className="snap-option snap-option--demo" onClick={() => void handleDemo()}>
              <span className="snap-option__icon">
                <ScanFace size={22} strokeWidth={1.5} />
              </span>
              <span className="snap-option__copy">
                <strong>Try the demo muse</strong>
                <small>An illustrated portrait, no camera needed.</small>
              </span>
              <span className="snap-option__meta">
                <span className="snap-option__arrow">→</span>
              </span>
            </button>

            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleFile(file);
                event.target.value = '';
              }}
            />

            <div className="snap-tips">
              <SunMedium size={15} strokeWidth={1.6} />
              <div>
                <strong>For the cleanest drape</strong>
                <p>Face a window. Keep your face and shoulders in frame. Step back from the mirror. One person, if you can.</p>
              </div>
            </div>

            <div className="snap-fallback-note">
              <span className="snap-fallback-note__dot" />
              <p>
                The atelier reads pose and silhouette locally. If the frame is tricky, it gracefully
                falls back to a stylized overlay or a silhouette study — never a broken result.
              </p>
            </div>
          </section>
        </div>
      ) : null}

      {stage === 'camera' ? (
        <div className="snap-camera">
          <div className="snap-camera__head">
            <button
              type="button"
              className="text-link text-link--light"
              onClick={() => {
                stopCamera();
                setStage('choose');
              }}
            >
              <ArrowLeft size={14} strokeWidth={1.6} />
              Back to the mirror
            </button>
            <div>
              <p className="eyebrow eyebrow--gold">The sitting</p>
              <h2 id="snap-title">Face the light.</h2>
              <p>Your camera is only used for this frame. Nothing is recorded, stored or sent.</p>
            </div>
            <span className="snap-camera__badge">
              <Lock size={12} strokeWidth={1.6} />
              Local camera
            </span>
          </div>

          <div className="camera-stage">
            <video ref={videoRef} className="camera-stage__video" playsInline muted autoPlay />
            <div className="camera-stage__guide" aria-hidden="true">
              <span className="camera-stage__oval" />
              <span className="camera-stage__shoulders" />
              <span className="camera-stage__hint">Center your face in the oval</span>
            </div>
            {cameraState === 'starting' || cameraState === 'idle' ? (
              <div className="camera-stage__state">
                <Loader2 size={22} strokeWidth={1.5} className="spin" />
                <p>Waking the camera…</p>
                <span>Allow access in the browser prompt.</span>
              </div>
            ) : null}
            {cameraState === 'error' ? (
              <div className="camera-stage__state camera-stage__state--error">
                <AlertCircle size={22} strokeWidth={1.5} />
                <p>No frame yet.</p>
                <span>{cameraError}</span>
                <div>
                  <button type="button" className="btn btn--gold btn--sm" onClick={() => void startCamera()}>
                    <RotateCcw size={14} strokeWidth={1.6} />
                    Try the camera again
                  </button>
                  <button type="button" className="btn btn--glass btn--sm" onClick={() => fileRef.current?.click()}>
                    <Upload size={14} strokeWidth={1.6} />
                    Upload instead
                  </button>
                </div>
              </div>
            ) : null}
            {countdown !== null ? (
              <div className="camera-countdown" aria-live="assertive">
                <span key={countdown} className="camera-countdown__number">
                  {countdown === 0 ? 'Now' : countdown}
                </span>
                <p>Hold still. Let the light do the rest.</p>
                <button type="button" className="text-link text-link--light" onClick={cancelCountdown}>
                  Cancel
                </button>
              </div>
            ) : null}
            <div className={cn('camera-shutter', shutterFlash && 'is-flashing')} aria-hidden="true" />
          </div>

          <div className="snap-camera__foot">
            <div className="snap-camera__tips">
              <span><UserRound size={14} strokeWidth={1.6} /> One person</span>
              <span><SunMedium size={14} strokeWidth={1.6} /> Face the light</span>
              <span><Users size={14} strokeWidth={1.6} /> Shoulders in frame</span>
            </div>
            <div className="snap-camera__actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={startCountdown}
                disabled={cameraState !== 'ready' || countdown !== null}
              >
                <Camera size={16} strokeWidth={1.6} />
                {countdown !== null ? 'Hold still…' : 'Take the portrait · 3·2·1'}
              </button>
              <button
                type="button"
                className="btn btn--glass"
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={15} strokeWidth={1.6} />
                Upload instead
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleFile(file);
                event.target.value = '';
              }}
            />
          </div>
        </div>
      ) : null}

      {stage === 'processing' ? (
        <div className="snap-processing">
          <div className="snap-processing__frame">
            {source ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={source.image} alt="The portrait being read by the atelier" />
            ) : (
              <div className="snap-processing__placeholder">
                <ImagePlus size={30} strokeWidth={1.2} />
                <span>Preparing the portrait</span>
              </div>
            )}
            <div className="snap-processing__grade" aria-hidden="true" />
            <div className="snap-processing__scan" aria-hidden="true" />
            <div className="snap-processing__frame-meta">
              <span>Reading locally</span>
              <span>{sourceLabel}</span>
            </div>
          </div>

          <div className="snap-processing__copy" aria-live="polite">
            <p className="eyebrow eyebrow--gold">The atelier is working</p>
            <h2 id="snap-title">
              Draping the
              <br />
              <em>look.</em>
            </h2>
            <p className="snap-processing__stage">{progress?.label ?? 'Opening the portrait…'}</p>
            <div className="snap-progress" aria-hidden="true">
              <span style={{ transform: `scaleX(${Math.max(0, Math.min(100, progress?.progress ?? 2)) / 100})` }} />
            </div>
            <div className="snap-processing__meta">
              <span>{progress?.progress ?? 2}%</span>
              <span>Pose · silhouette · drape · light</span>
            </div>
            <div className="snap-processing__privacy">
              <ShieldCheck size={15} strokeWidth={1.6} />
              <p>Everything is happening in this tab. The portrait is never uploaded.</p>
            </div>
            <div className="snap-processing__actions">
              <button
                type="button"
                className="btn btn--glass btn--sm"
                onClick={() => {
                  abortRef.current?.abort();
                  setStage('choose');
                  setProgress(null);
                  setSource(null);
                }}
              >
                <X size={14} strokeWidth={1.6} />
                Cancel the drape
              </button>
              <span>Usually 2–6 seconds</span>
            </div>
          </div>
        </div>
      ) : null}

      {stage === 'error' ? (
        <div className="snap-error">
          <span className="snap-error__icon">
            <AlertCircle size={26} strokeWidth={1.4} />
          </span>
          <p className="eyebrow eyebrow--gold">The drape paused</p>
          <h2 id="snap-title">Not quite. Let’s try that again.</h2>
          <p className="snap-error__message">{error ?? 'Something interrupted the local try-on.'}</p>
          <div className="snap-error__tips">
            <span><SunMedium size={14} strokeWidth={1.6} /> Face a window</span>
            <span><UserRound size={14} strokeWidth={1.6} /> One person in frame</span>
            <span><ScanFace size={14} strokeWidth={1.6} /> Face and shoulders visible</span>
          </div>
          <div className="snap-error__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                if (source) void beginTryOn(source, fit);
                else handleResnap();
              }}
            >
              <RotateCcw size={15} strokeWidth={1.6} />
              Try again
            </button>
            <button type="button" className="btn btn--outline" onClick={handleResnap}>
              Choose another portrait
            </button>
            <button type="button" className="btn btn--glass" onClick={() => fileRef.current?.click()}>
              <Upload size={14} strokeWidth={1.6} />
              Upload
            </button>
          </div>
          {source ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="snap-error__thumb" src={source.image} alt="" aria-hidden="true" />
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleFile(file);
              event.target.value = '';
            }}
          />
        </div>
      ) : null}

      {stage === 'cinematic' && result ? (
        <StormCinematic
          sourceImage={result.source.image}
          resultImage={result.image}
          zones={result.zoneBoxes}
          layers={result.layers}
          flashSafe={flashSafe}
          muted={!settings.sound}
          onToggleMute={() => updateSettings({ sound: !settings.sound })}
          onSkip={onCinematicComplete}
          onComplete={onCinematicComplete}
        />
      ) : null}

      {stage === 'result' && result ? (
        <div className="snap-result">
          <section className="snap-result__card-wrap">
            <div className="snap-result__head">
              <p className="eyebrow eyebrow--gold">The reveal</p>
              <h2 id="snap-title">The look, worn.</h2>
              <p>
                Draped from {result.layers.filter((layer) => layer.visible).length} pieces ·{' '}
                {sourceLabel.toLowerCase()} · {result.processingMs} ms on-device
              </p>
            </div>
            <SnapshotCard
              image={result.image}
              layers={result.layers}
              score={result.score}
              mode={result.mode}
              createdAt={result.createdAt}
              notes={result.notes}
              detection={result.detection}
              saved={Boolean(savedId)}
              onSave={() => void handleSave()}
              onResnap={handleResnap}
              onTweak={handleTweak}
              onAdjust={() => setShowAdjust((value) => !value)}
              className="snapshot-card--result"
            />
          </section>

          <aside className="snap-result__aside">
            <div className="snap-result__verdict">
              <MatchRing score={result.score} size={76} />
              <div>
                <span className="panel-kicker">Atelier verdict</span>
                <strong>{calculateMatchScore(result.layers, (id) => GARMENT_BY_ID.get(id)).label}</strong>
                <p>{modeLabel} · {result.provider}</p>
              </div>
            </div>

            <div className="snap-result__facts">
              <div>
                <span>Person read</span>
                <strong>
                  {result.detection.found
                    ? `${result.detection.numberOfPeople} ${result.detection.numberOfPeople === 1 ? 'person' : 'people'}`
                    : 'No clear person'}
                </strong>
                <small>{Math.round(result.detection.confidence * 100)}% pose confidence</small>
              </div>
              <div>
                <span>Fit mode</span>
                <strong>{MODE_LABEL[result.mode]}</strong>
                <small>{result.mode === 'photoreal' ? 'Soft alpha + luminance blend' : result.mode === 'stylized' ? 'Adjustable overlay' : 'Silhouette tint'}</small>
              </div>
              <div>
                <span>Privacy</span>
                <strong>On device</strong>
                <small>No image left this tab</small>
              </div>
              <div>
                <span>Keepsake</span>
                <strong>{savedId ? 'Saved' : 'Not saved yet'}</strong>
                <small>{savedId ? 'Ready in My Looks' : 'Use “Save look” to keep it'}</small>
              </div>
            </div>

            <div className="snap-result__pieces">
              <div className="snap-result__pieces-head">
                <span>The look</span>
                <strong>{result.layers.length} pieces</strong>
              </div>
              <ul>
                {result.layers.map((layer) => {
                  const garment = GARMENT_BY_ID.get(layer.garmentId);
                  if (!garment) return null;
                  return (
                    <li key={layer.uid}>
                      <span className="snap-result__piece-thumb">
                        <GarmentThumb itemId={layer.garmentId} color={layer.color} />
                      </span>
                      <div>
                        <strong>{garment.name}</strong>
                        <small>{garment.fabric} · {formatPrice(garment.price)}</small>
                      </div>
                      <span className="snap-result__piece-colour" style={{ backgroundColor: layer.color }} />
                    </li>
                  );
                })}
              </ul>
            </div>

            <button
              type="button"
              className={cn('snap-adjust-toggle', showAdjust && 'is-open')}
              onClick={() => setShowAdjust((value) => !value)}
              aria-expanded={showAdjust}
            >
              <SlidersHorizontal size={15} strokeWidth={1.6} />
              Adjust the fit
              <span>{showAdjust ? '−' : '+'}</span>
            </button>

            {showAdjust ? (
              <div className="snap-fit">
                <p>Nudge the drape if the shoulders, hem or centre line need it.</p>
                <label>
                  <span>Scale <em>{fit.scale.toFixed(2)}×</em></span>
                  <input
                    type="range"
                    min="0.8"
                    max="1.2"
                    step="0.01"
                    value={fit.scale}
                    onChange={(event) => setFit((current) => ({ ...current, scale: Number(event.target.value) }))}
                  />
                </label>
                <label>
                  <span>Move across <em>{fit.offsetX.toFixed(3)}</em></span>
                  <input
                    type="range"
                    min="-0.08"
                    max="0.08"
                    step="0.002"
                    value={fit.offsetX}
                    onChange={(event) => setFit((current) => ({ ...current, offsetX: Number(event.target.value) }))}
                  />
                </label>
                <label>
                  <span>Move up / down <em>{fit.offsetY.toFixed(3)}</em></span>
                  <input
                    type="range"
                    min="-0.08"
                    max="0.08"
                    step="0.002"
                    value={fit.offsetY}
                    onChange={(event) => setFit((current) => ({ ...current, offsetY: Number(event.target.value) }))}
                  />
                </label>
                <label>
                  <span>Rotate <em>{fit.rotation.toFixed(0)}°</em></span>
                  <input
                    type="range"
                    min="-8"
                    max="8"
                    step="1"
                    value={fit.rotation}
                    onChange={(event) => setFit((current) => ({ ...current, rotation: Number(event.target.value) }))}
                  />
                </label>
                <div className="snap-fit__actions">
                  <button
                    type="button"
                    className="btn btn--outline btn--sm"
                    onClick={() => void refitLook(fit)}
                    disabled={refitting}
                  >
                    {refitting ? <Loader2 size={14} strokeWidth={1.6} className="spin" /> : <Wand2 size={14} strokeWidth={1.6} />}
                    {refitting ? 'Re-draping…' : 'Re-drape this fit'}
                  </button>
                  <button
                    type="button"
                    className="text-link text-link--light"
                    onClick={() => setFit(DEFAULT_FIT)}
                    disabled={refitting}
                  >
                    <RotateCcw size={13} strokeWidth={1.6} />
                    Reset
                  </button>
                </div>
                {refitting && refitProgress ? (
                  <div className="snap-fit__progress">
                    <div>
                      <span style={{ transform: `scaleX(${refitProgress.progress / 100})` }} />
                    </div>
                    <small>{refitProgress.label}</small>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="snap-result__aside-actions">
              <button type="button" className="btn btn--glass btn--sm" onClick={handleResnap}>
                <Camera size={14} strokeWidth={1.6} />
                Re-snap
              </button>
              <button type="button" className="btn btn--glass btn--sm" onClick={handleTweak}>
                <Wand2 size={14} strokeWidth={1.6} />
                Tweak outfit
              </button>
            </div>

            <div className="snap-result__privacy">
              <Lock size={14} strokeWidth={1.6} />
              <p>
                Downloaded cards keep the watermark setting. Saved looks keep a 900 px copy in this
                browser; the full-resolution card is in the download.
              </p>
            </div>
          </aside>
        </div>
      ) : null}

      {stage === 'choose' || stage === 'camera' || stage === 'error' ? (
        <button
          type="button"
          className="snap-quick-close"
          onClick={handleClose}
          aria-label="Close Magic Snap"
        >
          <X size={16} strokeWidth={1.6} />
        </button>
      ) : null}

      {saving ? (
        <div className="snap-saving" role="status">
          <div className="snap-saving__card">
            <Loader2 size={20} strokeWidth={1.5} className="spin" />
            <p>Pressing the look into the archive…</p>
          </div>
        </div>
      ) : null}

    </Modal>
  );
}
