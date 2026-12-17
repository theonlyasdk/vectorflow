import {
  DEFAULT_AUTO_LAYOUT,
  FillStyle,
  Page,
  ProjectDocument,
  SceneNode,
  StrokeStyle,
} from './types';
import {
  createDefaultColorStyles,
  createDefaultTextStyles,
  createUid,
} from './store/uidsAndStarter';
import {
  getDocumentMetrics,
  renderDocumentThumbnail,
  serializeDocForStorage,
} from './documentLibrary';

const TEMPLATES_STORAGE_KEY = 'vectorflow_saved_templates_v1';

export interface TemplateEntry {
  id: string;
  name: string;
  category: string;
  width: number;
  height: number;
  nodeCount: number;
  updatedAt: number;
  thumbnail: string | null;
  builtin?: boolean;
  doc: ProjectDocument;
}

class SceneBuilder {
  nodes: Record<string, SceneNode> = {};
  rootIds: string[] = [];

  private addNode(node: SceneNode): string {
    this.nodes[node.id] = node;
    if (node.parentId === null) {
      this.rootIds.push(node.id);
    } else if (this.nodes[node.parentId]) {
      this.nodes[node.parentId].children.push(node.id);
    }
    return node.id;
  }

  frame(
    parentId: string | null,
    name: string,
    x: number,
    y: number,
    width: number,
    height: number,
    opts?: Partial<SceneNode>
  ): string {
    const id = createUid('frame');
    return this.addNode({
      id,
      type: 'frame',
      name,
      parentId,
      children: [],
      x,
      y,
      width,
      height,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1, visible: true }],
      strokes: [],
      cornerRadius: 0,
      clipContent: true,
      themeMode: 'auto',
      autoLayout: { ...DEFAULT_AUTO_LAYOUT },
      ...opts,
    });
  }

  rect(
    parentId: string | null,
    name: string,
    x: number,
    y: number,
    width: number,
    height: number,
    opts?: Partial<SceneNode>
  ): string {
    const id = createUid('rect');
    return this.addNode({
      id,
      type: 'rect',
      name,
      parentId,
      children: [],
      x,
      y,
      width,
      height,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      fills: [{ type: 'solid', color: '#E5E7EB', opacity: 1, visible: true }],
      strokes: [],
      cornerRadius: 0,
      ...opts,
    });
  }

  ellipse(
    parentId: string | null,
    name: string,
    x: number,
    y: number,
    width: number,
    height: number,
    opts?: Partial<SceneNode>
  ): string {
    const id = createUid('ellipse');
    return this.addNode({
      id,
      type: 'ellipse',
      name,
      parentId,
      children: [],
      x,
      y,
      width,
      height,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      fills: [{ type: 'solid', color: '#3B82F6', opacity: 1, visible: true }],
      strokes: [],
      cornerRadius: 0,
      ...opts,
    });
  }

  text(
    parentId: string | null,
    name: string,
    text: string,
    x: number,
    y: number,
    width: number,
    height: number,
    opts?: Partial<SceneNode> & { color?: string }
  ): string {
    const id = createUid('text');
    const color = opts?.color || '#111827';
    const { color: _unused, ...rest } = opts || {};
    return this.addNode({
      id,
      type: 'text',
      name,
      parentId,
      children: [],
      x,
      y,
      width,
      height,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
      blendMode: 'source-over',
      fills: [{ type: 'solid', color, opacity: 1, visible: true }],
      strokes: [],
      cornerRadius: 0,
      text,
      fontFamily: 'Inter',
      fontSize: 14,
      fontWeight: 500,
      lineHeight: 1.35,
      textAlign: 'left',
      ...rest,
    });
  }

  buildDoc(name: string, pageBackground: string, rootFrameId: string): ProjectDocument {
    const pageId = createUid('page');
    const page: Page = {
      id: pageId,
      name: 'Page 1',
      background: pageBackground,
      rootIds: this.rootIds,
      nodes: this.nodes,
      camera: { x: 80, y: 60, zoom: 1 },
      prototypeStartFrameId: rootFrameId,
    };
    return {
      version: 1,
      name,
      activePageId: pageId,
      pages: [page],
      colorStyles: createDefaultColorStyles(),
      textStyles: createDefaultTextStyles(),
      updatedAt: Date.now(),
    };
  }
}

