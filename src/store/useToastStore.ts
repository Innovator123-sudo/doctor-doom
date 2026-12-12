import { create } from 'zustand';
import { uid } from '@/lib/utils';
import type { ToastItem, ToastTone } from '@/types';

interface ToastState {
  toasts: ToastItem[];
  add: (toast: Omit<ToastItem, 'id'> & { tone?: ToastTone }) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  add: (toast) => {
    const id = uid('toast');
    const item: ToastItem = {
      id,
      title: toast.title,
      description: toast.description,
      tone: toast.tone ?? 'default',
      action: toast.action,
      duration: toast.duration ?? 4200,
    };
    set((state) => ({ toasts: [...state.toasts.slice(-3), item] }));
    const timer = setTimeout(() => {
      get().dismiss(id);
    }, item.duration);
    timers.set(id, timer);
    return id;
  },
  dismiss: (id) => {
    const timer = timers.get(id);
    if (timer) clearTimeout(timer);
    timers.delete(id);
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },
  clear: () => {
    timers.forEach((timer) => clearTimeout(timer));
    timers.clear();
    set({ toasts: [] });
  },
}));

export const toast = {
  show: (
    title: string,
    options?: { description?: string; tone?: ToastTone; action?: ToastItem['action']; duration?: number },
  ) =>
    useToastStore.getState().add({
      title,
      description: options?.description,
      tone: options?.tone ?? 'default',
      action: options?.action,
      duration: options?.duration,
    }),
  success: (title: string, description?: string) =>
    useToastStore.getState().add({ title, description, tone: 'success' }),
  error: (title: string, description?: string) =>
    useToastStore.getState().add({ title, description, tone: 'error' }),
  magic: (title: string, description?: string, duration = 5000) =>
    useToastStore.getState().add({ title, description, tone: 'magic', duration }),
  action: (
    title: string,
    description: string,
    label: string,
    onClick: () => void,
    tone: ToastTone = 'default',
  ) =>
    useToastStore.getState().add({
      title,
      description,
      action: { label, onClick },
      tone,
      duration: 6000,
    }),
};
