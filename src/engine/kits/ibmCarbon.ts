import {
  arrowRightIcon,
  checkIcon,
  chevronDownIcon,
  chevronLeftIcon,
  chevronRightIcon,
  chevronUpIcon,
  closeXIcons,
  createTextHelper,
  hDivider,
  makeFoundationsItem,
  makeKitItem,
  plusIcons,
  searchIcon,
} from './helpers';
import { circleNode, KitDefinition, rectNode } from './types';

/**
 * IBM Carbon Design System v11 — White Theme color tokens.
 */
export const CARBON_C = {
  primary: '#0F62FE', // Blue 60
  primarySoft: '#D0E2FF', // Blue 20
  blue70: '#0043CE',
  blue80: '#002D9C',
  secondary: '#393939', // Gray 80
  secondaryContainer: '#E0E0E0', // Gray 20
  tertiary: '#24A148', // Green 50
  error: '#DA1E28', // Red 60
  errorContainer: '#FFF1F1', // Red 10
  errorDark: '#750E13', // Red 80
  surface: '#FFFFFF', // White background
  surfaceLowest: '#FCFCFC', // Layer 02
  surfaceLow: '#F4F4F4', // Gray 10 ($layer-01)
  surfaceContainer: '#E8E8E8', // Layer Hover
  surfaceHigh: '#E0E0E0', // Gray 20 ($border-subtle)
  surfaceHighest: '#C6C6C6', // Gray 30
  outline: '#8D8D8D', // Gray 50 ($border-strong)
  onPrimary: '#FFFFFF',
  onSurface: '#161616', // Gray 100
  textSecondary: '#525252', // Gray 70
  green10: '#DEFBE6',
  green70: '#0E6027',
  purple20: '#E8DAFF',
  purple70: '#6929C4',
  magenta20: '#FFD6E8',
  magenta70: '#9F1853',
  warning: '#F1C21B',
} as const;

const t = createTextHelper('IBM Plex Sans', CARBON_C.onSurface);