const solid = (color: string, opacity = 1): FillStyle[] => [
  { type: 'solid', color, opacity, visible: true },
];

const linear = (c1: string, c2: string, angle = 135): FillStyle[] => [
  {
    type: 'linear',
    color: c1,
    opacity: 1,
    visible: true,
    gradientAngle: angle,
    gradientStops: [
      { offset: 0, color: c1 },
      { offset: 1, color: c2 },
    ],
  },
];

const hairline = (color: string, opacity = 0.12): StrokeStyle[] => [
  {
    color,
    width: 1,
    opacity,
    visible: true,
    align: 'inside',
    dash: [],
    cap: 'round',
    join: 'round',
  },
];

/* 1. SaaS Issue Workbench — improvised from linear.app hero workspace screenshot */
function buildIssueWorkbenchTemplate(): ProjectDocument {
  const b = new SceneBuilder();
  const root = b.frame(null, 'SaaS Workbench (1440×900)', 0, 0, 1440, 900, {
    fills: solid('#090A0D'),
    strokes: hairline('#FFFFFF', 0.1),
    cornerRadius: 16,
  });

  // Left workspace sidebar
  const side = b.frame(root, 'Sidebar', 0, 0, 256, 900, {
    fills: solid('#111216'),
    strokes: hairline('#FFFFFF', 0.08),
  });
  b.ellipse(side, 'Workspace Badge', 20, 20, 24, 24, { fills: linear('#6366F1', '#38BDF8') });
  b.text(side, 'Workspace Name', 'Acme Product', 54, 22, 160, 22, {
    color: '#F3F4F6',
    fontSize: 14,
    fontWeight: 600,
  });

  const navItems = ['Inbox', 'My Issues', 'Views', 'Projects'];
  navItems.forEach((label, i) => {
    const y = 72 + i * 36;
    b.rect(side, `Nav Dot ${label}`, 22, y + 9, 12, 12, {
      cornerRadius: 3,
      fills: solid('#6B7280', 0.55),
    });
    b.text(side, label, label, 44, y + 5, 180, 22, {
      color: '#9CA3AF',
      fontSize: 13,
      fontWeight: 500,
    });
  });

  b.text(side, 'Favorites Header', 'Favorites', 22, 240, 120, 18, {
    color: '#6B7280',
    fontSize: 11,
    fontWeight: 600,
  });
  b.rect(side, 'Active Item Pill', 14, 266, 228, 34, {
    cornerRadius: 8,
    fills: solid('#1E2028'),
    strokes: hairline('#FFFFFF', 0.08),
  });
  b.rect(side, 'Fav Icon', 24, 276, 14, 14, {
    cornerRadius: 4,
    fills: solid('#14B8A6'),
  });
  b.text(side, 'Trip summary', 'Trip summary', 46, 273, 170, 20, {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: 500,
  });
  b.text(side, 'Staff notes', 'Staff notes', 46, 310, 170, 20, {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: 500,
  });

  // Main Detail Pane
  const main = b.frame(root, 'Main Canvas', 256, 0, 1184, 900, {
    fills: solid('#0B0C10'),
  });
  b.text(main, 'Breadcrumb', 'Product  ›  Trip summary', 40, 24, 340, 22, {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: 500,
  });

  // Segmented tabs row
  const tabs = ['Overview', 'Activity', 'Signals', 'Issues'];
  tabs.forEach((t, i) => {
    const tx = 40 + i * 86;
    b.rect(main, `Tab ${t}`, tx, 68, 78, 30, {
      cornerRadius: 99,
      fills: i === 0 ? solid('#1F222A') : solid('#14151A', 0.6),
      strokes: hairline('#FFFFFF', i === 0 ? 0.16 : 0.06),
    });
    b.text(main, `Tab Label ${t}`, t, tx + 10, 74, 58, 18, {
      color: i === 0 ? '#FFFFFF' : '#9CA3AF',
      fontSize: 12,
      fontWeight: 500,
      textAlign: 'center',
    });
  });

  b.rect(main, 'Project Emblem', 140, 144, 42, 42, {
    cornerRadius: 10,
    fills: linear('#0D9488', '#14B8A6'),
  });
  b.text(main, 'Doc Heading', 'Trip summary', 140, 202, 420, 40, {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: 600,
    letterSpacing: -0.6,
  });
  b.text(main, 'Doc Subtitle', 'Improvements to the trip summary flow and offline receipt sync.', 140, 248, 520, 24, {
    color: '#9CA3AF',
    fontSize: 15,
    fontWeight: 400,
  });

  // Status chips
  const chips = [
    { label: 'In Progress', bg: '#78350F', fg: '#FBBF24' },
    { label: 'High Priority', bg: '#1F2937', fg: '#E5E7EB' },
    { label: 'Design Systems', bg: '#1E1B4B', fg: '#A5B4FC' },
  ];
  chips.forEach((c, i) => {
    const cx = 140 + i * 124;
    b.rect(main, `Chip ${c.label}`, cx, 290, 114, 28, {
      cornerRadius: 8,
      fills: solid(c.bg, 0.5),
      strokes: hairline('#FFFFFF', 0.08),
    });
    b.text(main, c.label, c.label, cx + 10, 296, 94, 18, {
      color: c.fg,
      fontSize: 12,
      fontWeight: 500,
      textAlign: 'center',
    });
  });

  b.text(main, 'Direction Heading', 'Direction', 140, 360, 200, 26, {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: 600,
  });
  b.text(
    main,
    'Direction Body',
    'The trip summary is the last thing a rider sees, and right now it causes the highest support volume. Let us clarify fare breakdowns and cache receipts cleanly offline.',
    140,
    396,
    500,
    96,
    {
      color: '#9CA3AF',
      fontSize: 15,
      lineHeight: 1.55,
    }
  );

  // Overlapping Floating Composer Card
  const modal = b.frame(main, 'AI Composer Card', 560, 250, 560, 260, {
    fills: solid('#15171D'),
    strokes: hairline('#FFFFFF', 0.16),
    cornerRadius: 16,
  });
  const mTabs = ['Issue', 'Chat', 'Code'];
  mTabs.forEach((mt, i) => {
    b.rect(modal, `Mode ${mt}`, 20 + i * 78, 18, 70, 28, {
      cornerRadius: 99,
      fills: i === 2 ? solid('#262936') : solid('#15171D'),
      strokes: i === 2 ? hairline('#FFFFFF', 0.14) : [],
    });
    b.text(modal, mt, mt, 20 + i * 78, 24, 70, 18, {
      color: i === 2 ? '#FFFFFF' : '#9CA3AF',
      fontSize: 12,
      fontWeight: 500,
      textAlign: 'center',
    });
  });
  b.rect(modal, 'Context Chip', 20, 68, 114, 28, {
    cornerRadius: 8,
    fills: solid('#232632'),
  });
  b.text(modal, 'Chip Text', 'Trip summary', 30, 74, 96, 18, {
    color: '#D1D5DB',
    fontSize: 12,
  });
  b.text(modal, 'Prompt Text', 'Build this receipt breakdown card', 146, 74, 300, 20, {
    color: '#F9FAFB',
    fontSize: 14,
  });
  b.rect(modal, 'Composer Footer', 0, 204, 560, 56, {
    fills: solid('#111218'),
    strokes: hairline('#FFFFFF', 0.08),
  });
  b.text(modal, 'Repo Ref', 'rideshare/rider-app  ·  v2.4', 20, 222, 260, 20, {
    color: '#9CA3AF',
    fontSize: 12,
  });
  b.rect(modal, 'Submit Pill', 466, 216, 74, 32, {
    cornerRadius: 99,
    fills: solid('#FFFFFF'),
  });
  b.text(modal, 'Send', 'Run', 466, 223, 74, 18, {
    color: '#090A0D',
    fontSize: 12,
    fontWeight: 600,
    textAlign: 'center',
  });

  return b.buildDoc('SaaS Issue Workbench', '#121316', root);
}

