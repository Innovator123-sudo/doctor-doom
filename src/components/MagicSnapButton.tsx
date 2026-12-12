'use client';

import { ArrowUpRight, Sparkles } from 'lucide-react';
import { requestMagicSnap } from '@/lib/launchSnap';
import { cn } from '@/lib/utils';

export function MagicSnapButton({
  className,
  compact = false,
  onClick,
  label = 'Magic Snap',
}: {
  className?: string;
  compact?: boolean;
  onClick?: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      className={cn('magic-snap-button', compact && 'magic-snap-button--compact', className)}
      onClick={onClick ?? requestMagicSnap}
    >
      <span className="magic-snap-button__flare" aria-hidden="true" />
      <span className="magic-snap-button__icon" aria-hidden="true">
        <Sparkles size={compact ? 16 : 19} strokeWidth={1.7} />
      </span>
      <span className="magic-snap-button__copy">
        <strong>{label}</strong>
        {!compact ? <small>Dress yourself in the look</small> : null}
      </span>
      <ArrowUpRight size={compact ? 14 : 17} strokeWidth={1.6} className="magic-snap-button__arrow" />
    </button>
  );
}
