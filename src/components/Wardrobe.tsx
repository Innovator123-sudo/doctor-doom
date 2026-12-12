'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Footprints,
  Gem,
  Info,
  Layers,
  Plus,
  Ruler,
  Search,
  Shirt,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  Crown,
  X,
  type LucideIcon,
} from 'lucide-react';
import { GarmentThumb } from '@/components/GarmentThumb';
import {
  CATEGORIES,
  GARMENTS,
  GARMENT_BY_ID,
} from '@/lib/catalog';
import { sound } from '@/lib/sound';
import { cn, formatPrice, fuzzyScore } from '@/lib/utils';
import { useAppStore, type AddOutcome } from '@/store/useAppStore';
import { toast } from '@/store/useToastStore';
import type { Category, Garment } from '@/types';

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  shirt: Shirt,
  ruler: Ruler,
  sparkles: Sparkles,
  layers: Layers,
  footprints: Footprints,
  crown: Crown,
  gem: Gem,
  wand: Wand2,
};

type SortKey = 'curated' | 'new' | 'price-asc' | 'price-desc' | 'name';

const SORTS: { id: SortKey; label: string }[] = [
  { id: 'curated', label: 'Curated' },
  { id: 'new', label: 'Newest first' },
  { id: 'price-asc', label: 'Price · low to high' },
  { id: 'price-desc', label: 'Price · high to low' },
  { id: 'name', label: 'A to Z' },
];

function addOutcomeMessage(outcome: AddOutcome) {
  if (outcome.status === 'exists') {
    return {
      title: 'Already on the muse',
      description: `${outcome.garment.name} is already part of this look. Tap its swatch to change the colour.`,
      tone: 'default' as const,
    };
  }
  if (outcome.conflict === 'costume') {
    return {
      title: 'The stage is set',
      description: `${outcome.garment.name} is a complete costume. It cleared the separates and kept the accessories.`,
      tone: 'magic' as const,
    };
  }
  if (outcome.conflict === 'dress') {
    return {
      title: 'A dress takes the line',
      description: `${outcome.garment.name} replaced the ${outcome.removed.length > 0 ? 'previous pieces' : 'separates'}. Undo is one tap away.`,
      tone: 'magic' as const,
    };
  }
  if (outcome.replacedLayer) {
    return {
      title: 'A cleaner line',
      description: `${outcome.garment.name} replaced another ${outcome.garment.category.replace(/s$/, '')} for a stronger silhouette.`,
      tone: 'default' as const,
    };
  }
  return {
    title: 'Added to the look',
    description: `${outcome.garment.name} — ${outcome.garment.fabric}.`,
    tone: 'success' as const,
  };
}