/* 2. Music Streamer Player — improvised from music.apple.com screenshot */
function buildMusicPlayerTemplate(): ProjectDocument {
  const b = new SceneBuilder();
  const root = b.frame(null, 'Music Streamer (1280×800)', 0, 0, 1280, 800, {
    fills: solid('#161618'),
    strokes: hairline('#FFFFFF', 0.08),
    cornerRadius: 16,
  });

  const side = b.frame(root, 'Left Navigation', 0, 0, 232, 800, {
    fills: solid('#1F1F22'),
    strokes: hairline('#FFFFFF', 0.08),
  });
  b.ellipse(side, 'Brand Mark', 22, 22, 22, 22, { fills: linear('#FA233B', '#FB5C74') });
  b.text(side, 'Brand', 'SoundWave', 54, 23, 140, 22, {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 700,
  });

  const links = ['Search', 'Home', 'New', 'Radio'];
  links.forEach((l, i) => {
    const active = l === 'New';
    const y = 74 + i * 40;
    b.rect(side, `Nav ${l}`, 14, y, 204, 34, {
      cornerRadius: 8,
      fills: active ? solid('#2D2D32') : solid('#1F1F22', 0),
    });
    b.ellipse(side, `Icon ${l}`, 24, y + 10, 14, 14, {
      fills: solid(active ? '#FA233B' : '#8E8E93'),
    });
    b.text(side, l, l, 48, y + 7, 140, 20, {
      color: active ? '#FFFFFF' : '#B5B5BD',
      fontSize: 14,
      fontWeight: active ? 600 : 500,
    });
  });

  b.rect(side, 'Sign In CTA', 20, 728, 192, 40, {
    cornerRadius: 99,
    fills: solid('#FFFFFF'),
  });
  b.text(side, 'Sign In', 'Sign In', 20, 738, 192, 20, {
    color: '#111114',
    fontSize: 14,
    fontWeight: 600,
    textAlign: 'center',
  });

  const feed = b.frame(root, 'Catalog Feed', 232, 0, 1048, 800, {
    fills: solid('#161618'),
  });

  b.text(feed, 'Section 1', 'Best New Songs  ›', 36, 28, 280, 28, {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 700,
  });

  const songs = [
    { t: 'Midnight Echo', a: 'Aurora Haze', c1: '#4F46E5', c2: '#EC4899' },
    { t: 'Neon Skyline', a: 'Solstice', c1: '#F43F5E', c2: '#FB923C' },
    { t: 'Velvet Horizon', a: 'Kiran Rao', c1: '#06B6D4', c2: '#3B82F6' },
    { t: 'Paper Planes', a: 'Luna & The Sky', c1: '#10B981', c2: '#14B8A6' },
    { t: 'Glass Cathedral', a: 'Miroslav', c1: '#8B5CF6', c2: '#6366F1' },
    { t: 'Afterhours Live', a: 'Nocturne Club', c1: '#F59E0B', c2: '#EF4444' },
  ];

  songs.forEach((s, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const sx = 36 + col * 332;
    const sy = 74 + row * 68;
    b.rect(feed, `Track Row ${s.t}`, sx, sy, 312, 58, {
      cornerRadius: 8,
      fills: solid('#202024', 0.5),
    });
    b.rect(feed, `Cover ${s.t}`, sx + 6, sy + 6, 46, 46, {
      cornerRadius: 6,
      fills: linear(s.c1, s.c2),
    });
    b.text(feed, `Title ${s.t}`, s.t, sx + 64, sy + 11, 200, 18, {
      color: '#F3F4F6',
      fontSize: 13,
      fontWeight: 600,
    });
    b.text(feed, `Artist ${s.t}`, s.a, sx + 64, sy + 31, 200, 16, {
      color: '#9CA3AF',
      fontSize: 12,
    });
  });

  b.text(feed, 'Section 2', 'New This Week  ›', 36, 240, 280, 28, {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 700,
  });

  const albums = [
    { name: 'Lost Demos', artist: 'Phoebe Ray', c1: '#312E81', c2: '#E11D48', dot: '#FDA4AF' },
    { name: 'Synthetic Drift', artist: 'Justice Echo', c1: '#7C3AED', c2: '#F97316', dot: '#FDE047' },
    { name: 'Great Divide Live', artist: 'Noah West', c1: '#1E293B', c2: '#64748B', dot: '#E2E8F0' },
    { name: 'Night Visions', artist: 'Rager Ensemble', c1: '#0F766E', c2: '#0EA5E9', dot: '#67E8F9' },
  ];

  albums.forEach((al, i) => {
    const ax = 36 + i * 248;
    const ay = 284;
    b.rect(feed, `Album Art ${al.name}`, ax, ay, 224, 224, {
      cornerRadius: 12,
      fills: linear(al.c1, al.c2, 135),
      strokes: hairline('#FFFFFF', 0.1),
    });
    b.ellipse(feed, `Art Graphic ${al.name}`, ax + 56, ay + 56, 112, 112, {
      fills: solid(al.dot, 0.25),
    });
    b.text(feed, `Album ${al.name}`, al.name, ax, ay + 236, 224, 20, {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: 600,
    });
    b.text(feed, `By ${al.name}`, al.artist, ax, ay + 258, 224, 18, {
      color: '#9CA3AF',
      fontSize: 13,
    });
  });

  // Floating Player Pill Bar
  const player = b.frame(feed, 'Floating Player Bar', 134, 704, 780, 62, {
    fills: solid('#27272A', 0.94),
    strokes: hairline('#FFFFFF', 0.14),
    cornerRadius: 99,
  });
  b.ellipse(player, 'Prev', 38, 21, 20, 20, { fills: solid('#9CA3AF', 0.7) });
  b.ellipse(player, 'Play Button', 74, 13, 36, 36, { fills: solid('#FFFFFF') });
  b.ellipse(player, 'Next', 124, 21, 20, 20, { fills: solid('#9CA3AF', 0.7) });
  b.rect(player, 'Now Playing Thumb', 240, 11, 40, 40, {
    cornerRadius: 8,
    fills: linear('#7C3AED', '#F97316'),
  });
  b.text(player, 'Track Now', 'Synthetic Drift — Justice Echo', 294, 21, 280, 20, {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: 500,
  });
  b.rect(player, 'Volume Track', 650, 28, 92, 6, {
    cornerRadius: 99,
    fills: solid('#52525B'),
  });
  b.rect(player, 'Volume Fill', 650, 28, 62, 6, {
    cornerRadius: 99,
    fills: solid('#FA233B'),
  });

  return b.buildDoc('Music Streamer Player', '#121316', root);
}