export const IBM_CARBON_KIT: KitDefinition = {
  version: 1,
  id: 'ibm-carbon',
  name: 'IBM Carbon',
  description:
    'IBM Carbon v11 White theme: sharp 0px corners, Blue 60 (#0F62FE), Gray 10 layering, left-accent notifications, AI badges, and enterprise data tables.',
  tokens: [
    { name: 'Blue 60 (Primary)', role: 'primary', hex: CARBON_C.primary, onHex: CARBON_C.onPrimary },
    { name: 'Blue 20', role: 'primary-soft', hex: CARBON_C.primarySoft, onHex: CARBON_C.blue80 },
    { name: 'Gray 80 (Secondary)', role: 'secondary', hex: CARBON_C.secondary, onHex: CARBON_C.onPrimary },
    { name: 'Gray 20', role: 'secondary-container', hex: CARBON_C.secondaryContainer, onHex: CARBON_C.onSurface },
    { name: 'Green 50 (Success)', role: 'tertiary', hex: CARBON_C.tertiary, onHex: CARBON_C.onPrimary },
    { name: 'Red 60 (Danger)', role: 'error', hex: CARBON_C.error, onHex: CARBON_C.onPrimary },
    { name: 'Red 10 (Err Bg)', role: 'error-container', hex: CARBON_C.errorContainer, onHex: CARBON_C.errorDark },
    { name: 'Background', role: 'surface', hex: CARBON_C.surface, onHex: CARBON_C.onSurface },
    { name: 'Layer 02', role: 'surface-lowest', hex: CARBON_C.surfaceLowest, onHex: CARBON_C.onSurface },
    { name: 'Gray 10 (Layer 01)', role: 'surface-low', hex: CARBON_C.surfaceLow, onHex: CARBON_C.onSurface },
    { name: 'Layer Hover', role: 'surface-container', hex: CARBON_C.surfaceContainer, onHex: CARBON_C.onSurface },
    { name: 'Border Subtle', role: 'surface-high', hex: CARBON_C.surfaceHigh, onHex: CARBON_C.onSurface },
    { name: 'Gray 30', role: 'surface-highest', hex: CARBON_C.surfaceHighest, onHex: CARBON_C.onSurface },
    { name: 'Gray 50 (Outline)', role: 'outline', hex: CARBON_C.outline, onHex: CARBON_C.textSecondary },
  ],
  items: [
    /* ============================== BUTTONS =============================== */
    makeKitItem(
      'carbon-btn-primary',
      'Primary Button',
      'Buttons',
      176,
      48,
      { rootName: 'Carbon / Primary Button', r: 0, fill: CARBON_C.primary },
      [
        t('Label', 'Primary action', 16, 0, 120, 48, { size: 14, weight: 400, color: CARBON_C.onPrimary }),
        ...plusIcons('Plus', 146, 18, 12, CARBON_C.onPrimary, 1.5),
      ]
    ),
    makeKitItem(
      'carbon-btn-secondary',
      'Secondary Button',
      'Buttons',
      168,
      48,
      { rootName: 'Carbon / Secondary Button', r: 0, fill: CARBON_C.secondary },
      [
        t('Label', 'Secondary', 16, 0, 114, 48, { size: 14, weight: 400, color: CARBON_C.onPrimary }),
        ...arrowRightIcon('Arrow', 140, 18, CARBON_C.onPrimary, 1.5, 12),
      ]
    ),
    makeKitItem(
      'carbon-btn-tertiary',
      'Tertiary Outline Button',
      'Buttons',
      152,
      48,
      {
        rootName: 'Carbon / Tertiary Button',
        r: 0,
        fill: CARBON_C.surface,
        strokeColor: CARBON_C.primary,
        strokeWidth: 1,
      },
      [t('Label', 'Tertiary', 16, 0, 120, 48, { size: 14, weight: 400, color: CARBON_C.primary })]
    ),
    makeKitItem(
      'carbon-btn-danger',
      'Danger Button',
      'Buttons',
      152,
      48,
      { rootName: 'Carbon / Danger Button', r: 0, fill: CARBON_C.error },
      [t('Label', 'Delete cluster', 16, 0, 120, 48, { size: 14, weight: 400, color: CARBON_C.onPrimary })]
    ),
    makeKitItem(
      'carbon-btn-set',
      'Flush Button Set',
      'Buttons',
      280,
      48,
      { rootName: 'Carbon / Button Set', r: 0 },
      [
        rectNode('Cancel Bg', 0, 0, 140, 48, { fill: CARBON_C.secondary, r: 0 }),
        t('Cancel', 'Cancel', 16, 0, 108, 48, { size: 14, weight: 400, color: CARBON_C.onPrimary }),
        rectNode('Save Bg', 140, 0, 140, 48, { fill: CARBON_C.primary, r: 0 }),
        t('Save', 'Save changes', 156, 0, 108, 48, { size: 14, weight: 400, color: CARBON_C.onPrimary }),
      ]
    ),

    /* ========================= INPUTS & CONTROLS ========================== */
    makeKitItem(
      'carbon-text-input',
      'Text Input',
      'Inputs',
      268,
      64,
      { rootName: 'Carbon / Text Input', r: 0 },
      [
        t('Label', 'Cluster name', 0, 0, 268, 16, { size: 12, weight: 400, color: CARBON_C.textSecondary, vAlign: 'top' }),
        rectNode('Input Field', 0, 24, 268, 40, { fill: CARBON_C.surfaceLow, r: 0 }),
        hDivider('Bottom Border', 0, 63, 268, CARBON_C.outline),
        t('Placeholder', 'us-east-prod-01', 16, 24, 236, 40, { size: 14, weight: 400 }),
      ]
    ),
    makeKitItem(
      'carbon-input-ai',
      'AI-Assisted Input',
      'Inputs',
      268,
      64,
      { rootName: 'Carbon / AI Input', r: 0 },
      [
        t('Label', 'Query expression (AI generated)', 0, 0, 268, 16, {
          size: 12,
          weight: 400,
          color: CARBON_C.textSecondary,
          vAlign: 'top',
        }),
        rectNode('Input Field', 0, 24, 268, 40, {
          fill: CARBON_C.surfaceLow,
          strokeColor: CARBON_C.primary,
          strokeWidth: 1,
          r: 0,
        }),
        t('Val', 'status:500 AND env:prod', 14, 24, 200, 40, { family: 'JetBrains Mono', size: 12, weight: 400 }),
        rectNode('AI Slug', 232, 34, 24, 20, { fill: CARBON_C.primarySoft, strokeColor: CARBON_C.primary, strokeWidth: 1, r: 0 }),
        t('AI Text', 'AI', 232, 34, 24, 20, { size: 10, weight: 600, color: CARBON_C.primary, align: 'center' }),
      ]
    ),
    makeKitItem(
      'carbon-dropdown',
      'Dropdown',
      'Inputs',
      228,
      64,
      { rootName: 'Carbon / Dropdown', r: 0 },
      [
        t('Label', 'Region', 0, 0, 228, 16, { size: 12, weight: 400, color: CARBON_C.textSecondary, vAlign: 'top' }),
        rectNode('Box', 0, 24, 228, 40, { fill: CARBON_C.surfaceLow, r: 0 }),
        hDivider('Bottom Border', 0, 63, 228, CARBON_C.outline),
        t('Val', 'Dallas (us-south)', 16, 24, 176, 40, { size: 14, weight: 400 }),
        chevronDownIcon('Chevron', 202, 41, CARBON_C.onSurface, 1.5, 10),
      ]
    ),
    makeKitItem(
      'carbon-code-snippet',
      'Code Snippet',
      'Inputs',
      320,
      44,
      { rootName: 'Carbon / Code Snippet', r: 0, fill: CARBON_C.surfaceLow },
      [
        t('Code', 'npm install @carbon/react', 16, 0, 248, 44, { family: 'JetBrains Mono', size: 12, weight: 400 }),
        rectNode('Copy Back', 288, 15, 11, 13, { strokeColor: CARBON_C.onSurface, strokeWidth: 1.3, r: 0 }),
        rectNode('Copy Front', 292, 19, 11, 13, { fill: CARBON_C.surfaceLow, strokeColor: CARBON_C.onSurface, strokeWidth: 1.3, r: 0 }),
      ]
    ),

    /* ============================= SELECTION ============================== */
    makeKitItem(
      'carbon-checkbox',
      'Checkbox',
      'Selection',
      204,
      24,
      { rootName: 'Carbon / Checkbox', r: 0 },
      [
        rectNode('Box', 0, 4, 16, 16, { fill: CARBON_C.onSurface, r: 0 }),
        checkIcon('Check', 4, 8, CARBON_C.onPrimary, 1.7, 8),
        t('Label', 'Enable audit logging', 24, 0, 176, 24, { size: 14, weight: 400 }),
      ]
    ),
    makeKitItem(
      'carbon-toggle',
      'Toggle Switch',
      'Selection',
      110,
      28,
      { rootName: 'Carbon / Toggle' },
      [
        rectNode('Track On', 0, 2, 48, 24, { fill: CARBON_C.tertiary, r: 12 }),
        circleNode('Knob On', 27, 5, 18, { fill: CARBON_C.onPrimary }),
        checkIcon('Check', 32, 10, CARBON_C.tertiary, 1.6, 8),
        t('On Label', 'On', 58, 0, 46, 28, { size: 14, weight: 400 }),
      ]
    ),
    makeKitItem(
      'carbon-content-switcher',
      'Content Switcher',
      'Selection',
      288,
      40,
      {
        rootName: 'Carbon / Content Switcher',
        r: 0,
        fill: CARBON_C.surface,
        strokeColor: CARBON_C.onSurface,
        strokeWidth: 1,
        clipContent: true,
      },
      [
        rectNode('Active Seg', 0, 0, 96, 40, { fill: CARBON_C.onSurface, r: 0 }),
        t('S1', 'Metrics', 0, 0, 96, 40, { size: 13, weight: 500, color: CARBON_C.onPrimary, align: 'center' }),
        rectNode('Div', 192, 8, 1, 24, { fill: CARBON_C.outline }),
        t('S2', 'Logs', 96, 0, 96, 40, { size: 13, weight: 400, align: 'center' }),
        t('S3', 'Traces', 192, 0, 96, 40, { size: 13, weight: 400, align: 'center' }),
      ]
    ),

    /* ============================= NAVIGATION ============================= */
    makeKitItem(
      'carbon-ui-shell',
      'UI Shell Header',
      'Navigation',
      420,
      48,
      { rootName: 'Carbon / UI Shell Header', r: 0, fill: CARBON_C.onSurface },
      [
        t('Brand', 'IBM', 16, 0, 32, 48, { size: 14, weight: 400, color: CARBON_C.onPrimary }),
        t('Product', 'Cloud Console', 50, 0, 106, 48, { size: 14, weight: 600, color: CARBON_C.onPrimary }),
        rectNode('Nav Div', 162, 14, 1, 20, { fill: CARBON_C.secondary }),
        t('Nav 1', 'Catalog', 176, 0, 62, 48, { size: 13, weight: 400, color: CARBON_C.onPrimary, align: 'center' }),
        rectNode('Active Bar', 176, 45, 62, 3, { fill: CARBON_C.primary }),
        t('Nav 2', 'Clusters', 244, 0, 64, 48, { size: 13, weight: 400, color: CARBON_C.surfaceHighest, align: 'center' }),
        t('Nav 3', 'IAM', 314, 0, 42, 48, { size: 13, weight: 400, color: CARBON_C.surfaceHighest, align: 'center' }),
        circleNode('Avatar', 384, 12, 24, { fill: CARBON_C.secondary }),
        t('User', 'JD', 384, 12, 24, 24, { size: 10, weight: 600, color: CARBON_C.onPrimary, align: 'center' }),
      ]
    ),
    makeKitItem(
      'carbon-tabs',
      'Line Tabs',
      'Navigation',
      300,
      40,
      { rootName: 'Carbon / Line Tabs', r: 0, fill: CARBON_C.surface },
      [
        hDivider('Base', 0, 39, 300, CARBON_C.surfaceHigh),
        t('T1', 'Overview', 0, 0, 96, 38, { size: 14, weight: 600, align: 'center' }),
        rectNode('Active', 0, 38, 96, 2, { fill: CARBON_C.primary }),
        t('T2', 'Deployments', 100, 0, 104, 38, { size: 14, weight: 400, color: CARBON_C.textSecondary, align: 'center' }),
        t('T3', 'Access', 208, 0, 88, 38, { size: 14, weight: 400, color: CARBON_C.textSecondary, align: 'center' }),
      ]
    ),
    makeKitItem(
      'carbon-pagination',
      'Pagination Bar',
      'Navigation',
      340,
      40,
      {
        rootName: 'Carbon / Pagination',
        r: 0,
        fill: CARBON_C.surfaceLow,
        strokeColor: CARBON_C.surfaceHigh,
        strokeWidth: 1,
      },
      [
        t('Items Lbl', 'Items per page:  10', 14, 0, 124, 40, { size: 12, weight: 400, color: CARBON_C.textSecondary }),
        t('Range', '1–10 of 100 items', 148, 0, 114, 40, { size: 12, weight: 400, color: CARBON_C.textSecondary }),
        chevronLeftIcon('Prev', 284, 15, CARBON_C.textSecondary, 1.5, 10),
        t('Page', '1', 298, 0, 20, 40, { size: 12, weight: 600, align: 'center' }),
        chevronRightIcon('Next', 322, 15, CARBON_C.onSurface, 1.5, 10),
      ]
    ),

    /* ============================ CARDS & DATA ============================ */
    makeKitItem(
      'carbon-data-table',
      'Data Table with Toolbar',
      'Data',
      380,
      204,
      {
        rootName: 'Carbon / Data Table',
        r: 0,
        fill: CARBON_C.surfaceLow,
        strokeColor: CARBON_C.surfaceHigh,
        strokeWidth: 1,
      },
      [
        rectNode('Toolbar', 0, 0, 380, 44, { fill: CARBON_C.surface, r: 0 }),
        ...searchIcon('Search', 14, 15, CARBON_C.textSecondary, 1.4),
        t('Search Hint', 'Filter table...', 34, 0, 180, 44, { size: 13, weight: 400, color: CARBON_C.textSecondary }),
        rectNode('Primary Add', 282, 0, 98, 44, { fill: CARBON_C.primary, r: 0 }),
        t('Add Lbl', 'Add node', 294, 0, 62, 44, { size: 13, weight: 400, color: CARBON_C.onPrimary }),
        ...plusIcons('Add Plus', 358, 17, 10, CARBON_C.onPrimary, 1.5),
        rectNode('Header Bg', 0, 44, 380, 40, { fill: CARBON_C.surfaceHigh, r: 0 }),
        t('H1', 'Node', 16, 44, 110, 40, { size: 12, weight: 600 }),
        t('H2', 'Region', 132, 44, 88, 40, { size: 12, weight: 600 }),
        t('H3', 'Status', 226, 44, 84, 40, { size: 12, weight: 600 }),
        t('H4', 'CPU', 316, 44, 48, 40, { size: 12, weight: 600, align: 'right' }),
        ...[
          { node: 'k8s-app-01', reg: 'us-south', status: 'Active', ok: true, cpu: '42%' },
          { node: 'k8s-app-02', reg: 'eu-de', status: 'Active', ok: true, cpu: '38%' },
          { node: 'k8s-db-01', reg: 'us-east', status: 'Degraded', ok: false, cpu: '91%' },
        ].flatMap((row, idx) => {
          const y = 84 + idx * 40;
          return [
            hDivider(`Row Div ${idx}`, 0, y, 380, CARBON_C.surfaceHigh),
            t(`Node ${idx}`, row.node, 16, y, 110, 40, { family: 'JetBrains Mono', size: 12, weight: 400 }),
            t(`Reg ${idx}`, row.reg, 132, y, 88, 40, { size: 12, weight: 400, color: CARBON_C.textSecondary }),
            rectNode(`Tag ${idx}`, 226, y + 9, 64, 22, {
              fill: row.ok ? CARBON_C.green10 : CARBON_C.errorContainer,
              r: 11,
            }),
            t(`Stat ${idx}`, row.status, 226, y + 9, 64, 22, {
              size: 11,
              weight: 500,
              color: row.ok ? CARBON_C.green70 : CARBON_C.errorDark,
              align: 'center',
            }),
            t(`Cpu ${idx}`, row.cpu, 316, y, 48, 40, { family: 'JetBrains Mono', size: 12, weight: 500, align: 'right' }),
          ];
        }),
      ]
    ),
    makeKitItem(
      'carbon-tile',
      'Clickable Tile',
      'Cards',
      260,
      128,
      {
        rootName: 'Carbon / Clickable Tile',
        r: 0,
        fill: CARBON_C.surfaceLow,
        strokeColor: CARBON_C.surfaceHigh,
        strokeWidth: 1,
      },
      [
        t('Eyebrow', 'DOCUMENTATION', 16, 16, 228, 14, {
          size: 10,
          weight: 600,
          color: CARBON_C.textSecondary,
          ls: 0.6,
          vAlign: 'top',
        }),
        t('Title', 'Kubernetes Service Guide', 16, 36, 228, 22, { size: 16, weight: 400, vAlign: 'top' }),
        t('Body', 'Configure worker nodes, ingress,\nand auto-scaling rules.', 16, 62, 228, 34, {
          size: 12,
          weight: 400,
          color: CARBON_C.textSecondary,
          lh: 1.35,
          vAlign: 'top',
        }),
        ...arrowRightIcon('Tile Arrow', 230, 100, CARBON_C.primary, 1.5, 14),
      ]
    ),
    makeKitItem(
      'carbon-tags',
      'Status Tags (Pill)',
      'Data',
      292,
      26,
      { rootName: 'Carbon / Tags' },
      [
        rectNode('Blue Tag', 0, 1, 64, 24, { fill: CARBON_C.primarySoft, r: 12 }),
        t('Blue Lbl', 'Cloud', 0, 1, 64, 24, { size: 12, weight: 400, color: CARBON_C.blue80, align: 'center' }),
        rectNode('Green Tag', 72, 1, 70, 24, { fill: CARBON_C.green10, r: 12 }),
        t('Green Lbl', 'Healthy', 72, 1, 70, 24, { size: 12, weight: 400, color: CARBON_C.green70, align: 'center' }),
        rectNode('Purple Tag', 150, 1, 64, 24, { fill: CARBON_C.purple20, r: 12 }),
        t('Purple Lbl', 'AI Core', 150, 1, 64, 24, { size: 12, weight: 400, color: CARBON_C.purple70, align: 'center' }),
        rectNode('Magenta Tag', 222, 1, 70, 24, { fill: CARBON_C.magenta20, r: 12 }),
        t('Magenta Lbl', 'Beta', 222, 1, 70, 24, { size: 12, weight: 400, color: CARBON_C.magenta70, align: 'center' }),
      ]
    ),

    /* ======================== OVERLAYS & FEEDBACK ========================= */
    makeKitItem(
      'carbon-notification-error',
      'Inline Notification (Error)',
      'Feedback',
      340,
      54,
      {
        rootName: 'Carbon / Error Notification',
        r: 0,
        fill: CARBON_C.errorContainer,
        strokeColor: CARBON_C.error,
        strokeWidth: 0.75,
      },
      [
        rectNode('Left Accent', 0, 0, 3, 54, { fill: CARBON_C.error }),
        circleNode('Icon', 14, 17, 18, { fill: CARBON_C.error }),
        t('Bang', '!', 14, 17, 18, 18, { size: 12, weight: 700, color: CARBON_C.onPrimary, align: 'center' }),
        t('Title', 'Deployment failed', 42, 10, 160, 16, { size: 13, weight: 600, vAlign: 'top' }),
        t('Body', 'Container image could not be pulled.', 42, 28, 260, 16, {
          size: 12,
          weight: 400,
          color: CARBON_C.textSecondary,
          vAlign: 'top',
        }),
        ...closeXIcons('Close', 316, 19, 10, CARBON_C.onSurface, 1.5),
      ]
    ),
    makeKitItem(
      'carbon-modal',
      'Carbon Modal',
      'Overlays',
      340,
      180,
      {
        rootName: 'Carbon / Modal',
        r: 0,
        fill: CARBON_C.surfaceLow,
        strokeColor: CARBON_C.surfaceHigh,
        strokeWidth: 1,
      },
      [
        t('Eyebrow', 'ACCOUNT SETTINGS', 20, 16, 240, 14, {
          size: 10,
          weight: 600,
          color: CARBON_C.textSecondary,
          ls: 0.5,
          vAlign: 'top',
        }),
        t('Title', 'Delete Kubernetes cluster', 20, 32, 268, 24, { size: 18, weight: 400, vAlign: 'top' }),
        ...closeXIcons('Close', 310, 20, 11, CARBON_C.onSurface, 1.5),
        t('Body', 'Deleting this cluster removes all worker\nnodes and persistent volumes.', 20, 68, 300, 44, {
          size: 13,
          weight: 400,
          color: CARBON_C.textSecondary,
          lh: 1.4,
          vAlign: 'top',
        }),
        rectNode('Cancel Bg', 0, 132, 170, 48, { fill: CARBON_C.secondary, r: 0 }),
        t('Cancel', 'Cancel', 16, 132, 138, 48, { size: 14, weight: 400, color: CARBON_C.onPrimary }),
        rectNode('Delete Bg', 170, 132, 170, 48, { fill: CARBON_C.error, r: 0 }),
        t('Delete', 'Delete', 186, 132, 138, 48, { size: 14, weight: 400, color: CARBON_C.onPrimary }),
      ]
    ),

    /* ============================= ACCORDION ============================== */
    makeKitItem(
      'carbon-accordion',
      'Accordion',
      'Lists',
      340,
      204,
      { rootName: 'Carbon / Accordion', r: 0, fill: CARBON_C.surface },
      [
        { ...hDivider('Top Rule', 0, 0, 340, CARBON_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...t('H1', 'Section 1 title', 16, 0, 276, 40, { size: 14, weight: 400 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...chevronUpIcon('Chev 1', 314, 17, CARBON_C.onSurface, 1.5, 10), constraints: { horizontal: 'right', vertical: 'top' } },
        {
          ...t('B1', 'Lorem ipsum dolor sit amet, consectetur\nadipiscing elit, sed do eiusmod tempor.', 16, 42, 292, 46, {
            size: 13,
            weight: 400,
            color: CARBON_C.textSecondary,
            lh: 1.4,
            vAlign: 'top',
          }),
          constraints: { horizontal: 'left-right', vertical: 'top-bottom' },
        },
        { ...hDivider('Rule 2', 0, 107, 340, CARBON_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...t('H2', 'Section 2 title', 16, 108, 276, 48, { size: 14, weight: 400 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronDownIcon('Chev 2', 314, 129, CARBON_C.onSurface, 1.5, 10), constraints: { horizontal: 'right', vertical: 'bottom' } },
        { ...hDivider('Rule 3', 0, 155, 340, CARBON_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...t('H3', 'Section 3 title', 16, 156, 276, 48, { size: 14, weight: 400 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronDownIcon('Chev 3', 314, 177, CARBON_C.onSurface, 1.5, 10), constraints: { horizontal: 'right', vertical: 'bottom' } },
        { ...hDivider('Bottom Rule', 0, 203, 340, CARBON_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
      ]
    ),
    makeKitItem(
      'carbon-expandable-tile',
      'Expandable Tile',
      'Cards',
      320,
      168,
      {
        rootName: 'Carbon / Expandable Tile',
        r: 0,
        fill: CARBON_C.surfaceLow,
        strokeColor: CARBON_C.surfaceHigh,
        strokeWidth: 1,
      },
      [
        { ...t('Eyebrow', 'INFRASTRUCTURE', 16, 14, 240, 14, { size: 10, weight: 600, color: CARBON_C.textSecondary, ls: 0.6, vAlign: 'top' }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...t('Title', 'Cluster Auto-Scaling', 16, 32, 260, 22, { size: 16, weight: 400, vAlign: 'top' }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...t('Above Fold', 'Scales between 3 and 12 worker nodes.', 16, 58, 260, 18, { size: 12, weight: 400, color: CARBON_C.textSecondary, vAlign: 'top' }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...hDivider('Fold Div', 16, 88, 288, CARBON_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...t('Below Fold', 'CPU threshold: 75% · Cooldown: 300s\nRegion: us-south · Multi-AZ enabled', 16, 98, 252, 42, { size: 12, weight: 400, color: CARBON_C.onSurface, lh: 1.4, vAlign: 'top' }), constraints: { horizontal: 'left-right', vertical: 'top-bottom' } },
        { ...chevronUpIcon('Collapse Chev', 292, 144, CARBON_C.onSurface, 1.5, 10), constraints: { horizontal: 'right', vertical: 'bottom' } },
      ]
    ),

    /* ============================ FOUNDATIONS ============================= */
    makeFoundationsItem({
      id: 'carbon-foundations',
      rootName: 'Carbon / Color Foundations',
      heading: 'IBM CARBON V11 WHITE THEME',
      fontFamily: 'IBM Plex Sans',
      surface: CARBON_C.surface,
      outline: CARBON_C.surfaceHigh,
      textPrimary: CARBON_C.onSurface,
      textMuted: CARBON_C.textSecondary,
      radius: 0,
      swatches: [
        { label: 'Blue 60', hex: CARBON_C.primary },
        { label: 'Gray 100', hex: CARBON_C.onSurface },
        { label: 'Gray 10', hex: CARBON_C.surfaceLow, border: CARBON_C.surfaceHigh },
        { label: 'Green 50', hex: CARBON_C.tertiary },
        { label: 'Yellow 30', hex: CARBON_C.warning },
        { label: 'Red 60', hex: CARBON_C.error },
      ],
    }),
  ],
};