export function Wardrobe({
  onPreview,
  onInspect,
}: {
  onPreview?: (id: string | null) => void;
  onInspect: (id: string) => void;
}) {
  const layers = useAppStore((state) => state.activeLayers);
  const addGarment = useAppStore((state) => state.addGarment);
  const setLayerColor = useAppStore((state) => state.setLayerColor);
  const selectLayer = useAppStore((state) => state.selectLayer);
  const surpriseLook = useAppStore((state) => state.surpriseLook);
  const setActiveCategory = useAppStore((state) => state.setActiveCategory);
  const [category, setCategory] = useState<Category | 'all'>('tops');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('curated');
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [newOnly, setNewOnly] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const results = useMemo(() => {
    const term = query.trim();
    let list = GARMENTS.filter((garment) => category === 'all' || garment.category === category);
    if (trendingOnly) list = list.filter((garment) => garment.trending);
    if (newOnly) list = list.filter((garment) => garment.isNew);

    if (term) {
      const scored = list
        .map((garment) => ({
          garment,
          score: Math.max(
            fuzzyScore(term, garment.name),
            fuzzyScore(term, `${garment.name} ${garment.fabric}`),
            fuzzyScore(term, `${garment.category} ${garment.colorNames.join(' ')} ${garment.description}`),
          ),
        }))
        .filter((entry) => entry.score >= 0)
        .sort((a, b) => b.score - a.score);
      list = scored.map((entry) => entry.garment);
      if (sort === 'price-asc') list = [...list].sort((a, b) => a.price - b.price);
      if (sort === 'price-desc') list = [...list].sort((a, b) => b.price - a.price);
      if (sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
      return list;
    }

    if (sort === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    if (sort === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'new') {
      return [...list].sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)));
    }
    return list;
  }, [category, query, sort, trendingOnly, newOnly]);

  const activeIds = new Set(layers.map((layer) => layer.garmentId));
  const filterActive = Boolean(query || trendingOnly || newOnly || category !== 'tops' || sort !== 'curated');

  const handleAdd = (garment: Garment, color?: string) => {
    const existing = layers.find((layer) => layer.garmentId === garment.id);
    if (existing) {
      if (color) {
        setLayerColor(existing.uid, color);
        sound.click();
        return;
      }
      selectLayer(existing.uid);
      toast.show('Already on the muse', {
        description: `${garment.name} is already part of this look.`,
      });
      return;
    }
    const outcome = addGarment(garment.id, color);
    sound.pop();
    const message = addOutcomeMessage(outcome);
    if (message.tone === 'magic') toast.magic(message.title, message.description);
    else if (message.tone === 'success') toast.success(message.title, message.description);
    else toast.show(message.title, { description: message.description });
  };

  const handleColour = (garment: Garment, color: string) => {
    const existing = layers.find((layer) => layer.garmentId === garment.id);
    if (existing) {
      setLayerColor(existing.uid, color);
      sound.click();
      return;
    }
    const outcome = addGarment(garment.id, color);
    sound.pop();
    const message = addOutcomeMessage(outcome);
    if (message.tone === 'magic') toast.magic(message.title, message.description);
    else if (message.tone === 'success') toast.success(message.title, message.description);
    else toast.show(message.title, { description: message.description });
  };

  const resetFilters = () => {
    setQuery('');
    setTrendingOnly(false);
    setNewOnly(false);
    setSort('curated');
    setCategory('tops');
    setActiveCategory('tops');
  };

  return (
    <aside className="wardrobe panel panel--light" aria-labelledby="wardrobe-title">
      <header className="panel-head">
        <div>
          <p className="panel-kicker">
            <span className="panel-kicker__dot" aria-hidden="true" />
32 pieces / 6 costumes
          </p>
          <h3 id="wardrobe-title" className="panel-title">
            The Wardrobe
          </h3>
        </div>
        <button
          type="button"
          className="surprise-button"
          onClick={() => {
            const name = surpriseLook();
            sound.whoosh();
            toast.magic('Surprise, styled', `“${name}” is now on the muse. Undo if it isn’t your mood.`);
          }}
        >
          <Shuffle size={14} strokeWidth={1.6} />
          Surprise me
        </button>
      </header>

      <div className="wardrobe-search">
        <Search size={16} strokeWidth={1.6} aria-hidden="true" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search silk, armour, a feeling…"
          aria-label="Search the wardrobe"
        />
        {query ? (
          <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
            <X size={14} strokeWidth={1.6} />
          </button>
        ) : (
          <span className="wardrobe-search__hint">⌘ K</span>
        )}
      </div>

      <div className="category-tabs" role="tablist" aria-label="Wardrobe categories">
        <button
          type="button"
          className={cn('category-tab', category === 'all' && 'is-active')}
          aria-selected={category === 'all'}
          role="tab"
          onClick={() => setCategory('all')}
        >
          <Gem size={13} strokeWidth={1.5} aria-hidden="true" />
          All
          <span>{GARMENTS.length}</span>
        </button>
        {CATEGORIES.map((item) => {
          const Icon = CATEGORY_ICONS[item.icon] ?? Sparkles;
          return (
            <button
              key={item.id}
              type="button"
              className={cn('category-tab', category === item.id && 'is-active')}
              aria-selected={category === item.id}
              role="tab"
              onClick={() => {
                setCategory(item.id);
                setActiveCategory(item.id);
              }}
            >
              <Icon size={13} strokeWidth={1.5} aria-hidden="true" />
              {item.short}
            </button>
          );
        })}
      </div>

      <div className="wardrobe-toolbar">
        <div className="filter-pills">
          <button
            type="button"
            className={cn('filter-pill', trendingOnly && 'is-active')}
            aria-pressed={trendingOnly}
            onClick={() => setTrendingOnly((value) => !value)}
          >
            <Sparkles size={12} strokeWidth={1.6} />
            Trending
          </button>
          <button
            type="button"
            className={cn('filter-pill', newOnly && 'is-active')}
            aria-pressed={newOnly}
            onClick={() => setNewOnly((value) => !value)}
          >
            <Plus size={12} strokeWidth={1.7} />
            New in
          </button>
        </div>
        <label className="sort-control">
          <SlidersHorizontal size={13} strokeWidth={1.6} aria-hidden="true" />
          <span className="sr-only">Sort the wardrobe</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
            {SORTS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="wardrobe-results" aria-live="polite">
        <span>
          {results.length} {results.length === 1 ? 'piece' : 'pieces'}
          {query ? ` for “${query}”` : ''}
        </span>
        {filterActive ? (
          <button type="button" onClick={resetFilters}>
            Reset filters
          </button>
        ) : null}
      </div>

      {results.length === 0 ? (
        <div className="wardrobe-empty">
          <span className="wardrobe-empty__icon">
            <Search size={20} strokeWidth={1.4} />
          </span>
          <p>Nothing on this rail.</p>
          <span>Try a broader search — or let the atelier surprise you.</span>
          <button type="button" className="btn btn--outline-dark btn--sm" onClick={resetFilters}>
            Clear the filters
          </button>
        </div>
      ) : (
        <div className="garment-grid">
          {results.map((garment) => {
            const active = activeIds.has(garment.id);
            return (
              <article
                key={garment.id}
                className={cn('garment-card', active && 'is-active')}
                onMouseEnter={() => onPreview?.(garment.id)}
                onMouseLeave={() => onPreview?.(null)}
                onFocus={() => onPreview?.(garment.id)}
                onBlur={() => onPreview?.(null)}
              >
                <div className="garment-card__visual">
                  <button
                    type="button"
                    className="garment-card__art"
                    onClick={() => handleAdd(garment)}
                    aria-label={active ? `Wear ${garment.name} in another colour` : `Wear ${garment.name}`}
                  >
                    <GarmentThumb itemId={garment.id} color={layers.find((layer) => layer.garmentId === garment.id)?.color} />
                    <span className="garment-card__glow" aria-hidden="true" />
                    <span className="garment-card__add">
                      {active ? <Check size={14} strokeWidth={2} /> : <Plus size={14} strokeWidth={2} />}
                      {active ? 'Worn' : 'Wear it'}
                    </span>
                  </button>
                  <div className="garment-card__badges">
                    {garment.trending ? <span className="badge badge--coral">Trending</span> : null}
                    {garment.isNew ? <span className="badge badge--gold">New</span> : null}
                    {garment.category === 'costumes' ? <span className="badge badge--dark">Full look</span> : null}
                  </div>
                  <button
                    type="button"
                    className="garment-card__info"
                    onClick={() => onInspect(garment.id)}
                    aria-label={`See details for ${garment.name}`}
                  >
                    <Info size={13} strokeWidth={1.6} />
                  </button>
                  <div className="garment-card__colours">
                    {garment.colors.map((color, index) => (
                      <button
                        key={color}
                        type="button"
                        className={cn(
                          'colour-dot',
                          layers.find((layer) => layer.garmentId === garment.id)?.color === color && 'is-active',
                        )}
                        style={{ backgroundColor: color }}
                        title={garment.colorNames[index]}
                        aria-label={`Wear ${garment.name} in ${garment.colorNames[index]}`}
                        onClick={() => handleColour(garment, color)}
                      />
                    ))}
                  </div>
                </div>
                <div className="garment-card__meta">
                  <div>
                    <button type="button" className="garment-card__name" onClick={() => onInspect(garment.id)}>
                      {garment.name}
                    </button>
                    <span className="garment-card__fabric">{garment.fabric}</span>
                  </div>
                  <span className="garment-card__price">{formatPrice(garment.price)}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </aside>
  );
}

export function countWardrobeByCategory() {
  return CATEGORIES.map((category) => ({
    ...category,
    count: GARMENTS.filter((garment) => garment.category === category.id).length,
  }));
}

export function garmentFromId(id: string) {
  return GARMENT_BY_ID.get(id);
}
