'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

let modalCount = 0;

export function Modal({
  open,
  onClose,
  children,
  labelledBy,
  className,
  overlayClassName,
  closeLabel = 'Close dialog',
  hideClose = false,
  closeOnBackdrop = true,
  initialFocusSelector,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  labelledBy?: string;
  className?: string;
  overlayClassName?: string;
  closeLabel?: string;
  hideClose?: boolean;
  closeOnBackdrop?: boolean;
  initialFocusSelector?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    modalCount += 1;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const target = initialFocusSelector
        ? panel.querySelector<HTMLElement>(initialFocusSelector)
        : panel.querySelector<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
          );
      target?.focus();
    }, 80);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      modalCount = Math.max(0, modalCount - 1);
      if (modalCount === 0) document.body.style.overflow = '';
      restoreFocusRef.current?.focus?.();
    };
  }, [open, onClose, initialFocusSelector]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={cn('modal-overlay', overlayClassName)}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
      }}
      data-lenis-prevent
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className={cn('modal-panel', className)}
      >
        {!hideClose ? (
          <button type="button" className="modal-close icon-button" onClick={onClose} aria-label={closeLabel}>
            <X size={18} strokeWidth={1.5} />
          </button>
        ) : null}
        {children}
      </div>
    </div>,
    document.body,
  );
}