/* 3. Fintech Mobile Checkout & Card — improvised from stripe.com screenshot */
function buildFintechCheckoutTemplate(): ProjectDocument {
  const b = new SceneBuilder();
  const root = b.frame(null, 'Fintech Checkout (390×844)', 0, 0, 390, 844, {
    fills: solid('#F6F9FC'),
    strokes: hairline('#CBD5E1', 0.7),
    cornerRadius: 32,
  });

  // Top Header
  b.ellipse(root, 'Merchant Logo', 24, 40, 36, 36, {
    fills: linear('#635BFF', '#EC4899'),
  });
  b.text(root, 'Merchant Name', 'Pay Roastery Coffee', 70, 48, 220, 20, {
    color: '#334155',
    fontSize: 14,
    fontWeight: 600,
  });
  b.text(root, 'Amount Hero', '$24.80', 24, 92, 240, 42, {
    color: '#0F172A',
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: -0.8,
  });

  // Issued Virtual Gradient Card
  const card = b.frame(root, 'Virtual Debit Card', 24, 156, 342, 196, {
    fills: linear('#C084FC', '#FB7185', 135),
    strokes: hairline('#FFFFFF', 0.35),
    cornerRadius: 18,
  });
  b.ellipse(card, 'Glow Orb', 190, -40, 200, 200, {
    fills: solid('#FDBA74', 0.45),
  });
  b.rect(card, 'EMV Chip', 24, 28, 42, 32, {
    cornerRadius: 6,
    fills: solid('#F8FAFC', 0.85),
    strokes: hairline('#94A3B8', 0.4),
  });
  b.text(card, 'Card Number', '••••  ••••  ••••  4242', 24, 118, 260, 24, {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 600,
  });
  b.text(card, 'Card Holder', 'JANE SMITH', 24, 154, 160, 18, {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 600,
  });
  b.text(card, 'Network', 'VISA', 268, 150, 52, 22, {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 700,
    textAlign: 'right',
  });

  // Express Pay Row
  b.rect(root, 'Link Pay Button', 24, 376, 165, 44, {
    cornerRadius: 10,
    fills: solid('#00D66F'),
  });
  b.text(root, 'Link Text', 'Pay with Link', 24, 389, 165, 20, {
    color: '#052E16',
    fontSize: 14,
    fontWeight: 700,
    textAlign: 'center',
  });
  b.rect(root, 'Apple Pay Button', 201, 376, 165, 44, {
    cornerRadius: 10,
    fills: solid('#0F172A'),
  });
  b.text(root, 'Express Text', 'Express Pay', 201, 389, 165, 20, {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 600,
    textAlign: 'center',
  });

  // Summary Card
  const summary = b.frame(root, 'Order Summary Card', 24, 442, 342, 234, {
    fills: solid('#FFFFFF'),
    strokes: hairline('#CBD5E1', 0.8),
    cornerRadius: 16,
  });
  b.text(summary, 'Summary Title', 'Order summary', 20, 20, 180, 22, {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: 600,
  });

  const rows = [
    ['Single Origin Pour Over', '$18.00'],
    ['Croissant Pastry', '$6.00'],
    ['Member Discount (10%)', '-$2.40'],
    ['Local Tax', '$3.20'],
  ];
  rows.forEach(([label, price], i) => {
    const ry = 58 + i * 32;
    b.text(summary, `Item ${i}`, label, 20, ry, 210, 18, {
      color: '#475569',
      fontSize: 13,
    });
    b.text(summary, `Price ${i}`, price, 240, ry, 82, 18, {
      color: label.includes('Discount') ? '#059669' : '#0F172A',
      fontSize: 13,
      fontWeight: 500,
      textAlign: 'right',
    });
  });

  b.rect(summary, 'Divider', 20, 188, 302, 1, { fills: solid('#E2E8F0') });
  b.text(summary, 'Total Label', 'Total due', 20, 200, 140, 20, {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: 700,
  });
  b.text(summary, 'Total Value', '$24.80', 220, 200, 102, 20, {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: 700,
    textAlign: 'right',
  });

  // Continue CTA
  b.rect(root, 'Continue CTA', 24, 756, 342, 48, {
    cornerRadius: 12,
    fills: linear('#635BFF', '#4F46E5', 90),
  });
  b.text(root, 'Continue Label', 'Confirm Payment · $24.80', 24, 770, 342, 20, {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: 600,
    textAlign: 'center',
  });

  return b.buildDoc('Fintech Mobile Checkout', '#E8E9EC', root);
}

