import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { CURATED_LOOKS, GARMENT_BY_ID, GARMENTS, INITIAL_LAYER_IDS } from '@/lib/catalog';
import { uid } from '@/lib/utils';
import type {
  ActiveLayer,
  Category,
  Garment,
  LayerSnapshot,
  Pose,
  SavedLook,
  Scene,
  StoredLook,
  TryOnMode,
  UserSettings,
  Zone,
} from '@/types';

const MAX_HISTORY = 50;
const MAX_LOOKS = 12;

export interface AddOutcome {
  status: 'added' | 'exists';
  garment: Garment;
  removed: Garment[];
  conflict?: 'dress' | 'costume' | 'layer' | null;
  replacedLayer: boolean;
}

interface LookSettings extends UserSettings {
  watermark: boolean;
}

interface AppState {
  activeLayers: ActiveLayer[];
  past: LayerSnapshot[];
  future: LayerSnapshot[];
  selectedUid: string | null;
  pose: Pose;
  scene: Scene;
  settings: LookSettings;
  savedLooks: StoredLook[];
  activeCategory: Category;
  highlightedZone: Zone | null;
  hydrated: boolean;

  addGarment: (garmentId: string, color?: string) => AddOutcome;
  removeLayer: (uid: string) => void;
  toggleLayer: (uid: string) => void;
  setLayerColor: (uid: string, color: string) => void;
  reorderLayers: (fromIndex: number, toIndex: number) => void;
  clearLook: () => void;
  resetLook: () => void;
  undo: () => void;
  redo: () => void;
  setPose: (pose: Pose) => void;
  setScene: (scene: Scene) => void;
  setActiveCategory: (category: Category) => void;
  setHighlightedZone: (zone: Zone | null) => void;
  selectLayer: (uid: string | null) => void;
  surpriseLook: () => string;
  saveLook: (payload: {
    resultImage: string;
    score: number;
    mode: TryOnMode;
    createdAt?: number;
    layers?: ActiveLayer[];
  }) => StoredLook;
  deleteLook: (id: string) => void;
  importLooks: (looks: StoredLook[]) => number;
  loadLookLayers: (layers: ActiveLayer[]) => void;
  updateSettings: (settings: Partial<UserSettings>) => void;
  setHydrated: () => void;
}

function layerSeed(id: string, index: number, colorOverride?: string): ActiveLayer | null {
  const garment = GARMENT_BY_ID.get(id);
  if (!garment) return null;
  return {
    uid: `seed_${index}_${id}`,
    garmentId: id,
    color: colorOverride ?? garment.colors[0],
    visible: true,
  };
}

function initialLayers(ids = INITIAL_LAYER_IDS, colors?: string[]): ActiveLayer[] {
  return ids
    .map((id, index) => layerSeed(id, index, colors?.[index]))
    .filter(Boolean)
    .sort((a, b) => {
      const rankA = GARMENT_BY_ID.get((a as ActiveLayer).garmentId)?.layerRank ?? 0;
      const rankB = GARMENT_BY_ID.get((b as ActiveLayer).garmentId)?.layerRank ?? 0;
      return rankA - rankB;
    }) as ActiveLayer[];
}

function snapshot(state: Pick<AppState, 'activeLayers' | 'selectedUid'>): LayerSnapshot {
  return {
    layers: state.activeLayers.map((layer) => ({ ...layer })),
    selectedUid: state.selectedUid ?? undefined,
  };
}

function insertByRank(layers: ActiveLayer[], layer: ActiveLayer): ActiveLayer[] {
  const rank = GARMENT_BY_ID.get(layer.garmentId)?.layerRank ?? 0;
  const next = [...layers];
  const index = next.findIndex(
    (existing) => (GARMENT_BY_ID.get(existing.garmentId)?.layerRank ?? 0) > rank,
  );
  if (index === -1) next.push(layer);
  else next.splice(index, 0, layer);
  return next;
}

function normalizeLayers(layers: ActiveLayer[]): ActiveLayer[] {
  return layers
    .filter((layer) => GARMENT_BY_ID.has(layer.garmentId))
    .map((layer) => ({ ...layer, visible: layer.visible !== false }))
    .slice(0, 40);
}

