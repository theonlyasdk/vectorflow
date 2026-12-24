import React, { useEffect, useMemo, useState } from 'react';
import { FONT_FAMILIES } from '../engine/editorConstants';
import { DesignStore } from '../engine/store';
import { SceneNode } from '../engine/types';
import { CustomCheckbox, CustomSelect, SlidingSegmentedControl } from './Controls';
import { Button, IconButton, PanelDivider } from './ui';
import { IconClose } from './Icons';

interface FindReplaceModalProps {
  store: DesignStore;
  version: number;
  onClose: () => void;
}

type SearchMode = 'text' | 'font' | 'color';
type SearchScope = 'page' | 'doc';

export const FindReplaceModal: React.FC<FindReplaceModalProps> = ({
  store,
  version,
  onClose,
}) => {
  const [mode, setMode] = useState<SearchMode>('text');
  const [scope, setScope] = useState<SearchScope>('page');
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);

  const [findFont, setFindFont] = useState('IBM Plex Sans');
  const [replaceFont, setReplaceFont] = useState('IBM Plex Sans');

  const [findColor, setFindColor] = useState('#0B63F6');
  const [replaceColor, setReplaceColor] = useState('#0B63F6');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const targetPages = useMemo(() => {
    void version;
    const doc = store.state.doc;
    return scope === 'doc' ? doc.pages : [store.getActivePage()];
  }, [store, scope, version]);

  // Discover fonts & hex colors present in scope
  const { docFonts, docColors } = useMemo(() => {
    const fonts = new Set<string>(FONT_FAMILIES.map((f) => f.value));
    const colors = new Set<string>();
    for (const pg of targetPages) {
      for (const n of Object.values(pg.nodes)) {
        if (n.fontFamily) fonts.add(n.fontFamily);
        for (const f of n.fills) {
          if (f.color && f.color.startsWith('#')) colors.add(f.color.toUpperCase());
        }
        for (const s of n.strokes) {
          if (s.color && s.color.startsWith('#')) colors.add(s.color.toUpperCase());
        }
        if (n.textColor && n.textColor.startsWith('#')) colors.add(n.textColor.toUpperCase());
      }
    }
    return {
      docFonts: Array.from(fonts),
      docColors: Array.from(colors),
    };
  }, [targetPages]);

  const matches = useMemo(() => {
    const out: Array<{ pageId: string; pageName: string; node: SceneNode; detail: string }> = [];
    const normFindColor = findColor.trim().toUpperCase();
    const q = findText;

    for (const pg of targetPages) {
      for (const n of Object.values(pg.nodes)) {
        if (mode === 'text') {
          const text = n.text || '';
          if (!q) {
            if (text.trim()) out.push({ pageId: pg.id, pageName: pg.name, node: n, detail: text });
          } else {
            const hay = caseSensitive ? text : text.toLowerCase();
            const needle = caseSensitive ? q : q.toLowerCase();
            if (hay.includes(needle)) {
              out.push({ pageId: pg.id, pageName: pg.name, node: n, detail: text });
            }
          }
        } else if (mode === 'font') {
          if (n.text !== undefined || n.type === 'text') {
            const fam = n.fontFamily || 'IBM Plex Sans';
            if (fam === findFont) {
              out.push({
                pageId: pg.id,
                pageName: pg.name,
                node: n,
                detail: `${fam} · ${n.text || n.name}`,
              });
            }
          }
        } else {
          const hasFill = n.fills.some((f) => f.color?.toUpperCase() === normFindColor);
          const hasStroke = n.strokes.some((s) => s.color?.toUpperCase() === normFindColor);
          const hasTxt = n.textColor?.toUpperCase() === normFindColor;
          if (hasFill || hasStroke || hasTxt) {
            const kinds = [hasFill && 'Fill', hasStroke && 'Stroke', hasTxt && 'Text']
              .filter(Boolean)
              .join(', ');
            out.push({ pageId: pg.id, pageName: pg.name, node: n, detail: `${kinds} · ${normFindColor}` });
          }
        }
      }
    }
    return out;
  }, [targetPages, mode, findText, caseSensitive, findFont, findColor]);

  const selectMatch = (pageId: string, nodeId: string) => {
    if (store.getActivePage().id !== pageId) {
      store.switchPage(pageId);
    }
    store.setSelection([nodeId]);
    const pg = store.getActivePage();
    const n = pg.nodes[nodeId];
    if (n) {
      store.zoomToBounds(
        { x: n.x - 40, y: n.y - 40, width: n.width + 80, height: n.height + 80 },
        window.innerWidth * 0.55,
        window.innerHeight * 0.6
      );
    }
  };

  const replaceAll = () => {
    if (matches.length === 0) return;
    let updatedCount = 0;

    if (mode === 'text') {
      if (!findText) return;
      const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
      store.mutateDoc((doc) => {
        const pgs = scope === 'doc' ? doc.pages : [doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0]];
        for (const pg of pgs) {
          for (const n of Object.values(pg.nodes)) {
            if (!n.text) continue;
            const next = n.text.replace(regex, replaceText);
            if (next !== n.text) {
              n.text = next;
              updatedCount++;
            }
          }
        }
      });
      setStatusMessage(`Replaced text in ${updatedCount} ${updatedCount === 1 ? 'layer' : 'layers'}.`);
    } else if (mode === 'font') {
      store.mutateDoc((doc) => {
        const pgs = scope === 'doc' ? doc.pages : [doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0]];
        for (const pg of pgs) {
          for (const n of Object.values(pg.nodes)) {
            if (n.text === undefined && n.type !== 'text') continue;
            const fam = n.fontFamily || 'IBM Plex Sans';
            if (fam === findFont) {
              n.fontFamily = replaceFont;
              updatedCount++;
            }
          }
        }
      });
      setStatusMessage(`Updated font in ${updatedCount} ${updatedCount === 1 ? 'layer' : 'layers'}.`);
    } else {
      const fromHex = findColor.trim().toUpperCase();
      const toHex = replaceColor.trim().toUpperCase();
      if (!/^#[0-9A-F]{6}$/.test(fromHex) || !/^#[0-9A-F]{6}$/.test(toHex)) {
        setStatusMessage('Enter valid 6-digit hex colors.');
        return;
      }
      store.mutateDoc((doc) => {
        const pgs = scope === 'doc' ? doc.pages : [doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0]];
        for (const pg of pgs) {
          for (const n of Object.values(pg.nodes)) {
            let changed = false;
            n.fills.forEach((f) => {
              if (f.color?.toUpperCase() === fromHex) {
                f.color = toHex;
                f.colorStyleId = null;
                changed = true;
              }
            });
            n.strokes.forEach((s) => {
              if (s.color?.toUpperCase() === fromHex) {
                s.color = toHex;
                s.colorStyleId = null;
                changed = true;
              }
            });
            if (n.textColor?.toUpperCase() === fromHex) {
              n.textColor = toHex;
              changed = true;
            }
            if (changed) updatedCount++;
          }
        }
      });
      setStatusMessage(`Replaced color across ${updatedCount} ${updatedCount === 1 ? 'layer' : 'layers'}.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
      onPointerDown={onClose}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="w-[34rem] max-w-[95vw] rounded-[1.25rem] bg-[var(--bg-panel)] bg-clip-padding border border-[var(--border-hairline)] shadow-[var(--shadow-float)] overflow-hidden flex flex-col"
      >
        {/* Titlebar: text only on left per AGENTS.md */}
        <div className="flex items-center justify-between h-11 px-4 shrink-0">
          <span className="text-[1rem] font-medium text-[var(--text-primary)]">
            Find &amp; Replace
          </span>
          <IconButton size="sm" onClick={onClose} title="Close" aria-label="Close">
            <IconClose />
          </IconButton>
        </div>

        <PanelDivider />

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <SlidingSegmentedControl<SearchMode>
              size="sm"
              variant="accent"
              value={mode}
              options={[
                { value: 'text', label: 'Text' },
                { value: 'font', label: 'Font' },
                { value: 'color', label: 'Color' },
              ]}
              onChange={(m) => {
                setMode(m);
                setStatusMessage(null);
              }}
              className="w-56"
            />
            <SlidingSegmentedControl<SearchScope>
              size="sm"
              value={scope}
              options={[
                { value: 'page', label: 'Page' },
                { value: 'doc', label: 'All Pages' },
              ]}
              onChange={setScope}
              className="w-36"
            />
          </div>

          {mode === 'text' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={findText}
                  onChange={(e) => setFindText(e.target.value)}
                  placeholder="Find text..."
                  className="h-8 px-2.5 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem]"
                />
                <input
                  type="text"
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                  placeholder="Replace with..."
                  className="h-8 px-2.5 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] focus:border-[var(--accent)] outline-none text-[0.9167rem]"
                />
              </div>
              <CustomCheckbox
                checked={caseSensitive}
                onChange={setCaseSensitive}
                label="Match case"
              />
            </div>
          )}

          {mode === 'font' && (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="text-[0.8333rem] text-[var(--text-secondary)]">Find Font</span>
                <CustomSelect
                  value={findFont}
                  options={docFonts.map((f) => ({ value: f, label: f }))}
                  onChange={setFindFont}
                />
              </div>
              <div className="space-y-1">
                <span className="text-[0.8333rem] text-[var(--text-secondary)]">Replace With</span>
                <CustomSelect
                  value={replaceFont}
                  options={docFonts.map((f) => ({ value: f, label: f }))}
                  onChange={setReplaceFont}
                />
              </div>
            </div>
          )}

          {mode === 'color' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5 h-8 px-2 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)]">
                  <input
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(findColor) ? findColor : '#0B63F6'}
                    onChange={(e) => setFindColor(e.target.value.toUpperCase())}
                    className="w-5 h-5 rounded border-0 p-0 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={findColor}
                    onChange={(e) => setFindColor(e.target.value)}
                    placeholder="#0B63F6"
                    className="w-full bg-transparent outline-none font-mono-num text-[0.9167rem]"
                  />
                </div>
                <div className="flex items-center gap-1.5 h-8 px-2 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)]">
                  <input
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(replaceColor) ? replaceColor : '#0B63F6'}
                    onChange={(e) => setReplaceColor(e.target.value.toUpperCase())}
                    className="w-5 h-5 rounded border-0 p-0 bg-transparent cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    value={replaceColor}
                    onChange={(e) => setReplaceColor(e.target.value)}
                    placeholder="#141518"
                    className="w-full bg-transparent outline-none font-mono-num text-[0.9167rem]"
                  />
                </div>
              </div>
              {docColors.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {docColors.slice(0, 18).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={`Select ${hex}`}
                      onClick={() => setFindColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`w-5 h-5 rounded-[0.25em] border transition-transform hover:scale-110 ${
                        findColor.toUpperCase() === hex
                          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40'
                          : 'border-[var(--border-strong)]'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Matches list */}
          <div className="rounded-[0.5em] border border-[var(--border-hairline)] bg-[var(--bg-input)] max-h-48 overflow-y-auto panel-scroll divide-y divide-[var(--border-hairline)]">
            {matches.length === 0 ? (
              <div className="py-6 px-3 text-center text-[0.875rem] text-[var(--text-muted)]">
                No matching layers in {scope === 'doc' ? 'document' : 'current page'}
              </div>
            ) : (
              matches.map((m) => (
                <button
                  key={`${m.pageId}:${m.node.id}`}
                  type="button"
                  onClick={() => selectMatch(m.pageId, m.node.id)}
                  className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)]"
                >
                  <span className="text-[0.875rem] font-medium text-[var(--text-primary)] truncate">
                    {m.node.name}
                  </span>
                  <span className="text-[0.7917rem] text-[var(--text-muted)] truncate max-w-[14rem]">
                    {m.detail}
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[0.8333rem] text-[var(--text-secondary)]">
              {statusMessage || `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`}
            </span>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="secondary" onClick={onClose}>
                Close
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={matches.length === 0 || (mode === 'text' && !findText)}
                onClick={replaceAll}
              >
                Replace All ({matches.length})
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