/* 4. Usage & Revenue Analytics — improvised from stripe.com billing bento screenshot */
function buildRevenueAnalyticsTemplate(): ProjectDocument {
  const b = new SceneBuilder();
  const root = b.frame(null, 'Billing Analytics (1440×900)', 0, 0, 1440, 900, {
    fills: solid('#F8FAFC'),
    strokes: hairline('#CBD5E1', 0.8),
    cornerRadius: 16,
  });

  const nav = b.frame(root, 'Left Rail', 0, 0, 240, 900, {
    fills: solid('#FFFFFF'),
    strokes: hairline('#E2E8F0', 1),
  });
  b.rect(nav, 'Brand Pill', 24, 26, 28, 28, {
    cornerRadius: 8,
    fills: linear('#635BFF', '#0EA5E9'),
  });
  b.text(nav, 'Brand Name', 'MetricFlow', 62, 29, 140, 22, {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: 700,
  });
  ['Overview', 'Usage Billing', 'Customers', 'Risk Radar', 'API Keys'].forEach((item, i) => {
    const active = item === 'Usage Billing';
    const y = 86 + i * 40;
    b.rect(nav, `NavBg ${item}`, 16, y, 208, 34, {
      cornerRadius: 8,
      fills: active ? solid('#EEF2FF') : solid('#FFFFFF', 0),
    });
    b.text(nav, item, item, 30, y + 7, 170, 20, {
      color: active ? '#4F46E5' : '#475569',
      fontSize: 14,
      fontWeight: active ? 600 : 500,
    });
  });

  const main = b.frame(root, 'Dashboard Body', 240, 0, 1200, 900, {
    fills: solid('#F8FAFC'),
  });

  b.text(main, 'Page Heading', 'Billing & Usage Analytics', 40, 34, 420, 34, {
    color: '#0F172A',
    fontSize: 26,
    fontWeight: 700,
    letterSpacing: -0.5,
  });

  // Top 3 KPI Bento Cards
  const kpi1 = b.frame(main, 'Usage Meter Card', 40, 96, 360, 156, {
    fills: solid('#FFFFFF'),
    strokes: hairline('#E2E8F0', 1),
    cornerRadius: 14,
  });
  b.text(kpi1, 'Plan Title', 'Pro Plan · Billed monthly', 24, 22, 220, 20, {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: 600,
  });
  b.text(kpi1, 'Rate', '$0.95 per 1,000 units', 24, 52, 220, 18, {
    color: '#64748B',
    fontSize: 13,
  });
  b.rect(kpi1, 'Meter Track', 24, 96, 312, 14, {
    cornerRadius: 99,
    fills: solid('#F1F5F9'),
  });
  b.rect(kpi1, 'Meter Fill', 24, 96, 224, 14, {
    cornerRadius: 99,
    fills: linear('#635BFF', '#FB923C', 90),
  });
  b.text(kpi1, 'Meter Caption', '72% of monthly allocation', 24, 120, 220, 18, {
    color: '#475569',
    fontSize: 12,
  });

  const kpi2 = b.frame(main, 'MRR Card', 420, 96, 360, 156, {
    fills: solid('#FFFFFF'),
    strokes: hairline('#E2E8F0', 1),
    cornerRadius: 14,
  });
  b.text(kpi2, 'MRR Label', 'Monthly Recurring Revenue', 24, 22, 240, 20, {
    color: '#64748B',
    fontSize: 14,
    fontWeight: 500,
  });
  b.text(kpi2, 'MRR Value', '$148,920', 24, 58, 220, 38, {
    color: '#0F172A',
    fontSize: 32,
    fontWeight: 700,
    letterSpacing: -0.7,
  });
  b.rect(kpi2, 'Growth Badge', 24, 112, 82, 24, {
    cornerRadius: 99,
    fills: solid('#ECFDF5'),
  });
  b.text(kpi2, 'Growth', '+18.4%', 24, 115, 82, 18, {
    color: '#059669',
    fontSize: 12,
    fontWeight: 600,
    textAlign: 'center',
  });

  const kpi3 = b.frame(main, 'Risk Card', 800, 96, 360, 156, {
    fills: solid('#FFFFFF'),
    strokes: hairline('#E2E8F0', 1),
    cornerRadius: 14,
  });
  b.text(kpi3, 'Risk Header', 'Payment Risk Analysis', 24, 22, 240, 20, {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: 600,
  });
  b.rect(kpi3, 'Badge Low', 24, 64, 130, 28, {
    cornerRadius: 8,
    fills: solid('#ECFDF5'),
  });
  b.text(kpi3, 'Low Risk Text', 'Bot abuse: Low (24)', 32, 70, 114, 18, {
    color: '#047857',
    fontSize: 12,
    fontWeight: 600,
  });
  b.rect(kpi3, 'Badge Auth', 24, 104, 158, 28, {
    cornerRadius: 8,
    fills: solid('#EEF2FF'),
  });
  b.text(kpi3, 'Auth Boost', 'Auth boost: +3.8%', 32, 110, 142, 18, {
    color: '#4338CA',
    fontSize: 12,
    fontWeight: 600,
  });

  // Main Bar Chart Card
  const chart = b.frame(main, 'Token Bar Chart Card', 40, 276, 1120, 580, {
    fills: solid('#FFFFFF'),
    strokes: hairline('#E2E8F0', 1),
    cornerRadius: 16,
  });
  b.text(chart, 'Chart Subtitle', 'Tokens used in the last 30 days', 32, 28, 320, 22, {
    color: '#64748B',
    fontSize: 14,
    fontWeight: 500,
  });
  b.text(chart, 'Chart Metric', '2,010,569,010', 32, 56, 360, 42, {
    color: '#0F172A',
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: -0.8,
  });

  const barHeights = [
    110, 145, 95, 190, 230, 175, 290, 260, 340, 310,
    240, 380, 330, 295, 210, 275, 320, 190, 150, 225,
  ];
  barHeights.forEach((h, i) => {
    const bx = 42 + i * 52;
    const by = 524 - h;
    b.rect(chart, `Bar ${i + 1}`, bx, by, 30, h, {
      cornerRadius: 6,
      fills: linear('#635BFF', '#818CF8', 90),
    });
  });

  return b.buildDoc('Usage & Billing Analytics', '#E8E9EC', root);
}