function replaceWithHistory(
  state: AppState,
  layers: ActiveLayer[],
  selectedUid: string | null = state.selectedUid,
): Partial<AppState> {
  return {
    activeLayers: normalizeLayers(layers),
    selectedUid,
    past: [...state.past.slice(-(MAX_HISTORY - 1)), snapshot(state)],
    future: [],
  };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      activeLayers: initialLayers(),
      past: [],
      future: [],
      selectedUid: null,
      pose: 'front',
      scene: 'studio',
      settings: { sound: true, reduceFlashes: false, watermark: true },
      savedLooks: [],
      activeCategory: 'tops',
      highlightedZone: null,
      hydrated: false,

      addGarment: (garmentId, color) => {
        const state = get();
        const garment = GARMENT_BY_ID.get(garmentId);
        if (!garment) {
          throw new Error(`Unknown garment ${garmentId}`);
        }
        if (state.activeLayers.some((layer) => layer.garmentId === garmentId)) {
          return { status: 'exists', garment, removed: [], replacedLayer: false };
        }

        let layers = [...state.activeLayers];
        const removed: Garment[] = [];
        let conflict: AddOutcome['conflict'] = null;
        let replacedLayer = false;

        const removeBy = (predicate: (garment: Garment) => boolean) => {
          layers = layers.filter((layer) => {
            const existing = GARMENT_BY_ID.get(layer.garmentId);
            if (!existing) return false;
            if (predicate(existing)) {
              removed.push(existing);
              return false;
            }
            return true;
          });
        };

        const existingCostume = layers.some(
          (layer) => GARMENT_BY_ID.get(layer.garmentId)?.category === 'costumes',
        );
        if (existingCostume && garment.category !== 'costumes') {
          removeBy((existing) => existing.category === 'costumes');
          conflict = 'costume';
        }

        if (garment.category === 'costumes') {
          removeBy((existing) => existing.category !== 'accessories');
          conflict = 'costume';
        } else if (garment.category === 'dresses') {
          const hadSeparates = layers.some((layer) => {
            const category = GARMENT_BY_ID.get(layer.garmentId)?.category;
            return category === 'tops' || category === 'bottoms';
          });
          removeBy((existing) => existing.category === 'tops' || existing.category === 'bottoms');
          if (hadSeparates) conflict = 'dress';
        } else if (garment.category === 'tops' || garment.category === 'bottoms') {
          const hadDress = layers.some(
            (layer) => GARMENT_BY_ID.get(layer.garmentId)?.category === 'dresses',
          );
          removeBy((existing) => existing.category === 'dresses');
          if (hadDress) conflict = 'dress';
        }

        if (garment.category !== 'accessories' && garment.category !== 'costumes') {
          const hadSame = layers.some(
            (layer) => GARMENT_BY_ID.get(layer.garmentId)?.category === garment.category,
          );
          removeBy((existing) => existing.category === garment.category);
          if (hadSame) {
            replacedLayer = true;
            conflict = conflict ?? 'layer';
          }
        }

        if (garment.category === 'accessories') {
          if (garment.zone === 'arms' || garment.zone === 'waist' || garment.zone === 'face') {
            const hadOverlap = layers.some((layer) => {
              const existing = GARMENT_BY_ID.get(layer.garmentId);
              return existing?.category === 'accessories' && existing.zone === garment.zone;
            });
            removeBy(
              (existing) =>
                existing.category === 'accessories' && existing.zone === garment.zone,
            );
            if (hadOverlap) {
              replacedLayer = true;
              conflict = conflict ?? 'layer';
            }
          }
        }

        const newLayer: ActiveLayer = {
          uid: uid('layer'),
          garmentId: garment.id,
          color: color ?? garment.colors[0],
          visible: true,
        };
        layers = insertByRank(layers, newLayer);
        set((current) => ({
          ...replaceWithHistory(current, layers, newLayer.uid),
        }));
        return { status: 'added', garment, removed, conflict, replacedLayer };
      },

      removeLayer: (layerUid) => {
        const state = get();
        if (!state.activeLayers.some((layer) => layer.uid === layerUid)) return;
        set(
          replaceWithHistory(
            state,
            state.activeLayers.filter((layer) => layer.uid !== layerUid),
            null,
          ),
        );
      },

      toggleLayer: (layerUid) => {
        const state = get();
        const layers = state.activeLayers.map((layer) =>
          layer.uid === layerUid ? { ...layer, visible: !layer.visible } : layer,
        );
        set(replaceWithHistory(state, layers, layerUid));
      },

      setLayerColor: (layerUid, color) => {
        const state = get();
        const layers = state.activeLayers.map((layer) =>
          layer.uid === layerUid ? { ...layer, color } : layer,
        );
        set(replaceWithHistory(state, layers, layerUid));
      },

      reorderLayers: (fromIndex, toIndex) => {
        const state = get();
        if (
          fromIndex === toIndex ||
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= state.activeLayers.length ||
          toIndex >= state.activeLayers.length
        ) {
          return;
        }
        const layers = [...state.activeLayers];
        const [moved] = layers.splice(fromIndex, 1);
        layers.splice(toIndex, 0, moved);
        set(replaceWithHistory(state, layers));
      },

      clearLook: () => {
        const state = get();
        if (state.activeLayers.length === 0) return;
        set(replaceWithHistory(state, [], null));
      },

      resetLook: () => {
        const state = get();
        set(replaceWithHistory(state, initialLayers(), null));
      },

      undo: () => {
        const state = get();
        const previous = state.past[state.past.length - 1];
        if (!previous) return;
        set({
          activeLayers: previous.layers,
          selectedUid: previous.selectedUid ?? null,
          past: state.past.slice(0, -1),
          future: [snapshot(state), ...state.future].slice(0, MAX_HISTORY),
        });
      },

      redo: () => {
        const state = get();
        const [next, ...rest] = state.future;
        if (!next) return;
        set({
          activeLayers: next.layers,
          selectedUid: next.selectedUid ?? null,
          past: [...state.past, snapshot(state)].slice(-MAX_HISTORY),
          future: rest,
        });
      },

      setPose: (pose) => set({ pose }),
      setScene: (scene) => set({ scene }),
      setActiveCategory: (activeCategory) => set({ activeCategory }),
      setHighlightedZone: (highlightedZone) => set({ highlightedZone }),
      selectLayer: (selectedUid) => set({ selectedUid }),

      surpriseLook: () => {
        const state = get();
        const options = CURATED_LOOKS.filter((look) => look.ids.every((id) => GARMENT_BY_ID.has(id)));
        let pick = options[Math.floor(Math.random() * options.length)];
        if (options.length > 1) {
          const currentKey = state.activeLayers.map((layer) => layer.garmentId).sort().join('|');
          let attempts = 0;
          while (pick.ids.slice().sort().join('|') === currentKey && attempts < 8) {
            pick = options[Math.floor(Math.random() * options.length)];
            attempts += 1;
          }
        }
        const layers = pick.ids
          .map((id, index) => {
            const garment = GARMENT_BY_ID.get(id)!;
            return {
              uid: uid(`surprise_${index}`),
              garmentId: id,
              color: garment.colors[0],
              visible: true,
            } satisfies ActiveLayer;
          })
          .sort(
            (a, b) =>
              (GARMENT_BY_ID.get(a.garmentId)?.layerRank ?? 0) -
              (GARMENT_BY_ID.get(b.garmentId)?.layerRank ?? 0),
          );
        set(replaceWithHistory(state, layers, null));
        return pick.name;
      },

      saveLook: ({ resultImage, score, mode, createdAt = Date.now(), layers }) => {
        const state = get();
        const look: StoredLook = {
          id: uid('look'),
          createdAt,
          layers: (layers ?? state.activeLayers).map((layer) => ({ ...layer })),
          resultImage,
          score,
          mode,
          pose: state.pose,
          scene: state.scene,
        };
        set({ savedLooks: [look, ...state.savedLooks].slice(0, MAX_LOOKS) });
        return look;
      },

      deleteLook: (id) => {
        set((state) => ({ savedLooks: state.savedLooks.filter((look) => look.id !== id) }));
      },

      importLooks: (looks) => {
        const valid = looks
          .filter((look) => look && typeof look.id === 'string' && typeof look.resultImage === 'string')
          .map((look) => ({
            ...look,
            layers: normalizeLayers(Array.isArray(look.layers) ? look.layers : []),
          }));
        if (valid.length === 0) return 0;
        set((state) => {
          const existing = new Set(state.savedLooks.map((look) => look.id));
          const merged = [
            ...valid.filter((look) => !existing.has(look.id)),
            ...state.savedLooks,
          ].slice(0, MAX_LOOKS);
          return { savedLooks: merged };
        });
        return valid.length;
      },

      loadLookLayers: (layers) => {
        const state = get();
        set(replaceWithHistory(state, layers, null));
      },

      updateSettings: (settings) =>
        set((state) => ({ settings: { ...state.settings, ...settings } })),

      setHydrated: () => set({ hydrated: true }),
    }),
    {
      name: 'snapstyle-studio-v1',
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      version: 1,
      partialize: (state) => ({
        activeLayers: state.activeLayers,
        pose: state.pose,
        scene: state.scene,
        savedLooks: state.savedLooks,
        settings: state.settings,
      }),
      merge: (persisted, current) => {
        const value = (persisted ?? {}) as Partial<AppState>;
        return {
          ...current,
          ...value,
          activeLayers: normalizeLayers(value.activeLayers ?? current.activeLayers),
          settings: { ...current.settings, ...(value.settings ?? {}) },
          savedLooks: Array.isArray(value.savedLooks) ? value.savedLooks : [],
          past: [],
          future: [],
          selectedUid: null,
        };
      },
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
      },
    },
  ),
);

export const ALL_GARMENTS = GARMENTS;

export function useGarmentLookup() {
  return (id: string) => GARMENT_BY_ID.get(id);
}

export function getLayerGarment(layer: ActiveLayer) {
  return GARMENT_BY_ID.get(layer.garmentId);
}

export function activeLayerSummary(layers: ActiveLayer[]) {
  return layers
    .map((layer) => GARMENT_BY_ID.get(layer.garmentId))
    .filter(Boolean) as Garment[];
}

export function lookThumbnails(layers: ActiveLayer[]): SavedLook[] {
  return layers.map((layer, index) => ({
    id: String(index),
    createdAt: Date.now(),
    layers: [layer],
    resultImage: '',
    score: 0,
    pose: 'front',
    scene: 'studio',
    mode: 'photoreal',
  }));
}
