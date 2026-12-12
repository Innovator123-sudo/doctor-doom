'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export type DoomParticleMode = 'idle' | 'working' | 'doom';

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
}

const DOOM_PALETTE = [
  { color: '#45ff96', glow: 'rgba(69, 255, 150, 0.72)' },
  { color: '#27d172', glow: 'rgba(39, 209, 114, 0.65)' },
  { color: '#8affbd', glow: 'rgba(138, 255, 189, 0.68)' },
  { color: '#e8c77b', glow: 'rgba(232, 199, 123, 0.7)' },
  { color: '#f5dc93', glow: 'rgba(245, 220, 147, 0.62)' },
  { color: '#cfd9de', glow: 'rgba(207, 217, 222, 0.5)' },
];

export function DoomParticles({
  mode = 'idle',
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

    const makeParticle = (randomY = true): Particle => {
      const entry = DOOM_PALETTE[Math.floor(Math.random() * DOOM_PALETTE.length)];
      const roll = Math.random();
      const kind: Particle['kind'] = roll < 0.56 ? 'orb' : roll < 0.84 ? 'rune' : 'spark';
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : height + 18 + Math.random() * 40,
        vx: (Math.random() - 0.5) * (kind === 'spark' ? 0.65 : 0.34),
        vy: -(kind === 'spark' ? 0.55 + Math.random() * 0.95 : 0.22 + Math.random() * 0.55),
        size:
          kind === 'orb'
            ? 2.2 + Math.random() * 4.4
            : kind === 'rune'
              ? 2.5 + Math.random() * 4.5
              : 1.6 + Math.random() * 2.8,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.025,
        alpha: 0.28 + Math.random() * 0.6,
        color: entry.color,
        glow: entry.glow,
        phase: Math.random() * Math.PI * 2,
        kind,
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
      const targetCount = reduced ? 18 : isCompact ? 42 : 68;
      particles.length = 0;
      for (let i = 0; i < targetCount; i += 1) {
        particles.push(makeParticle(true));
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
      const targetSpeed = activeMode === 'working' ? 2.65 : activeMode === 'doom' ? 1.45 : 1;
      speedFactor += (targetSpeed - speedFactor) * 0.06;

      ctx.clearRect(0, 0, width, height);

      // Soft central Latverian arcane halo
      if (activeMode !== 'idle') {
        const pulse = 0.5 + 0.5 * Math.sin(tick * 0.04);
        const radius = Math.min(width, height) * (activeMode === 'working' ? 0.52 : 0.44);
        const cx = width * 0.5;
        const cy = height * 0.46;
        const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        halo.addColorStop(
          0,
          activeMode === 'working'
            ? `rgba(69, 255, 150, ${0.14 + pulse * 0.1})`
            : `rgba(69, 255, 150, ${0.09 + pulse * 0.05})`,
        );
        halo.addColorStop(0.55, 'rgba(232, 199, 123, 0.04)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (!reduced) {
          const swirl = Math.sin(p.phase + tick * 0.016) * (activeMode === 'working' ? 0.55 : 0.22);
          p.x += (p.vx + swirl) * speedFactor;
          p.y += p.vy * speedFactor;
          p.rotation += p.vr * speedFactor;

          if (p.y < -28) {
            particles[i] = makeParticle(false);
            continue;
          }
          if (p.x < -28) p.x = width + 24;
          if (p.x > width + 28) p.x = -24;
        }

        const flicker = 0.72 + 0.28 * Math.sin(p.phase + tick * 0.045);
        const alpha = Math.min(1, p.alpha * flicker * (activeMode === 'working' ? 1.25 : 1));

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
