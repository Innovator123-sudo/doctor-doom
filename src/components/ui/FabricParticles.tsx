'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export function FabricParticles({
  className,
  count = 26,
  intense = false,
}: {
  className?: string;
  count?: number;
  intense?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let frame = 0;
    let animation = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    type Particle = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      rotation: number;
      vr: number;
      alpha: number;
      color: string;
      phase: number;
    };

    const colors = ['#FF6B6B', '#C44DFF', '#E8C77B', '#F7F4EF'];
    const particles: Particle[] = [];

    const seed = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles.length = 0;
      const total = reduced ? Math.min(count, 10) : count;
      for (let i = 0; i < total; i += 1) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * (intense ? 0.35 : 0.18),
          vy: -(0.08 + Math.random() * (intense ? 0.35 : 0.2)),
          size: 1.5 + Math.random() * (intense ? 9 : 5),
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.01,
          alpha: 0.12 + Math.random() * (intense ? 0.5 : 0.3),
          color: colors[Math.floor(Math.random() * colors.length)],
          phase: Math.random() * Math.PI * 2,
        });
      }
    };

    const draw = () => {
      context.clearRect(0, 0, width, height);
      particles.forEach((particle) => {
        if (!reduced) {
          particle.x += particle.vx;
          particle.y += particle.vy;
          particle.rotation += particle.vr;
          if (particle.y < -20) particle.y = height + 20;
          if (particle.x < -20) particle.x = width + 20;
          if (particle.x > width + 20) particle.x = -20;
        }
        const wobble = Math.sin(particle.phase + frame * 0.008) * 10;
        context.save();
        context.translate(particle.x + wobble, particle.y);
        context.rotate(particle.rotation);
        context.globalAlpha = particle.alpha;
        context.fillStyle = particle.color;
        context.beginPath();
        context.ellipse(0, 0, particle.size, particle.size * 0.38, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
      });
      frame += 1;
      if (!reduced) animation = window.requestAnimationFrame(draw);
    };

    seed();
    draw();
    const observer = new ResizeObserver(seed);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(animation);
    };
  }, [count, intense]);

  return <canvas ref={canvasRef} className={cn('pointer-events-none absolute inset-0 h-full w-full', className)} aria-hidden="true" />;
}
