'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export type DoomParticleMode = 'landing' | 'idle' | 'working' | 'doom';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  alpha: number;
  color: string;
  glow: string;
  phase: number;
  kind: 'orb' | 'rune' | 'spark';
  centered: boolean;
}

const DOOM_PALETTE = [
  { color: '#45ff96', glow: 'rgba(69, 255, 150, 0.78)' },
  { color: '#27d172', glow: 'rgba(39, 209, 114, 0.7)' },
  { color: '#8affbd', glow: 'rgba(138, 255, 189, 0.72)' },
  { color: '#e8c77b', glow: 'rgba(232, 199, 123, 0.72)' },
  { color: '#f5dc93', glow: 'rgba(245, 220, 147, 0.64)' },
  { color: '#cfd9de', glow: 'rgba(207, 217, 222, 0.5)' },
];

export function DoomParticles({
  mode = 'landing',
  className,
}: {
  mode?: DoomParticleMode;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modeRef = useRef<DoomParticleMode>(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let raf = 0;
    let tick = 0;
    let speedFactor = 1;

    const particles: Particle[] = [];

    const makeParticle = (randomY = true, forceCenter = false): Particle => {
      const entry = DOOM_PALETTE[Math.floor(Math.random() * DOOM_PALETTE.length)];
      const roll = Math.random();
      const kind: Particle['kind'] = roll < 0.54 ? 'orb' : roll < 0.84 ? 'rune' : 'spark';
      const centered = forceCenter || Math.random() < 0.52;
      const spreadX = Math.min(width * 0.42, 260);
      const spreadY = Math.min(height * 0.36, 220);

      const x = centered
        ? width * 0.5 + (Math.random() - 0.5) * 2 * spreadX * Math.random()
        : Math.random() * width;
      const y = centered
        ? randomY
          ? height * 0.5 + (Math.random() - 0.5) * 2 * spreadY * Math.random()
          : height * 0.5 + spreadY * (0.45 + Math.random() * 0.6)
        : randomY
          ? Math.random() * height
          : height + 20 + Math.random() * 40;

      return {
        x,
        y,
        vx: (Math.random() - 0.5) * (kind === 'spark' ? 0.65 : 0.34),
        vy: -(kind === 'spark' ? 0.5 + Math.random() * 0.88 : 0.22 + Math.random() * 0.52),
        size:
          kind === 'orb'
            ? 2.2 + Math.random() * 4.5
            : kind === 'rune'
              ? 2.6 + Math.random() * 4.6
              : 1.6 + Math.random() * 2.8,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.024,
        alpha: 0.3 + Math.random() * 0.62,
        color: entry.color,
        glow: entry.glow,
        phase: Math.random() * Math.PI * 2,
        kind,
        centered,
      };
    };

    const seed = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isCompact = width < 640;
      const targetCount = reduced ? 20 : isCompact ? 50 : 78;
      particles.length = 0;
      for (let i = 0; i < targetCount; i += 1) {
        particles.push(makeParticle(true, i < targetCount * 0.45));
      }
    };

    const drawDiamond = (p: Particle) => {
      const s = p.size;
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.45);
      ctx.lineTo(s * 0.55, 0);
      ctx.lineTo(0, s * 1.45);
      ctx.lineTo(-s * 0.55, 0);
      ctx.closePath();
      ctx.fill();
    };

    const render = () => {
      const activeMode = modeRef.current;
      const targetSpeed = activeMode === 'working' ? 2.4 : activeMode === 'doom' ? 1.4 : 1;
      speedFactor += (targetSpeed - speedFactor) * 0.06;

      ctx.clearRect(0, 0, width, height);

      // Luminous Doctor Doom energy core in the middle
      const pulse = 0.5 + 0.5 * Math.sin(tick * 0.032);
      const radius = Math.min(width, height) * (activeMode === 'landing' ? 0.42 : 0.48);
      const cx = width * 0.5;
      const cy = height * 0.5;
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      halo.addColorStop(0, `rgba(69, 255, 150, ${0.15 + pulse * 0.08})`);
      halo.addColorStop(0.5, 'rgba(30, 155, 88, 0.08)');
      halo.addColorStop(0.75, 'rgba(232, 199, 123, 0.04)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (!reduced) {
          const swirl = Math.sin(p.phase + tick * 0.018) * (activeMode === 'working' ? 0.52 : 0.25);
          // Gently pull centered particles softly around the screen middle
          const pullX = p.centered ? (cx - p.x) * 0.0012 : 0;
          p.x += (p.vx + swirl) * speedFactor + pullX;
          p.y += p.vy * speedFactor;
          p.rotation += p.vr * speedFactor;

          if (p.centered && p.y < cy - Math.min(height * 0.42, 260)) {
            particles[i] = makeParticle(false, true);
            continue;
          }
          if (p.y < -28) {
            particles[i] = makeParticle(false, false);
            continue;
          }
          if (p.x < -28) p.x = width + 24;
          if (p.x > width + 28) p.x = -24;
        }

        const flicker = 0.72 + 0.28 * Math.sin(p.phase + tick * 0.045);
        const alpha = Math.min(1, p.alpha * flicker * (activeMode === 'working' ? 1.2 : 1));

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = alpha;

        if (p.kind === 'orb') {
          const glowRadius = p.size * 3.1;
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowRadius);
          grad.addColorStop(0, p.color);
          grad.addColorStop(0.35, p.glow);
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'rune') {
          ctx.shadowColor = p.glow;
          ctx.shadowBlur = 10;
          ctx.fillStyle = p.color;
          drawDiamond(p);
        } else {
          ctx.strokeStyle = p.color;
          ctx.shadowColor = p.glow;
          ctx.shadowBlur = 8;
          ctx.lineWidth = Math.max(1, p.size * 0.52);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 2.1);
          ctx.lineTo(0, p.size * 2.1);
          ctx.stroke();
        }

        ctx.restore();
      }

      ctx.restore();
      tick += 1;

      if (!reduced) {
        raf = window.requestAnimationFrame(render);
      }
    };

    seed();
    render();
    const observer = new ResizeObserver(seed);
    observer.observe(canvas);

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={canvasRef} className={cn('doom__particles', className)} aria-hidden="true" />;
}
