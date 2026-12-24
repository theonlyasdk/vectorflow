import React, { useEffect, useRef, useState } from 'react';
import { Smile } from 'lucide-react';
import { ColorPickerPopover } from './Controls';
import { EmptyState } from './ui';
import { IconClose, IconSearch } from './Icons';

export interface IconifyDragPayload {
  icon: string;
  size: number;
  color: string;
}

interface IconSvgData {
  body: string;
  width: number;
  height: number;
}

interface IconifyBatchResponse {
  prefix: string;
  width?: number;
  height?: number;
  icons?: Record<string, { body: string; width?: number; height?: number }>;
  aliases?: Record<string, { parent: string; width?: number; height?: number }>;
}

interface CollectionResponse {
  prefix?: string;
  uncategorized?: string[];
  categories?: Record<string, string[]>;
}

const ICON_SETS = [
  { id: 'all', label: 'All Sets', prefix: '' },
  { id: 'lucide', label: 'Lucide', prefix: 'lucide' },
  { id: 'material-symbols', label: 'Material', prefix: 'material-symbols' },
  { id: 'mdi', label: 'MDI', prefix: 'mdi' },
  { id: 'tabler', label: 'Tabler', prefix: 'tabler' },
  { id: 'heroicons', label: 'Heroicons', prefix: 'heroicons' },
];

const SIZE_OPTIONS = [24, 32, 48, 64];
const PAGE_BATCH = 60;

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3,4}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// In-memory caches to avoid redundant API requests and rate limits
const iconSvgCache = new Map<string, IconSvgData>();
const collectionCache = new Map<string, string[]>();

async function fetchIconBatch(iconIds: string[]): Promise<Record<string, IconSvgData>> {
  const missingByPrefix = new Map<string, string[]>();
  const result: Record<string, IconSvgData> = {};

  for (const id of iconIds) {
    const cached = iconSvgCache.get(id);
    if (cached) {
      result[id] = cached;
      continue;
    }
    const [prefix, name] = id.split(':');
    if (!prefix || !name) continue;
    const list = missingByPrefix.get(prefix) || [];
    list.push(name);
    missingByPrefix.set(prefix, list);
  }

  const requests: Promise<void>[] = [];
  for (const [prefix, names] of missingByPrefix.entries()) {
    // Chunk into groups of 60 per request so URLs stay short and fast
    for (let i = 0; i < names.length; i += 60) {
      const chunk = names.slice(i, i + 60);
      const url = `https://api.iconify.design/${encodeURIComponent(prefix)}.json?icons=${chunk.map(encodeURIComponent).join(',')}`;
      requests.push(
        fetch(url)
          .then(async (res) => {
            if (!res.ok) throw new Error(`Iconify batch failed (${res.status})`);
            const data = (await res.json()) as IconifyBatchResponse;
            const defW = data.width || 24;
            const defH = data.height || 24;

            for (const name of chunk) {
              const direct = data.icons?.[name];
              const alias = data.aliases?.[name];
              const resolved = direct || (alias ? data.icons?.[alias.parent] : undefined);
              if (!resolved) continue;
              const entry: IconSvgData = {
                body: resolved.body,
                width: resolved.width || alias?.width || defW,
                height: resolved.height || alias?.height || defH,
              };
              const fullId = `${prefix}:${name}`;
              iconSvgCache.set(fullId, entry);
              result[fullId] = entry;
            }
          })
          .catch(() => {
            // Ignore individual chunk errors so other sets still render
          })
      );
    }
  }

  await Promise.all(requests);
  return result;
}

export async function fetchIconifySvg(icon: string, size: number, color: string): Promise<string> {
  let data = iconSvgCache.get(icon);
  if (!data) {
    const batch = await fetchIconBatch([icon]);
    data = batch[icon];
  }
  if (!data) {
    throw new Error(`Could not load SVG for ${icon}`);
  }
  const coloredBody = data.body.replace(/currentColor/g, color);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${data.width} ${data.height}" fill="none">${coloredBody}</svg>`;
}

