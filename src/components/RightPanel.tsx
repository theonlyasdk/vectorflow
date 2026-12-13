import React, { useEffect, useRef, useState } from 'react';
import { DesignStore } from '../engine/store';
import { SceneNode } from '../engine/types';
import { KitColorToken } from '../engine/kits';
import { DevInspectPanel, LocalStylesSection, PrototypeInspector } from './InspectorTabs';
import { IconExport, IconGrid } from './Icons';
import { ActivePopover, IconBtn } from './inspector/inspectorShared';
import { TransformAndComponentSection } from './inspector/TransformAndComponentSection';
import { LayoutAndTextSection } from './inspector/LayoutAndTextSection';
import { AppearanceSection } from './inspector/AppearanceSection';
import { InspectorPopovers } from './inspector/InspectorPopovers';

interface RightPanelProps {
  store: DesignStore;
  version: number;
  width: number;
  onResizeWidth: (w: number) => void;
  onOpenExport: () => void;
  onPlayPrototype?: () => void;
  onModifyWithAi?: () => void;
  onEditImageWithAi?: () => void;
  kitTokens?: KitColorToken[];
  isOverlay?: boolean;
}


export const RightPanel: React.FC<RightPanelProps> = ({
  store,
  version,
  width,
  onResizeWidth,
  onOpenExport,
  onPlayPrototype,
  onModifyWithAi,
  onEditImageWithAi,
  kitTokens,
  isOverlay,
}) => {
  const [popover, setPopover] = useState<ActivePopover>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!popover) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-popover-root]')) return;
      setPopover(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [popover]);

  const doc = store.state.doc;
  const page = store.getActivePage();
  const selIds = store.state.selectedIds;
  const selectedNodes = selIds
    .map((id) => page.nodes[id])
    .filter((n): n is SceneNode => Boolean(n));

  const primary = selectedNodes[0] || null;
  const primaryParent = primary?.parentId ? page.nodes[primary.parentId] || null : null;
  const inAutoLayoutParent = Boolean(primaryParent?.autoLayout && primaryParent.autoLayout.mode !== 'none');
  const inNonAutoLayoutFrame = Boolean(
    primaryParent &&
      (primaryParent.type === 'frame' || primaryParent.type === 'component') &&
      (!primaryParent.autoLayout || primaryParent.autoLayout.mode === 'none')
  );
  const isSelfAutoLayout = Boolean(primary?.autoLayout && primary.autoLayout.mode !== 'none');
  const inspectorTab = store.state.inspectorTab;
  const colorStyles = doc.colorStyles || [];
  const textStyles = doc.textStyles || [];

  const openPop = (
    kind: NonNullable<ActivePopover>['kind'],
    el: HTMLElement,
    index = 0,
    hex?: string
  ) => {
    if (popover?.kind === kind && (popover.index ?? 0) === index && popover.hex === hex) {
      setPopover(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setPopover({
      kind,
      index,
      hex,
      top: Math.max(44, Math.min(window.innerHeight - 360, rect.top)),
    });
  };

  const handleEdgeResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: PointerEvent) => {
      onResizeWidth(Math.max(200, Math.min(720, startW - (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const popRightOffset = (isOverlay ? 276 : width) + 8;

  const tabIndex = inspectorTab === 'design' ? 0 : inspectorTab === 'prototype' ? 1 : 2;

  return (
    <aside
      ref={panelRef}
      style={{ width: isOverlay ? '19rem' : width }}
      className={`relative h-full bg-[var(--bg-panel)] border-l border-[var(--border-hairline)] flex flex-col shrink-0 overflow-hidden ${
        isOverlay ? 'shadow-[var(--shadow-float)]' : ''
      }`}
    >
      {!isOverlay && (
        <div
          onPointerDown={handleEdgeResize}
          className="absolute top-0 left-0 w-1.5 h-full cursor-col-resize hover:bg-[var(--accent)] transition-colors duration-100 z-20"
        />
      )}

      {/* Top Inspector Mode Tabs: Design | Prototype | Inspect */}
      <div className="relative flex items-center h-9 border-b border-[var(--border-hairline)] shrink-0">
        <span
          aria-hidden="true"
          style={{ transform: `translateX(${tabIndex * 100}%)` }}
          className="absolute bottom-0 left-0 w-1/3 h-[2px] bg-[var(--accent)] pointer-events-none transition-transform duration-180 ease-[cubic-bezier(0.22,1,0.36,1)]"
        />
        {(
          [
            { id: 'design', label: 'Design' },
            { id: 'prototype', label: 'Prototype' },
            { id: 'inspect', label: 'Inspect' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => store.setInspectorTab(t.id)}
            className={`flex-1 h-full flex items-center justify-center text-[0.9167rem] font-medium transition-colors duration-100 ${
              inspectorTab === t.id
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="[text-box:trim-both_cap_alphabetic]">{t.label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto panel-scroll flex flex-col min-h-0">
      {inspectorTab === 'prototype' && (
        <PrototypeInspector
          store={store}
          primary={primary}
          onPlayPrototype={() => onPlayPrototype?.()}
        />
      )}

      {inspectorTab === 'inspect' && (
        <DevInspectPanel store={store} version={version} primary={primary} />
      )}

      {inspectorTab === 'design' && (
      <>
      {/* No selection: Canvas Background, Grid & Local Styles */}
      {selectedNodes.length === 0 && (
        <>
          <div className="p-2.5 space-y-1.5">
            <div className="text-[0.875rem] font-medium text-[var(--text-secondary)]">Canvas</div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="Canvas Background"
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.stopPropagation();
                  openPop('canvasBg', e.currentTarget);
                }}
                style={{ backgroundColor: page.background || '#E8E9EC' }}
                className="w-7 h-7 rounded-[0.3333em] border border-[var(--border-hairline)] hover:border-[var(--accent)] cursor-pointer shrink-0"
              />
              <input
                type="text"
                aria-label="Canvas Background Hex"
                value={(page.background || '#E8E9EC').toUpperCase()}
                onChange={(e) => {
                  const v = e.target.value;
                  if (/^#[0-9a-fA-F]{6}$/.test(v)) {
                    store.mutateDoc((_d, p) => {
                      p.background = v;
                    });
                  }
                }}
                className="flex-1 min-w-0 h-7 px-2 rounded-[0.3333em] bg-[var(--bg-input)] border border-transparent hover:border-[var(--border-hairline)] font-mono-num text-[0.9167rem] outline-none"
              />
              <button
                type="button"
                title="Toggle Pixel Grid"
                onClick={() => {
                  store.state.showGrid = !store.state.showGrid;
                  store.emit(true);
                }}
                className={`w-7 h-7 rounded-[0.3333em] flex items-center justify-center transition-colors ${
                  store.state.showGrid
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <IconGrid />
              </button>
            </div>
          </div>

          <hr className="border-0 border-t border-[var(--border-hairline)] m-0" />

          <LocalStylesSection store={store} />

          <div className="p-2.5">
            <button
              type="button"
              onClick={onOpenExport}
              className="w-full h-7 rounded-[0.4167em] flex items-center justify-center gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-[0.9167rem] font-medium"
            >
              <IconExport />
              <span className="[text-box:trim-both_cap_alphabetic]">Export Page</span>
            </button>
          </div>
        </>
      )}

      <TransformAndComponentSection
        store={store}
        page={page}
        selIds={selIds}
        selectedNodes={selectedNodes}
        primary={primary}
        inAutoLayoutParent={inAutoLayoutParent}
        isSelfAutoLayout={isSelfAutoLayout}
        onModifyWithAi={onModifyWithAi}
      />
      <LayoutAndTextSection
        store={store}
        selIds={selIds}
        selectedNodes={selectedNodes}
        primary={primary}
        inNonAutoLayoutFrame={inNonAutoLayoutFrame}
        textStyles={textStyles}
        openPop={openPop}
      />
      <AppearanceSection
        store={store}
        page={page}
        selIds={selIds}
        selectedNodes={selectedNodes}
        primary={primary}
        colorStyles={colorStyles}
        popover={popover}
        setPopover={setPopover}
        openPop={openPop}
        onOpenExport={onOpenExport}
        onEditImageWithAi={onEditImageWithAi}
      />
      </>)}
      </div>
      {popover && (
        <InspectorPopovers
          store={store}
          page={page}
          selIds={selIds}
          primary={primary}
          kitTokens={kitTokens}
          popover={popover}
          popRightOffset={popRightOffset}
          setPopover={setPopover}
        />
      )}
    </aside>
  );
};
