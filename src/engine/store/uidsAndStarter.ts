import { ColorStyle, DEFAULT_AUTO_LAYOUT, Page, ProjectDocument, SceneNode, TextStyle } from '../types';
import { MATERIAL_3_KIT, instantiateKitItem } from '../kits';


let uidCounter = 1;
export function createUid(prefix = 'n'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function cloneDoc(doc: ProjectDocument): ProjectDocument {
  return JSON.parse(JSON.stringify(doc)) as ProjectDocument;
}

export function createDefaultColorStyles(): ColorStyle[] {
  return [
    { id: 'cs_primary', name: 'Primary', lightHex: '#4A6345', darkHex: '#A8C7A0' },
    { id: 'cs_surface', name: 'Surface', lightHex: '#F7F9F4', darkHex: '#181B17' },
    { id: 'cs_card', name: 'Card', lightHex: '#FFFFFF', darkHex: '#232721' },
    { id: 'cs_on_surface', name: 'On Surface', lightHex: '#141518', darkHex: '#EEF2EA' },
    { id: 'cs_muted', name: 'Muted', lightHex: '#5C606C', darkHex: '#A0A79B' },
    { id: 'cs_outline', name: 'Outline', lightHex: '#C3C8BC', darkHex: '#40463C' },
  ];
}

export function createDefaultTextStyles(): TextStyle[] {
  return [
    { id: 'ts_h1', name: 'H1', fontFamily: 'IBM Plex Sans', fontSize: 24, fontWeight: 600, lineHeight: 1.25, letterSpacing: -0.3 },
    { id: 'ts_body', name: 'Body', fontFamily: 'IBM Plex Sans', fontSize: 13, fontWeight: 400, lineHeight: 1.45 },
    { id: 'ts_caption', name: 'Caption', fontFamily: 'IBM Plex Sans', fontSize: 11, fontWeight: 500, lineHeight: 1.3 },
  ];
}

export function createStarterDocument(): ProjectDocument {
  const pageId = createUid('page');
  const nodes: Record<string, SceneNode> = {};
  const rootIds: string[] = [];

  const colorStyles = createDefaultColorStyles();
  const textStyles = createDefaultTextStyles();

  // Create a crisp Material 3 starter artboard so the canvas immediately showcases vector & M3 precision
  const frameId = createUid('frame');
  const heroRectId = createUid('rect');
  const accentCircleId = createUid('ellipse');
  const starId = createUid('star');
  const titleId = createUid('text');
  const subId = createUid('text');

  const btnItem = MATERIAL_3_KIT.items.find((c) => c.id === 'm3-btn-filled') || MATERIAL_3_KIT.items[0];
  const btnBuilt = instantiateKitItem(btnItem, 36 + btnItem.width / 2, 316 + btnItem.height / 2, () => createUid('n'));
  const chipItem = MATERIAL_3_KIT.items.find((c) => c.id === 'm3-chip') || MATERIAL_3_KIT.items[1];
  const chipBuilt = instantiateKitItem(chipItem, 160 + chipItem.width / 2, 320 + chipItem.height / 2, () => createUid('n'));

  const frameChildren = [
    heroRectId,
    accentCircleId,
    starId,
    titleId,
    subId,
    btnBuilt.rootId,
    chipBuilt.rootId,
  ];

  nodes[frameId] = {
    id: frameId,
    type: 'frame',
    name: 'M3 Mobile Showcase',
    parentId: null,
    children: frameChildren,
    x: 120,
    y: 80,
    width: 412,
    height: 412,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#F7F9F4', opacity: 1, visible: true, colorStyleId: 'cs_surface' }],
    strokes: [{ color: '#C3C8BC', width: 1, opacity: 1, visible: true, align: 'inside', dash: [], cap: 'round', join: 'round', colorStyleId: 'cs_outline' }],
    cornerRadius: 16,
    clipContent: true,
    themeMode: 'light',
    autoLayout: { ...DEFAULT_AUTO_LAYOUT },
  };

  nodes[heroRectId] = {
    id: heroRectId,
    type: 'rect',
    name: 'Header Banner',
    parentId: frameId,
    children: [],
    x: 24,
    y: 24,
    width: 364,
    height: 156,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [
      {
        type: 'linear',
        color: '#4A6345',
        opacity: 1,
        visible: true,
        colorStyleId: 'cs_primary',
        gradientAngle: 135,
        gradientStops: [
          { offset: 0, color: '#4A6345' },
          { offset: 1, color: '#789671' },
        ],
      },
    ],
    strokes: [],
    cornerRadius: 14,
    constraints: { horizontal: 'left-right', vertical: 'top' },
  };

  nodes[accentCircleId] = {
    id: accentCircleId,
    type: 'ellipse',
    name: 'Geometric Accent',
    parentId: frameId,
    children: [],
    x: 280,
    y: 44,
    width: 84,
    height: 84,
    rotation: 0,
    opacity: 0.22,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
    strokes: [],
    cornerRadius: 0,
    constraints: { horizontal: 'right', vertical: 'top' },
  };

  nodes[starId] = {
    id: starId,
    type: 'star',
    name: 'Vector Emblem',
    parentId: frameId,
    children: [],
    x: 48,
    y: 48,
    width: 44,
    height: 44,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#DCE5D5', opacity: 1, visible: true }],
    strokes: [],
    cornerRadius: 0,
    sides: 5,
    innerRadius: 0.45,
    constraints: { horizontal: 'left', vertical: 'top' },
  };

  nodes[titleId] = {
    id: titleId,
    type: 'text',
    name: 'Headline',
    parentId: frameId,
    children: [],
    x: 36,
    y: 204,
    width: 340,
    height: 36,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#141518', opacity: 1, visible: true, colorStyleId: 'cs_on_surface' }],
    strokes: [],
    cornerRadius: 0,
    text: 'Precision Vector Studio',
    fontFamily: 'IBM Plex Sans',
    fontSize: 24,
    fontWeight: 600,
    lineHeight: 1.25,
    letterSpacing: -0.3,
    textAlign: 'left',
    textStyleId: 'ts_h1',
    constraints: { horizontal: 'left-right', vertical: 'top' },
  };

  nodes[subId] = {
    id: subId,
    type: 'text',
    name: 'Subcopy',
    parentId: frameId,
    children: [],
    x: 36,
    y: 246,
    width: 340,
    height: 46,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    fills: [{ type: 'solid', color: '#5C606C', opacity: 1, visible: true, colorStyleId: 'cs_muted' }],
    strokes: [],
    cornerRadius: 0,
    text: 'Double-click any text, drag Material 3 components from the left kit, or press P to draw vector paths.',
    fontFamily: 'IBM Plex Sans',
    fontSize: 13,
    fontWeight: 400,
    lineHeight: 1.45,
    textAlign: 'left',
    textStyleId: 'ts_body',
    constraints: { horizontal: 'left-right', vertical: 'top' },
  };

  for (const n of [...btnBuilt.nodes, ...chipBuilt.nodes]) {
    if (n.id === btnBuilt.rootId || n.id === chipBuilt.rootId) {
      n.parentId = frameId;
      n.constraints = { horizontal: 'left', vertical: 'bottom' };
    }
    nodes[n.id] = n;
  }

  rootIds.push(frameId);

  // Add a second Material 3 elevated card right next to it
  const cardItem = MATERIAL_3_KIT.items.find((c) => c.id === 'm3-card-elevated') || MATERIAL_3_KIT.items[0];
  const cardBuilt = instantiateKitItem(cardItem, 580 + cardItem.width / 2, 120 + cardItem.height / 2, () => createUid('n'));
  for (const n of cardBuilt.nodes) {
    nodes[n.id] = n;
  }
  rootIds.push(cardBuilt.rootId);

  const page: Page = {
    id: pageId,
    name: 'Page 1',
    background: '#E8E9EC',
    rootIds,
    nodes,
    camera: { x: 80, y: 60, zoom: 1 },
    prototypeStartFrameId: frameId,
  };

  return {
    version: 1,
    name: 'Untitled Design',
    activePageId: pageId,
    pages: [page],
    colorStyles,
    textStyles,
    updatedAt: Date.now(),
  };
}