async function fetchCollectionIcons(prefix: string): Promise<string[]> {
  const cached = collectionCache.get(prefix);
  if (cached) return cached;

  const res = await fetch(`https://api.iconify.design/collection?prefix=${encodeURIComponent(prefix)}`);
  if (!res.ok) throw new Error(`Failed to load ${prefix} icons (${res.status})`);
  const data = (await res.json()) as CollectionResponse;
  const names = new Set<string>();
  if (Array.isArray(data.uncategorized)) {
    for (const n of data.uncategorized) names.add(`${prefix}:${n}`);
  }
  if (data.categories && typeof data.categories === 'object') {
    for (const list of Object.values(data.categories)) {
      if (Array.isArray(list)) {
        for (const n of list) names.add(`${prefix}:${n}`);
      }
    }
  }
  const list = Array.from(names);
  collectionCache.set(prefix, list);
  return list;
}

export const IconifyModal: React.FC<{
  onInsertIcon: (icon: string, size: number, color: string) => void;
  onClose: () => void;
}> = ({ onInsertIcon, onClose }) => {
  const [query, setQuery] = useState('');
  const [activeSet, setActiveSet] = useState('all');
  const [allIcons, setAllIcons] = useState<string[]>([]);
  const [svgMap, setSvgMap] = useState<Record<string, IconSvgData>>({});
  const [visibleLimit, setVisibleLimit] = useState(PAGE_BATCH);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [iconSize, setIconSize] = useState(32);
  const [iconColor, setIconColor] = useState('#212121');
  const [colorPickerOpen, setColorPickerOpen] = useState(false);

  const colorBtnRef = useRef<HTMLDivElement>(null);

  // Draggable floating window position
  const [pos, setPos] = useState(() => ({
    x: Math.max(24, Math.round(window.innerWidth / 2 - 210)),
    y: 72,
  }));
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (colorPickerOpen) setColorPickerOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, colorPickerOpen]);

  useEffect(() => {
    if (!colorPickerOpen) return;
    const onDown = (e: PointerEvent) => {
      if (colorBtnRef.current && !colorBtnRef.current.contains(e.target as Node)) {
        setColorPickerOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [colorPickerOpen]);

  // 1. Fetch icon ID list when query or activeSet changes
  useEffect(() => {
    const q = query.trim();
    const setInfo = ICON_SETS.find((s) => s.id === activeSet);
    const prefix = setInfo?.prefix || '';

    let cancelled = false;
    setVisibleLimit(PAGE_BATCH);

    const timer = window.setTimeout(
      async () => {
        setLoading(true);
        setError(null);
        try {
          let list: string[] = [];
          if (q) {
            const prefixParam = prefix ? `&prefix=${encodeURIComponent(prefix)}` : '';
            const res = await fetch(
              `https://api.iconify.design/search?query=${encodeURIComponent(q)}&limit=120${prefixParam}`
            );
            if (!res.ok) throw new Error(`Search failed (${res.status})`);
            const data = (await res.json()) as { icons?: string[] };
            list = Array.isArray(data.icons) ? data.icons : [];
          } else if (prefix) {
            list = await fetchCollectionIcons(prefix);
          } else {
            const [lucideList, msList] = await Promise.all([
              fetchCollectionIcons('lucide'),
              fetchCollectionIcons('material-symbols'),
            ]);
            list = [...lucideList.slice(0, 60), ...msList.slice(0, 60)];
          }

          if (cancelled) return;
          setAllIcons(list);

          const initialBatch = list.slice(0, PAGE_BATCH);
          if (initialBatch.length > 0) {
            const batchData = await fetchIconBatch(initialBatch);
            if (!cancelled) {
              setSvgMap((prev) => ({ ...prev, ...batchData }));
            }
          }
        } catch (err) {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Failed to load Iconify icons.');
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      },
      q ? 260 : 0
    );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, activeSet]);

  // 2. Fetch SVG bodies when "Load more" increases visibleLimit
  useEffect(() => {
    const slice = allIcons.slice(0, visibleLimit);
    const missing = slice.filter((id) => !svgMap[id]);
    if (missing.length === 0) return;

    let cancelled = false;
    void fetchIconBatch(missing).then((batchData) => {
      if (!cancelled) {
        setSvgMap((prev) => ({ ...prev, ...batchData }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [visibleLimit, allIcons, svgMap]);

  const startWindowDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragOffsetRef.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
    const onMove = (ev: PointerEvent) => {
      if (!dragOffsetRef.current) return;
      setPos({
        x: Math.max(8, Math.min(window.innerWidth - 360, ev.clientX - dragOffsetRef.current.dx)),
        y: Math.max(8, Math.min(window.innerHeight - 120, ev.clientY - dragOffsetRef.current.dy)),
      });
    };
    const onUp = () => {
      dragOffsetRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const visibleIcons = allIcons.slice(0, visibleLimit);
  const gridColsClass =
    iconSize >= 64 ? 'grid-cols-4' : iconSize >= 48 ? 'grid-cols-5' : 'grid-cols-6';

  // Auto-adjust icon grid background when iconColor has low contrast against the panel
  const isDarkTheme =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const panelRgb: [number, number, number] = isDarkTheme ? [31, 32, 36] : [255, 255, 255];
  const iconRgb = parseHexRgb(iconColor);
  const lowContrast =
    iconRgb !== null &&
    contrastRatio(relativeLuminance(iconRgb), relativeLuminance(panelRgb)) < 3.0;
  const gridSurfaceClass = lowContrast
    ? isDarkTheme
      ? 'bg-[#F3F4F6]'
      : 'bg-[#1C1D21]'
    : '';
  const cellHoverClass = lowContrast
    ? isDarkTheme
      ? 'hover:bg-black/[0.07]'
      : 'hover:bg-white/[0.09]'
    : 'hover:bg-[var(--bg-hover)]';
  const placeholderBgClass = lowContrast
    ? isDarkTheme
      ? 'bg-black/10'
      : 'bg-white/10'
    : 'bg-[var(--bg-surface)] opacity-40';

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed z-40 w-[35rem] max-w-[92vw] h-[43.3333rem] max-h-[82vh] rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] flex flex-col overflow-visible"
    >
      {/* Draggable Title Bar (No icon in titlebar per project rules) */}
      <div
        onPointerDown={startWindowDrag}
        className="flex items-center justify-between h-10 px-3.5 shrink-0 cursor-move select-none bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] rounded-t-[10px]"
      >
        <span className="text-[1rem] font-medium text-[var(--text-primary)]">Iconify Icons</span>
        <button
          type="button"
          onClick={onClose}
          title="Close"
          className="w-6 h-6 rounded-[0.3333em] flex items-center justify-center hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
        >
          <IconClose />
        </button>
      </div>

      {/* Search & Controls */}
      <div className="p-2.5 space-y-2 border-b border-[var(--border-hairline)] shrink-0">
        <div className="flex items-center h-8 px-2.5 rounded-[0.4167em] bg-[var(--bg-input)] border border-transparent focus-within:border-[var(--accent)]">
          <IconSearch className="text-[var(--text-muted)] mr-2 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 200,000+ Iconify icons..."
            className="w-full bg-transparent outline-none text-[0.9583rem] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="inline-flex items-center min-h-[1.167rem] text-[0.875rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] ml-1 [text-box:trim-both_cap_alphabetic]"
            >
              Clear
            </button>
          )}
        </div>

        {/* Icon Set Filter Pills (no bold on active, no background transition) */}
        <div className="flex items-center gap-1 overflow-x-auto panel-scroll pb-0.5">
          {ICON_SETS.map((set) => {
            const active = activeSet === set.id;
            return (
              <button
                key={set.id}
                type="button"
                onClick={() => setActiveSet(set.id)}
                className={`h-6 px-2 rounded-[0.3333em] inline-flex items-center justify-center text-[0.875rem] font-normal whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="[text-box:trim-both_cap_alphabetic]">{set.label}</span>
              </button>
            );
          })}
        </div>

        {/* Size & Color Row */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1">
            <span className="text-[0.875rem] text-[var(--text-muted)] mr-1">Size</span>
            {SIZE_OPTIONS.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setIconSize(sz)}
                className={`h-5 px-1.5 rounded-[0.25em] inline-flex items-center justify-center text-[0.8333rem] font-mono-num ${
                  iconSize === sz
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="[text-box:trim-both_cap_alphabetic]">{sz}</span>
              </button>
            ))}
          </div>

          <div ref={colorBtnRef} className="relative">
            <button
              type="button"
              onClick={() => setColorPickerOpen((v) => !v)}
              className="h-6 px-2 rounded-[0.3333em] bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] flex items-center gap-1.5 text-[0.875rem] text-[var(--text-secondary)]"
            >
              <span
                style={{ backgroundColor: iconColor }}
                className="w-3.5 h-3.5 rounded-[0.25em] border border-[var(--border-strong)] shrink-0"
              />
              <span className="font-mono-num text-[0.8333rem] text-[var(--text-primary)] [text-box:trim-both_cap_alphabetic]">
                {iconColor.toUpperCase()}
              </span>
            </button>
            {colorPickerOpen && (
              <div className="absolute right-0 top-[calc(100%+6px)] z-50">
                <ColorPickerPopover
                  color={iconColor}
                  headerLabel="Icon Color"
                  onChangeColor={setIconColor}
                  onClose={() => setColorPickerOpen(false)}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Borderless Icon Grid (instant hover background, preview scales with iconSize) */}
      <div className={`flex-1 min-h-0 overflow-y-auto panel-scroll p-3 transition-colors duration-150 ${gridSurfaceClass}`}>
        {loading ? (
          <div className="h-full flex items-center justify-center text-[0.9583rem] text-[var(--text-muted)]">
            Loading icons...
          </div>
        ) : error ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="text-[0.9583rem] text-[#DC2626]">{error}</div>
            <div className="text-[0.875rem] text-[var(--text-muted)] mt-1">
              Check your internet connection to browse Iconify.
            </div>
          </div>
        ) : visibleIcons.length === 0 ? (
          <EmptyState
            icon={<Smile size={32} strokeWidth={1.5} />}
            title="No icons found"
            description={
              query
                ? `No icons matched "${query}". Try a different keyword.`
                : 'No icons available in this collection.'
            }
          />
        ) : (
          <>
            <div className={`grid ${gridColsClass} gap-1.5`}>
              {visibleIcons.map((icon) => {
                const svgData = svgMap[icon];
                return (
                  <button
                    key={icon}
                    type="button"
                    draggable
                    title={`${icon} — Drag onto canvas or click to insert`}
                    onDragStart={(e) => {
                      const payload: IconifyDragPayload = {
                        icon,
                        size: iconSize,
                        color: iconColor,
                      };
                      e.dataTransfer.setData('application/x-vecta-iconify', JSON.stringify(payload));
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => onInsertIcon(icon, iconSize, iconColor)}
                    className={`aspect-square rounded-[0.5em] ${cellHoverClass} flex items-center justify-center p-1.5 cursor-grab active:cursor-grabbing`}
                  >
                    {svgData ? (
                      <svg
                        viewBox={`0 0 ${svgData.width} ${svgData.height}`}
                        width={iconSize}
                        height={iconSize}
                        style={{ color: iconColor }}
                        className="max-w-full max-h-full pointer-events-none select-none shrink-0"
                        dangerouslySetInnerHTML={{ __html: svgData.body }}
                      />
                    ) : (
                      <span
                        style={{ width: iconSize, height: iconSize }}
                        className={`rounded-[0.3333em] ${placeholderBgClass}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            {visibleLimit < allIcons.length && (
              <div className="pt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((n) => n + PAGE_BATCH)}
                  className="h-7 px-3 rounded-[0.4167em] inline-flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)] text-[0.9167rem] text-[var(--text-primary)]"
                >
                  <span className="[text-box:trim-both_cap_alphabetic]">
                    Load more ({allIcons.length - visibleLimit} remaining)
                  </span>
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer Hint */}
      <div className="h-7 px-3 flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[0.875rem] text-[var(--text-muted)] shrink-0 rounded-b-[10px]">
        <span>Drag onto canvas or click to insert</span>
        <span className="font-mono-num">
          {visibleIcons.length} / {allIcons.length}
        </span>
      </div>
    </div>
  );
};