let cachedBuiltins: TemplateEntry[] | null = null;

export function getBuiltinTemplates(): TemplateEntry[] {
  if (cachedBuiltins) return cachedBuiltins;
  const specs: Array<{
    id: string;
    name: string;
    category: string;
    build: () => ProjectDocument;
  }> = [
    {
      id: 'tpl_builtin_workbench',
      name: 'SaaS Issue Workbench',
      category: 'Desktop',
      build: buildIssueWorkbenchTemplate,
    },
    {
      id: 'tpl_builtin_music',
      name: 'Music Streamer Player',
      category: 'Desktop',
      build: buildMusicPlayerTemplate,
    },
    {
      id: 'tpl_builtin_fintech_mobile',
      name: 'Fintech Mobile Checkout',
      category: 'Mobile',
      build: buildFintechCheckoutTemplate,
    },
    {
      id: 'tpl_builtin_analytics',
      name: 'Usage & Billing Analytics',
      category: 'Desktop',
      build: buildRevenueAnalyticsTemplate,
    },
  ];

  cachedBuiltins = specs.map((spec) => {
    const doc = spec.build();
    const metrics = getDocumentMetrics(doc);
    return {
      id: spec.id,
      name: spec.name,
      category: spec.category,
      width: metrics.width,
      height: metrics.height,
      nodeCount: metrics.nodeCount,
      updatedAt: doc.updatedAt,
      thumbnail: renderDocumentThumbnail(doc),
      builtin: true,
      doc,
    };
  });

  return cachedBuiltins;
}

