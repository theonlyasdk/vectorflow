import { useCallback, useMemo } from 'react';
import { createUid, DesignStore } from '../engine/store';
import { computePageContentBounds, placeImageDataUrl, renderNodesToPngDataUrl } from '../engine/exporter';
import { serializeRasterCanvas } from '../engine/renderer';
import { getSelectionBounds } from '../engine/math';
import { KitDefinition, saveCustomKit } from '../engine/kits';
import { DEFAULT_AUTO_LAYOUT, SceneNode } from '../engine/types';
import { AppPreferences } from '../engine/preferences';
import type { AiTargetMode, ModifyElementsPayload } from '../components/ai/AiDesignerModal';
import type { GroundingSource, SelectedCanvasImageSource } from '../components/ai/aiTypes';

export function useAiWorkspaceActions(opts: {
  store: DesignStore;
  version: number;
  prefs: AppPreferences;
  activeKit?: KitDefinition;
  viewportRef: React.MutableRefObject<{ width: number; height: number }>;
  setKits: React.Dispatch<React.SetStateAction<KitDefinition[]>>;
  setActiveKitId: (id: string) => void;
  setAiSearchOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAiDesignerInitialPrompt: React.Dispatch<React.SetStateAction<string>>;
  setAiModalMode: React.Dispatch<React.SetStateAction<AiTargetMode | null>>;
  setErrorBanner: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const { store, version, prefs, activeKit, viewportRef, setKits, setActiveKitId, setAiSearchOpen, setAiDesignerInitialPrompt, setAiModalMode, setErrorBanner } = opts;
  const handleApplyAiPage = useCallback(
    (newPage: import('../engine/types').Page) => {
      store.mutateDoc((doc) => {
        doc.pages.push(newPage);
        doc.activePageId = newPage.id;
      });
      store.setSelection([]);
      if (prefs.aiAutoFitCamera) {
        const bounds = computePageContentBounds(newPage);
        store.zoomToBounds(bounds, viewportRef.current.width, viewportRef.current.height);
      }
    },
    [store, prefs.aiAutoFitCamera]
  );

  const handleApplyAiProject = useCallback(
    (newDoc: import('../engine/types').ProjectDocument) => {
      store.loadProject(newDoc);
      if (prefs.aiAutoFitCamera) {
        const pg = store.getActivePage();
        const bounds = computePageContentBounds(pg);
        store.zoomToBounds(bounds, viewportRef.current.width, viewportRef.current.height);
      }
    },
    [store, prefs.aiAutoFitCamera]
  );

  const handleApplyAiKit = useCallback((newKit: KitDefinition) => {
    const next = saveCustomKit(newKit);
    setKits(next);
    setActiveKitId(newKit.id);
    setErrorBanner(null);
  }, []);

  const targetElements: ModifyElementsPayload | null = useMemo(() => {
    void version;
    const pg = store.getActivePage();
    const topIds = store.filterTopMostSelection(store.state.selectedIds).filter((id) => Boolean(pg.nodes[id]));
    if (topIds.length === 0) return null;

    const nodes: Record<string, SceneNode> = {};
    const collect = (id: string) => {
      const n = pg.nodes[id];
      if (!n || nodes[id]) return;
      nodes[id] = JSON.parse(JSON.stringify(n)) as SceneNode;
      for (const cid of n.children) {
        collect(cid);
      }
    };
    for (const tid of topIds) collect(tid);

    const firstNode = pg.nodes[topIds[0]];
    const sharedParentId =
      firstNode?.parentId &&
      topIds.every((id) => pg.nodes[id]?.parentId === firstNode.parentId)
        ? firstNode.parentId
        : null;
    const parentNode = sharedParentId ? pg.nodes[sharedParentId] : null;
    const totalCount = Object.keys(nodes).length;
    const summaryLabel =
      topIds.length === 1
        ? `"${firstNode.name}" (${totalCount} ${totalCount === 1 ? 'layer' : 'layers'})`
        : `${topIds.length} elements (${totalCount} layers total)`;

    return {
      rootIds: topIds,
      nodes,
      parentBounds: parentNode ? { width: parentNode.width, height: parentNode.height } : null,
      summaryLabel,
    };
  }, [store, version]);

  const handleApplyModifiedElements = useCallback(
    (modified: { rootIds: string[]; nodes: Record<string, SceneNode> }) => {
      const origTopIds = store.filterTopMostSelection(store.state.selectedIds);
      if (origTopIds.length === 0 || modified.rootIds.length === 0) return;

      store.mutateDoc((_doc, pg) => {
        const oldSubtreeIds = new Set<string>();
        const collectOld = (id: string) => {
          if (oldSubtreeIds.has(id)) return;
          const n = pg.nodes[id];
          if (!n) return;
          oldSubtreeIds.add(id);
          for (const cid of n.children) collectOld(cid);
        };
        for (const tid of origTopIds) collectOld(tid);

        const firstOrig = pg.nodes[origTopIds[0]];
        const targetParentId =
          firstOrig?.parentId && pg.nodes[firstOrig.parentId] && !oldSubtreeIds.has(firstOrig.parentId)
            ? firstOrig.parentId
            : null;
        const containerArr = targetParentId ? pg.nodes[targetParentId].children : pg.rootIds;
        const earliestIdx = origTopIds.reduce((best, id) => {
          const idx = containerArr.indexOf(id);
          return idx >= 0 && idx < best ? idx : best;
        }, containerArr.length);

        pg.rootIds = pg.rootIds.filter((id) => !oldSubtreeIds.has(id));
        for (const node of Object.values(pg.nodes)) {
          if (!oldSubtreeIds.has(node.id) && node.children.some((cid) => oldSubtreeIds.has(cid))) {
            node.children = node.children.filter((cid) => !oldSubtreeIds.has(cid));
          }
        }
        for (const oldId of oldSubtreeIds) {
          delete pg.nodes[oldId];
        }

        for (const incoming of Object.values(modified.nodes)) {
          pg.nodes[incoming.id] = JSON.parse(JSON.stringify(incoming)) as SceneNode;
        }

        for (const rid of modified.rootIds) {
          if (pg.nodes[rid]) {
            pg.nodes[rid].parentId = targetParentId;
          }
        }

        const insertArr = targetParentId ? pg.nodes[targetParentId].children : pg.rootIds;
        const clampedIdx = Math.max(0, Math.min(insertArr.length, earliestIdx));
        insertArr.splice(clampedIdx, 0, ...modified.rootIds.filter((id) => Boolean(pg.nodes[id])));

        if (targetParentId && pg.nodes[targetParentId]) {
          store.reflowAutoLayout(pg, targetParentId);
        }
      });

      store.setSelection(modified.rootIds);
      setErrorBanner(null);
    },
    [store]
  );

  const selectedImageSource: SelectedCanvasImageSource | null = useMemo(() => {
    void version;
    const pg = store.getActivePage();
    for (const id of store.state.selectedIds) {
      const n = pg.nodes[id];
      if (!n) continue;
      if (n.type === 'image' && n.imageSrc && n.imageSrc.startsWith('data:image/')) {
        return {
          nodeId: n.id,
          name: n.name,
          type: 'image',
          dataUrl: n.imageSrc,
          width: Math.round(n.naturalWidth || n.width),
          height: Math.round(n.naturalHeight || n.height),
        };
      }
      if (n.type === 'raster') {
        const dataUrl = serializeRasterCanvas(n.id) || n.imageSrc;
        if (dataUrl && dataUrl.startsWith('data:image/')) {
          return {
            nodeId: n.id,
            name: n.name,
            type: 'raster',
            dataUrl,
            width: Math.round(n.width),
            height: Math.round(n.height),
          };
        }
      }
    }
    return null;
  }, [store, version]);

  const handleCaptureCanvasSnapshot = useCallback(
    (scope: 'selection' | 'page') => {
      const pg = store.getActivePage();
      return renderNodesToPngDataUrl(pg, store.state.selectedIds, scope);
    },
    [store]
  );

  const handlePlaceAiImage = useCallback(
    (dataUrl: string, name: string) => {
      const cam = store.getActivePage().camera;
      const wx = ((viewportRef.current.width || 800) / 2 - cam.x) / cam.zoom;
      const wy = ((viewportRef.current.height || 600) / 2 - cam.y) / cam.zoom;
      placeImageDataUrl(dataUrl, name, store, wx, wy);
      setErrorBanner(null);
    },
    [store]
  );

  const handleReplaceSelectedImage = useCallback(
    (nodeId: string, dataUrl: string, name: string) => {
      const img = new Image();
      img.onload = () => {
        const nw = img.naturalWidth || 512;
        const nh = img.naturalHeight || 512;
        store.mutateDoc((_doc, pg) => {
          const target = pg.nodes[nodeId];
          if (!target || target.type !== 'image') return;
          target.imageSrc = dataUrl;
          target.naturalWidth = nw;
          target.naturalHeight = nh;
          if (name) target.name = name;
        });
        store.setSelection([nodeId]);
        setErrorBanner(null);
      };
      img.src = dataUrl;
    },
    [store]
  );

  const handleInsertResearchCard = useCallback(
    (title: string, summary: string, sources: GroundingSource[]) => {
      const cam = store.getActivePage().camera;
      const wx = ((viewportRef.current.width || 800) / 2 - cam.x) / cam.zoom;
      const wy = ((viewportRef.current.height || 600) / 2 - cam.y) / cam.zoom;
      const cardW = 420;
      const trimmedSummary = summary.trim().slice(0, 1200);
      const approxLines = Math.max(4, Math.ceil(trimmedSummary.length / 54) + (trimmedSummary.match(/\n/g)?.length || 0));
      const bodyH = Math.min(340, Math.max(96, approxLines * 19));
      const sourcesLine =
        sources.length > 0
          ? `Sources: ${sources.slice(0, 3).map((s) => s.title).join(' · ')}`
          : 'Grounded with Google Search (gemini-4-hydrogen)';
      const cardH = 84 + bodyH + 42;
      const x = Math.round(wx - cardW / 2);
      const y = Math.round(wy - cardH / 2);

      const frameId = createUid('frame');
      const badgeId = createUid('text');
      const titleId = createUid('text');
      const bodyId = createUid('text');
      const srcId = createUid('text');

      const accentHex = activeKit?.tokens?.[0]?.hex || '#0B63F6';

      store.mutateDoc((_doc, pg) => {
        pg.nodes[frameId] = {
          id: frameId,
          type: 'frame',
          name: `Research: ${title.slice(0, 32)}`,
          parentId: null,
          children: [badgeId, titleId, bodyId, srcId],
          x,
          y,
          width: cardW,
          height: cardH,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
          strokes: [
            {
              color: '#D8DCE3',
              width: 1,
              opacity: 1,
              visible: true,
              align: 'inside',
              dash: [],
              cap: 'round',
              join: 'round',
            },
          ],
          shadows: [{ visible: true, x: 0, y: 6, blur: 18, spread: 0, color: '#000000', opacity: 0.1 }],
          cornerRadius: 14,
          clipContent: true,
          autoLayout: { ...DEFAULT_AUTO_LAYOUT },
        };

        pg.nodes[badgeId] = {
          id: badgeId,
          type: 'text',
          name: 'Search Grounding Label',
          parentId: frameId,
          children: [],
          x: 20,
          y: 18,
          width: cardW - 40,
          height: 18,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: accentHex, opacity: 1, visible: true }],
          strokes: [],
          cornerRadius: 0,
          text: 'GOOGLE SEARCH RESEARCH',
          fontFamily: 'JetBrains Mono',
          fontSize: 10,
          fontWeight: 600,
          lineHeight: 1.3,
          textAlign: 'left',
          textVerticalAlign: 'top',
        };

        pg.nodes[titleId] = {
          id: titleId,
          type: 'text',
          name: 'Research Title',
          parentId: frameId,
          children: [],
          x: 20,
          y: 38,
          width: cardW - 40,
          height: 36,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: '#141518', opacity: 1, visible: true }],
          strokes: [],
          cornerRadius: 0,
          text: title,
          fontFamily: 'IBM Plex Sans',
          fontSize: 16,
          fontWeight: 600,
          lineHeight: 1.25,
          textAlign: 'left',
          textVerticalAlign: 'top',
        };

        pg.nodes[bodyId] = {
          id: bodyId,
          type: 'text',
          name: 'Research Summary',
          parentId: frameId,
          children: [],
          x: 20,
          y: 80,
          width: cardW - 40,
          height: bodyH,
          rotation: 0,
          opacity: 1,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: '#374151', opacity: 1, visible: true }],
          strokes: [],
          cornerRadius: 0,
          text: trimmedSummary,
          fontFamily: 'IBM Plex Sans',
          fontSize: 12,
          fontWeight: 400,
          lineHeight: 1.45,
          textAlign: 'left',
          textVerticalAlign: 'top',
        };

        pg.nodes[srcId] = {
          id: srcId,
          type: 'text',
          name: 'Sources Attribution',
          parentId: frameId,
          children: [],
          x: 20,
          y: cardH - 30,
          width: cardW - 40,
          height: 20,
          rotation: 0,
          opacity: 0.8,
          visible: true,
          locked: false,
          blendMode: 'source-over',
          fills: [{ type: 'solid', color: '#6B7280', opacity: 1, visible: true }],
          strokes: [],
          cornerRadius: 0,
          text: sourcesLine.slice(0, 96),
          fontFamily: 'IBM Plex Sans',
          fontSize: 10,
          fontWeight: 500,
          lineHeight: 1.3,
          textAlign: 'left',
          textVerticalAlign: 'top',
        };

        pg.rootIds.push(frameId);
      });

      store.setSelection([frameId]);
      setErrorBanner(null);
    },
    [store, activeKit]
  );

  const handleDesignFromSearch = useCallback((designPrompt: string) => {
    setAiSearchOpen(false);
    setAiDesignerInitialPrompt(designPrompt);
    setAiModalMode('page');
  }, []);

  return {
    handleApplyAiPage,
    handleApplyAiProject,
    handleApplyAiKit,
    targetElements,
    handleApplyModifiedElements,
    selectedImageSource,
    handleCaptureCanvasSnapshot,
    handlePlaceAiImage,
    handleReplaceSelectedImage,
    handleInsertResearchCard,
    handleDesignFromSearch,
  };
}
