'use client';

import { useId } from 'react';
import { cn } from '@/lib/utils';

export function MatchRing({
  score,
  size = 56,
  label,
  className,
}: {
  score: number;
  size?: number;
  label?: string;
  className?: string;
}) {
  const gradientId = useId().replace(/:/g, '');
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className={cn('match-ring', className)}
      style={{ width: size, height: size }}
      aria-label={`Match score ${clamped} percent`}
      role="img"
    >
      <svg viewBox="0 0 56 56" width={size} height={size} aria-hidden="true">
        <circle cx="28" cy="28" r={radius} fill="none" stroke="var(--ring-track)" strokeWidth="2.5" />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform="rotate(-90 28 28)"
          className="match-ring__arc"
        />
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#FF6B6B" />
            <stop offset=".55" stopColor="#C44DFF" />
            <stop offset="1" stopColor="#E8C77B" />
          </linearGradient>
        </defs>
      </svg>
      <span className="match-ring__value">{clamped}</span>
      {label ? <span className="match-ring__caption">{label}</span> : null}
    </div>
  );
}
