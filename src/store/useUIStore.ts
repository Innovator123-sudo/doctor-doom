import { create } from 'zustand';

interface UIState {
  snapOpen: boolean;
  snapSession: number;
  howItWorksOpen: boolean;
  settingsOpen: boolean;
  soundHintDismissed: boolean;
  openSnap: () => void;
  closeSnap: () => void;
  openHowItWorks: () => void;
  closeHowItWorks: () => void;
  setSettingsOpen: (open: boolean) => void;
  dismissSoundHint: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  snapOpen: false,
  snapSession: 0,
  howItWorksOpen: false,
  settingsOpen: false,
  soundHintDismissed: false,
  openSnap: () => set((state) => ({ snapOpen: true, snapSession: state.snapSession + 1 })),
  closeSnap: () => set({ snapOpen: false }),
  openHowItWorks: () => set({ howItWorksOpen: true }),
  closeHowItWorks: () => set({ howItWorksOpen: false }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  dismissSoundHint: () => set({ soundHintDismissed: true }),
}));