export function loadSavedTemplates(): TemplateEntry[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is TemplateEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          item.doc &&
          Array.isArray(item.doc.pages) &&
          item.doc.pages.length > 0
      )
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function loadAllTemplates(): TemplateEntry[] {
  return [...loadSavedTemplates(), ...getBuiltinTemplates()];
}

export function saveTemplateToLibrary(
  doc: ProjectDocument,
  category = 'Custom'
): { entries: TemplateEntry[]; savedId: string; error: string | null } {
  const userTemplates = loadSavedTemplates();
  const now = Date.now();
  const serialized = serializeDocForStorage(doc);
  serialized.updatedAt = now;
  const name = serialized.name?.trim() || 'Untitled Template';
  serialized.name = name;
  const metrics = getDocumentMetrics(serialized);
  const thumbnail = renderDocumentThumbnail(serialized);
  const id = createUid('tpl');

  const entry: TemplateEntry = {
    id,
    name,
    category,
    width: metrics.width,
    height: metrics.height,
    nodeCount: metrics.nodeCount,
    updatedAt: now,
    thumbnail,
    builtin: false,
    doc: serialized,
  };

  const nextUser = [entry, ...userTemplates];
  try {
    localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(nextUser));
    return {
      entries: [...nextUser, ...getBuiltinTemplates()],
      savedId: id,
      error: null,
    };
  } catch {
    return {
      entries: loadAllTemplates(),
      savedId: id,
      error: 'Browser local storage is full. Delete an older item or export as JSON.',
    };
  }
}

export function deleteSavedTemplate(id: string): TemplateEntry[] {
  const nextUser = loadSavedTemplates().filter((t) => t.id !== id);
  try {
    localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(nextUser));
  } catch {
    // Ignore quota error on delete
  }
  return [...nextUser, ...getBuiltinTemplates()];
}

export function instantiateTemplateDocument(template: TemplateEntry): ProjectDocument {
  const clone = JSON.parse(JSON.stringify(template.doc)) as ProjectDocument;
  clone.name = template.name || clone.name || 'Untitled Design';
  clone.updatedAt = Date.now();
  return clone;
}
