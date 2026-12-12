'use client';

import { AlertCircle, Check, Info, Sparkles, X } from 'lucide-react';
import { useToastStore } from '@/store/useToastStore';

const icons = {
  default: Info,
  success: Check,
  error: AlertCircle,
  magic: Sparkles,
};

export function ToastViewport() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <div className="toast-viewport" role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => {
        const Icon = icons[toast.tone] ?? Info;
        return (
          <div key={toast.id} className={`toast toast--${toast.tone}`}>
            <div className="toast__icon" aria-hidden="true">
              <Icon size={16} strokeWidth={1.6} />
            </div>
            <div className="toast__body">
              <p className="toast__title">{toast.title}</p>
              {toast.description ? <p className="toast__description">{toast.description}</p> : null}
              {toast.action ? (
                <button
                  type="button"
                  className="toast__action"
                  onClick={() => {
                    toast.action?.onClick();
                    dismiss(toast.id);
                  }}
                >
                  {toast.action.label}
                </button>
              ) : null}
            </div>
            <button
              type="button"
              className="toast__close"
              aria-label="Dismiss notification"
              onClick={() => dismiss(toast.id)}
            >
              <X size={14} strokeWidth={1.5} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
