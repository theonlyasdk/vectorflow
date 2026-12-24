import type { DropShadowEffect } from '../types';
import {
  arrowRightIcon,
  checkIcon,
  chevronDownIcon,
  chevronLeftIcon,
  chevronRightIcon,
  closeXIcons,
  createTextHelper,
  hDivider,
  makeFoundationsItem,
  makeKitItem,
  searchIcon,
} from './helpers';
import { circleNode, KitDefinition, rectNode } from './types';

/**
 * Ant Design 5.0 Light theme tokens.
 */
export const ANT_C = {
  primary: '#1677FF', // colorPrimary
  primarySoft: '#E6F4FF', // colorPrimaryBg
  primaryBorder: '#91CAFF', // colorPrimaryBorder
  secondary: '#52C41A', // colorSuccess
  secondaryContainer: '#F6FFED', // colorSuccessBg
  successBorder: '#B7EB8F',
  successDark: '#389E0D',
  tertiary: '#FAAD14', // colorWarning
  warningBg: '#FFFBE6',
  warningBorder: '#FFE58F',
  warningDark: '#D48806',
  error: '#FF4D4F', // colorError
  errorContainer: '#FFF2F0', // colorErrorBg
  errorBorder: '#FFCCC7',
  errorDark: '#CF1322',
  surface: '#FFFFFF', // colorBgContainer
  surfaceLowest: '#FCFCFC',
  surfaceLow: '#FAFAFA', // colorFillAlter / table header
  surfaceContainer: '#F5F5F5', // colorBgLayout
  surfaceHigh: '#F0F0F0', // colorBorderSecondary
  surfaceHighest: '#E6E6E6',
  outline: '#D9D9D9', // colorBorder
  onPrimary: '#FFFFFF',
  onSurface: '#1F1F1F', // rgba(0,0,0,0.88)
  textSecondary: '#737373', // rgba(0,0,0,0.45)
} as const;

const t = createTextHelper('Inter', ANT_C.onSurface);

const shadowCard: DropShadowEffect[] = [
  { visible: true, x: 0, y: 1, blur: 2, spread: 0, color: '#000000', opacity: 0.04 },
  { visible: true, x: 0, y: 6, blur: 16, spread: 0, color: '#000000', opacity: 0.08 },
];

export const ANT_DESIGN_KIT: KitDefinition = {
  version: 1,
  id: 'ant-design',
  name: 'Ant Design',
  description:
    'Ant Design 5.0 enterprise kit: #1677FF primary, 6px radii, dashed buttons, Steps, Statistics KPI, tinted bordered Tags, and sortable Data Table.',
  tokens: [
    { name: 'Primary', role: 'primary', hex: ANT_C.primary, onHex: ANT_C.onPrimary },
    { name: 'Primary Bg', role: 'primary-soft', hex: ANT_C.primarySoft, onHex: ANT_C.primary },
    { name: 'Success', role: 'secondary', hex: ANT_C.secondary, onHex: ANT_C.onPrimary },
    { name: 'Success Bg', role: 'secondary-container', hex: ANT_C.secondaryContainer, onHex: ANT_C.successDark },
    { name: 'Warning', role: 'tertiary', hex: ANT_C.tertiary, onHex: ANT_C.onSurface },
    { name: 'Error', role: 'error', hex: ANT_C.error, onHex: ANT_C.onPrimary },
    { name: 'Error Bg', role: 'error-container', hex: ANT_C.errorContainer, onHex: ANT_C.errorDark },
    { name: 'Container', role: 'surface', hex: ANT_C.surface, onHex: ANT_C.onSurface },
    { name: 'Elevated', role: 'surface-lowest', hex: ANT_C.surfaceLowest, onHex: ANT_C.onSurface },
    { name: 'Fill Alter', role: 'surface-low', hex: ANT_C.surfaceLow, onHex: ANT_C.onSurface },
    { name: 'Layout Bg', role: 'surface-container', hex: ANT_C.surfaceContainer, onHex: ANT_C.onSurface },
    { name: 'Border Sec', role: 'surface-high', hex: ANT_C.surfaceHigh, onHex: ANT_C.onSurface },
    { name: 'Fill Sec', role: 'surface-highest', hex: ANT_C.surfaceHighest, onHex: ANT_C.onSurface },
    { name: 'Border', role: 'outline', hex: ANT_C.outline, onHex: ANT_C.textSecondary },
  ],
  items: [
    /* ============================== BUTTONS =============================== */
    makeKitItem(
      'ant-btn-primary',
      'Primary Button',
      'Buttons',
      116,
      32,
      { rootName: 'AntD / Primary Button', r: 6, fill: ANT_C.primary },
      [t('Label', 'Primary Button', 0, 0, 116, 32, { size: 13, weight: 400, color: ANT_C.onPrimary, align: 'center' })]
    ),
    makeKitItem(
      'ant-btn-default',
      'Default Button',
      'Buttons',
      116,
      32,
      {
        rootName: 'AntD / Default Button',
        r: 6,
        fill: ANT_C.surface,
        strokeColor: ANT_C.outline,
        strokeWidth: 1,
      },
      [t('Label', 'Default Button', 0, 0, 116, 32, { size: 13, weight: 400, align: 'center' })]
    ),
    makeKitItem(
      'ant-btn-dashed',
      'Dashed Button',
      'Buttons',
      116,
      32,
      {
        rootName: 'AntD / Dashed Button',
        r: 6,
        fill: ANT_C.surface,
        strokeColor: ANT_C.outline,
        strokeWidth: 1,
        dash: [4, 3],
      },
      [t('Label', 'Dashed Button', 0, 0, 116, 32, { size: 13, weight: 400, align: 'center' })]
    ),
    makeKitItem(
      'ant-btn-danger',
      'Danger Button',
      'Buttons',
      108,
      32,
      { rootName: 'AntD / Danger Button', r: 6, fill: ANT_C.error },
      [t('Label', 'Delete Row', 0, 0, 108, 32, { size: 13, weight: 400, color: ANT_C.onPrimary, align: 'center' })]
    ),

    /* ========================= INPUTS & CONTROLS ========================== */
    makeKitItem(
      'ant-search-addon',
      'Search Input with Addon',
      'Inputs',
      280,
      32,
      { rootName: 'AntD / Search Addon' },
      [
        rectNode('Input Box', 0, 0, 240, 32, {
          fill: ANT_C.surface,
          strokeColor: ANT_C.outline,
          strokeWidth: 1,
          cornerRadii: [6, 0, 0, 6],
        }),
        t('Placeholder', 'input search text', 12, 0, 216, 32, {
          size: 13,
          weight: 400,
          color: ANT_C.textSecondary,
        }),
        rectNode('Search Addon', 239, 0, 41, 32, { fill: ANT_C.primary, cornerRadii: [0, 6, 6, 0] }),
        ...searchIcon('Search', 253, 9, ANT_C.onPrimary, 1.6),
      ]
    ),
    makeKitItem(
      'ant-select-tags',
      'Multi-Select Tag Input',
      'Inputs',
      280,
      34,
      {
        rootName: 'AntD / Multi Select',
        r: 6,
        fill: ANT_C.surface,
        strokeColor: ANT_C.primary,
        strokeWidth: 1,
      },
      [
        rectNode('Chip 1', 5, 5, 68, 24, { fill: ANT_C.surfaceContainer, r: 4 }),
        t('C1 Lbl', 'Design', 11, 5, 44, 24, { size: 12, weight: 400 }),
        ...closeXIcons('C1 X', 60, 14, 6, ANT_C.textSecondary, 1.3),
        rectNode('Chip 2', 78, 5, 76, 24, { fill: ANT_C.surfaceContainer, r: 4 }),
        t('C2 Lbl', 'Tokens', 84, 5, 52, 24, { size: 12, weight: 400 }),
        ...closeXIcons('C2 X', 141, 14, 6, ANT_C.textSecondary, 1.3),
        chevronDownIcon('Chevron', 258, 14, ANT_C.textSecondary, 1.4, 9),
      ]
    ),
    makeKitItem(
      'ant-date-range',
      'Date Range Picker',
      'Inputs',
      268,
      32,
      {
        rootName: 'AntD / Range Picker',
        r: 6,
        fill: ANT_C.surface,
        strokeColor: ANT_C.outline,
        strokeWidth: 1,
      },
      [
        t('Start', '2026-12-01', 12, 0, 88, 32, { family: 'JetBrains Mono', size: 12, weight: 400 }),
        ...arrowRightIcon('Range Arrow', 110, 10, ANT_C.textSecondary, 1.3, 12),
        t('End', '2026-12-31', 132, 0, 88, 32, { family: 'JetBrains Mono', size: 12, weight: 400 }),
        rectNode('Cal Box', 242, 9, 14, 14, { strokeColor: ANT_C.textSecondary, strokeWidth: 1.3, r: 2 }),
        hDivider('Cal Top', 242, 13, 14, ANT_C.textSecondary, 1.3),
      ]
    ),

    /* ============================= SELECTION ============================== */
    makeKitItem(
      'ant-checkbox-switch',
      'Checkbox & Switch',
      'Selection',
      212,
      26,
      { rootName: 'AntD / Checkbox & Switch' },
      [
        rectNode('Checkbox', 0, 5, 16, 16, { fill: ANT_C.primary, r: 4 }),
        checkIcon('Check', 4, 9, ANT_C.onPrimary, 1.7, 8),
        t('Label', 'Auto-save', 24, 0, 74, 26, { size: 13, weight: 400 }),
        rectNode('Switch Track', 108, 2, 44, 22, { fill: ANT_C.primary, r: 11 }),
        circleNode('Switch Knob', 131, 4, 18, { fill: ANT_C.onPrimary }),
        rectNode('Switch Off', 162, 2, 44, 22, { fill: ANT_C.textSecondary, opacity: 0.45, r: 11 }),
        circleNode('Knob Off', 164, 4, 18, { fill: ANT_C.onPrimary }),
      ]
    ),
    makeKitItem(
      'ant-segmented',
      'Segmented Control',
      'Selection',
      252,
      32,
      { rootName: 'AntD / Segmented', r: 6, fill: ANT_C.surfaceContainer },
      [
        rectNode('Active Pill', 2, 2, 82, 28, { fill: ANT_C.surface, r: 4, shadow: shadowCard[0] }),
        t('S1', 'Daily', 2, 2, 82, 28, { size: 13, weight: 500, align: 'center' }),
        t('S2', 'Weekly', 85, 2, 82, 28, { size: 13, weight: 400, color: ANT_C.textSecondary, align: 'center' }),
        t('S3', 'Monthly', 168, 2, 82, 28, { size: 13, weight: 400, color: ANT_C.textSecondary, align: 'center' }),
      ]
    ),
    makeKitItem(
      'ant-rate',
      'Star Rating',
      'Selection',
      138,
      24,
      { rootName: 'AntD / Rate' },
      [0, 1, 2, 3, 4].map((i) => ({
        type: 'star' as const,
        name: `Star ${i + 1}`,
        x: i * 28,
        y: 2,
        width: 20,
        height: 20,
        sides: 5,
        innerRadius: 0.45,
        fills: [{ type: 'solid' as const, color: i < 4 ? ANT_C.tertiary : ANT_C.surfaceHigh, opacity: 1, visible: true }],
      }))
    ),

    /* ============================= NAVIGATION ============================= */
    makeKitItem(
      'ant-steps',
      'Steps Progress',
      'Navigation',
      368,
      36,
      { rootName: 'AntD / Steps' },
      [
        circleNode('Step 1 Ring', 0, 4, 28, { fill: ANT_C.primarySoft }),
        checkIcon('Step 1 Check', 9, 14, ANT_C.primary, 1.8, 10),
        t('Step 1 Lbl', 'Finished', 36, 0, 56, 36, { size: 13, weight: 400 }),
        hDivider('Line 1', 96, 17.5, 34, ANT_C.primary),
        circleNode('Step 2 Circle', 138, 4, 28, { fill: ANT_C.primary }),
        t('Step 2 Num', '2', 138, 4, 28, 28, { size: 13, weight: 600, color: ANT_C.onPrimary, align: 'center' }),
        t('Step 2 Lbl', 'In Progress', 174, 0, 72, 36, { size: 13, weight: 600 }),
        hDivider('Line 2', 250, 17.5, 32, ANT_C.outline),
        circleNode('Step 3 Circle', 290, 4, 28, { fill: ANT_C.surfaceContainer }),
        t('Step 3 Num', '3', 290, 4, 28, 28, { size: 13, weight: 500, color: ANT_C.textSecondary, align: 'center' }),
        t('Step 3 Lbl', 'Waiting', 324, 0, 44, 36, { size: 13, weight: 400, color: ANT_C.textSecondary }),
      ]
    ),
    makeKitItem(
      'ant-tabs',
      'Tabs',
      'Navigation',
      280,
      40,
      { rootName: 'AntD / Tabs', fill: ANT_C.surface },
      [
        hDivider('Base Line', 0, 39, 280, ANT_C.surfaceHigh),
        t('T1', 'Tab 1', 12, 0, 56, 38, { size: 14, weight: 500, color: ANT_C.primary, align: 'center' }),
        rectNode('Active Bar', 12, 38, 56, 2, { fill: ANT_C.primary }),
        t('T2', 'Tab 2', 84, 0, 56, 38, { size: 14, weight: 400, align: 'center' }),
        t('T3', 'Tab 3', 156, 0, 56, 38, { size: 14, weight: 400, align: 'center' }),
      ]
    ),
    makeKitItem(
      'ant-pagination',
      'Pagination',
      'Navigation',
      296,
      32,
      { rootName: 'AntD / Pagination' },
      [
        rectNode('Prev Box', 0, 0, 32, 32, { fill: ANT_C.surface, strokeColor: ANT_C.outline, strokeWidth: 1, r: 6 }),
        chevronLeftIcon('Prev', 13, 11, ANT_C.textSecondary, 1.4, 10),
        rectNode('Active Box', 40, 0, 32, 32, { fill: ANT_C.surface, strokeColor: ANT_C.primary, strokeWidth: 1, r: 6 }),
        t('P1', '1', 40, 0, 32, 32, { size: 13, weight: 600, color: ANT_C.primary, align: 'center' }),
        t('P2', '2', 80, 0, 32, 32, { size: 13, weight: 400, align: 'center' }),
        t('P3', '3', 114, 0, 32, 32, { size: 13, weight: 400, align: 'center' }),
        rectNode('Next Box', 154, 0, 32, 32, { fill: ANT_C.surface, strokeColor: ANT_C.outline, strokeWidth: 1, r: 6 }),
        chevronRightIcon('Next', 168, 11, ANT_C.onSurface, 1.4, 10),
        rectNode('Size Box', 198, 0, 98, 32, { fill: ANT_C.surface, strokeColor: ANT_C.outline, strokeWidth: 1, r: 6 }),
        t('Size Lbl', '10 / page', 208, 0, 66, 32, { size: 12, weight: 400 }),
        chevronDownIcon('Size Chev', 278, 13, ANT_C.textSecondary, 1.3, 8),
      ]
    ),

    /* ============================ CARDS & DATA ============================ */
    makeKitItem(
      'ant-table',
      'Data Table',
      'Data',
      380,
      196,
      {
        rootName: 'AntD / Table',
        r: 8,
        fill: ANT_C.surface,
        strokeColor: ANT_C.surfaceHigh,
        strokeWidth: 1,
        clipContent: true,
      },
      [
        rectNode('Header Bg', 0, 0, 380, 44, { fill: ANT_C.surfaceLow }),
        hDivider('Header Div', 0, 44, 380, ANT_C.surfaceHigh),
        t('H1', 'Service', 16, 0, 104, 44, { size: 13, weight: 600 }),
        t('H2', 'Status', 132, 0, 96, 44, { size: 13, weight: 600 }),
        t('H3', 'Region', 236, 0, 68, 44, { size: 13, weight: 600 }),
        t('H4', 'Action', 310, 0, 54, 44, { size: 13, weight: 600, align: 'right' }),
        ...[
          { svc: 'API Gateway', status: 'Running', dot: ANT_C.primary, reg: 'sg-1' },
          { svc: 'Auth Worker', status: 'Online', dot: ANT_C.secondary, reg: 'us-2' },
          { svc: 'Batch Queue', status: 'Stopped', dot: ANT_C.error, reg: 'eu-1' },
        ].flatMap((row, idx) => {
          const y = 44 + idx * 50;
          return [
            ...(idx < 2 ? [hDivider(`Row Div ${idx}`, 0, y + 50, 380, ANT_C.surfaceHigh)] : []),
            t(`Svc ${idx}`, row.svc, 16, y, 108, 50, { size: 13, weight: 500 }),
            circleNode(`Dot ${idx}`, 132, y + 21, 7, { fill: row.dot }),
            t(`Stat ${idx}`, row.status, 146, y, 84, 50, { size: 13, weight: 400 }),
            t(`Reg ${idx}`, row.reg, 236, y, 64, 50, { family: 'JetBrains Mono', size: 12, weight: 400, color: ANT_C.textSecondary }),
            t(`Act ${idx}`, 'Inspect', 310, y, 54, 50, { size: 13, weight: 400, color: ANT_C.primary, align: 'right' }),
          ];
        }),
      ]
    ),
    makeKitItem(
      'ant-statistic',
      'Statistic KPI Card',
      'Cards',
      224,
      112,
      {
        rootName: 'AntD / Statistic Card',
        r: 8,
        fill: ANT_C.surface,
        strokeColor: ANT_C.surfaceHigh,
        strokeWidth: 1,
      },
      [
        t('Label', 'Monthly Active Users', 20, 18, 184, 18, { size: 13, weight: 400, color: ANT_C.textSecondary, vAlign: 'top' }),
        t('Value', '112,893', 20, 42, 184, 32, { family: 'JetBrains Mono', size: 26, weight: 600, ls: -0.5 }),
        rectNode('Trend Pill', 20, 80, 74, 20, {
          fill: ANT_C.secondaryContainer,
          strokeColor: ANT_C.successBorder,
          strokeWidth: 1,
          r: 4,
        }),
        t('Trend', '▲ +12.5%', 20, 80, 74, 20, { size: 11, weight: 600, color: ANT_C.successDark, align: 'center' }),
        t('Period', 'vs last 30d', 102, 80, 96, 20, { size: 12, weight: 400, color: ANT_C.textSecondary }),
      ]
    ),
    makeKitItem(
      'ant-card',
      'Card with Extra Link',
      'Cards',
      300,
      148,
      {
        rootName: 'AntD / Card',
        r: 8,
        fill: ANT_C.surface,
        strokeColor: ANT_C.surfaceHigh,
        strokeWidth: 1,
      },
      [
        t('Title', 'Deployment Summary', 20, 0, 190, 48, { size: 15, weight: 600 }),
        t('Extra', 'More', 230, 0, 50, 48, { size: 13, weight: 400, color: ANT_C.primary, align: 'right' }),
        hDivider('Header Div', 0, 48, 300, ANT_C.surfaceHigh),
        t('Line 1', 'Build #2048 passed in 42s', 20, 64, 260, 20, { size: 13, weight: 400, vAlign: 'top' }),
        t('Line 2', 'Bundle size: 142 KB gzipped', 20, 90, 260, 20, { size: 13, weight: 400, color: ANT_C.textSecondary, vAlign: 'top' }),
        t('Line 3', 'Region: Global Edge CDN', 20, 114, 260, 20, { size: 13, weight: 400, color: ANT_C.textSecondary, vAlign: 'top' }),
      ]
    ),
    makeKitItem(
      'ant-tags',
      'Bordered Preset Tags',
      'Data',
      292,
      26,
      { rootName: 'AntD / Tags' },
      [
        rectNode('Blue Tag', 0, 1, 70, 24, { fill: ANT_C.primarySoft, strokeColor: ANT_C.primaryBorder, strokeWidth: 1, r: 4 }),
        t('Blue Lbl', 'Processing', 0, 1, 70, 24, { size: 11, weight: 400, color: ANT_C.primary, align: 'center' }),
        rectNode('Green Tag', 78, 1, 64, 24, {
          fill: ANT_C.secondaryContainer,
          strokeColor: ANT_C.successBorder,
          strokeWidth: 1,
          r: 4,
        }),
        t('Green Lbl', 'Success', 78, 1, 64, 24, { size: 11, weight: 400, color: ANT_C.successDark, align: 'center' }),
        rectNode('Warn Tag', 150, 1, 66, 24, {
          fill: ANT_C.warningBg,
          strokeColor: ANT_C.warningBorder,
          strokeWidth: 1,
          r: 4,
        }),
        t('Warn Lbl', 'Warning', 150, 1, 66, 24, { size: 11, weight: 400, color: ANT_C.warningDark, align: 'center' }),
        rectNode('Err Tag', 224, 1, 56, 24, {
          fill: ANT_C.errorContainer,
          strokeColor: ANT_C.errorBorder,
          strokeWidth: 1,
          r: 4,
        }),
        t('Err Lbl', 'Error', 224, 1, 56, 24, { size: 11, weight: 400, color: ANT_C.errorDark, align: 'center' }),
      ]
    ),

    /* ======================== OVERLAYS & FEEDBACK ========================= */
    makeKitItem(
      'ant-alert',
      'Success Alert Banner',
      'Feedback',
      336,
      64,
      {
        rootName: 'AntD / Success Alert',
        r: 8,
        fill: ANT_C.secondaryContainer,
        strokeColor: ANT_C.successBorder,
        strokeWidth: 1,
      },
      [
        circleNode('Icon', 16, 14, 18, { fill: ANT_C.secondary }),
        checkIcon('Check', 21, 19, ANT_C.onPrimary, 1.7, 8),
        t('Title', 'Success Tips', 44, 12, 230, 18, { size: 14, weight: 600, vAlign: 'top' }),
        t('Desc', 'Configuration validated and deployed cleanly.', 44, 34, 260, 18, {
          size: 12,
          weight: 400,
          color: ANT_C.textSecondary,
          vAlign: 'top',
        }),
        ...closeXIcons('Close', 312, 17, 9, ANT_C.textSecondary, 1.4),
      ]
    ),
    makeKitItem(
      'ant-modal',
      'AntD Modal',
      'Overlays',
      340,
      166,
      {
        rootName: 'AntD / Modal',
        r: 8,
        fill: ANT_C.surface,
        strokeColor: ANT_C.surfaceHigh,
        strokeWidth: 1,
        shadows: shadowCard,
      },
      [
        t('Title', 'Confirm Deployment', 20, 16, 260, 22, { size: 15, weight: 600, vAlign: 'top' }),
        ...closeXIcons('Close', 308, 21, 10, ANT_C.textSecondary, 1.4),
        hDivider('Top Div', 0, 50, 340, ANT_C.surfaceHigh),
        t('Body', 'Release v5.24.0 will roll out\nacross all production regions.', 20, 64, 300, 40, {
          size: 13,
          weight: 400,
          lh: 1.4,
          vAlign: 'top',
        }),
        hDivider('Bot Div', 0, 114, 340, ANT_C.surfaceHigh),
        rectNode('Cancel Btn', 176, 124, 70, 32, {
          fill: ANT_C.surface,
          strokeColor: ANT_C.outline,
          strokeWidth: 1,
          r: 6,
        }),
        t('Cancel', 'Cancel', 176, 124, 70, 32, { size: 13, weight: 400, align: 'center' }),
        rectNode('OK Btn', 254, 124, 66, 32, { fill: ANT_C.primary, r: 6 }),
        t('OK', 'OK', 254, 124, 66, 32, { size: 13, weight: 400, color: ANT_C.onPrimary, align: 'center' }),
      ]
    ),

    /* ============================= ACCORDION ============================== */
    makeKitItem(
      'ant-collapse',
      'Collapse (Accordion)',
      'Data',
      340,
      212,
      {
        rootName: 'AntD / Collapse',
        r: 8,
        fill: ANT_C.surface,
        strokeColor: ANT_C.outline,
        strokeWidth: 1,
        clipContent: true,
      },
      [
        { ...rectNode('H1 Bg', 0, 0, 340, 44, { fill: ANT_C.surfaceLow }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...chevronDownIcon('Chev 1', 16, 19, ANT_C.onSurface, 1.4, 9), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('H1', 'This is panel header 1', 34, 0, 290, 44, { size: 13, weight: 500 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...hDivider('Div 1', 0, 44, 340, ANT_C.outline), constraints: { horizontal: 'left-right', vertical: 'top' } },
        {
          ...t('B1', 'A dog is a type of domesticated animal. Known\nfor its loyalty and faithfulness.', 16, 56, 308, 52, {
            size: 13,
            weight: 400,
            lh: 1.45,
            vAlign: 'top',
          }),
          constraints: { horizontal: 'left-right', vertical: 'top-bottom' },
        },
        { ...hDivider('Div 2', 0, 123, 340, ANT_C.outline), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...rectNode('H2 Bg', 0, 124, 340, 44, { fill: ANT_C.surfaceLow }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronRightIcon('Chev 2', 18, 141, ANT_C.textSecondary, 1.4, 9), constraints: { horizontal: 'left', vertical: 'bottom' } },
        { ...t('H2', 'This is panel header 2', 34, 124, 290, 44, { size: 13, weight: 400 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...hDivider('Div 3', 0, 167, 340, ANT_C.outline), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...rectNode('H3 Bg', 0, 168, 340, 44, { fill: ANT_C.surfaceLow }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronRightIcon('Chev 3', 18, 185, ANT_C.textSecondary, 1.4, 9), constraints: { horizontal: 'left', vertical: 'bottom' } },
        { ...t('H3', 'This is panel header 3', 34, 168, 290, 44, { size: 13, weight: 400 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
      ]
    ),
    makeKitItem(
      'ant-collapse-ghost',
      'Ghost Collapse',
      'Data',
      340,
      152,
      { rootName: 'AntD / Ghost Collapse', r: 6, fill: ANT_C.surface },
      [
        { ...chevronDownIcon('Chev 1', 12, 19, ANT_C.primary, 1.5, 9), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('H1', 'Build Pipeline Settings', 30, 0, 220, 42, { size: 13, weight: 600, color: ANT_C.primary }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...rectNode('Tag Bg', 274, 10, 54, 22, { fill: ANT_C.primarySoft, strokeColor: ANT_C.primaryBorder, strokeWidth: 1, r: 4 }), constraints: { horizontal: 'right', vertical: 'top' } },
        { ...t('Tag Lbl', 'Active', 274, 10, 54, 22, { size: 11, weight: 400, color: ANT_C.primary, align: 'center' }), constraints: { horizontal: 'right', vertical: 'top' } },
        {
          ...t('B1', 'Artifacts are cached per commit hash for 14 days.', 30, 44, 296, 44, {
            size: 13,
            weight: 400,
            color: ANT_C.textSecondary,
            lh: 1.4,
            vAlign: 'top',
          }),
          constraints: { horizontal: 'left-right', vertical: 'top-bottom' },
        },
        { ...hDivider('Div 1', 0, 105, 340, ANT_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronRightIcon('Chev 2', 14, 125, ANT_C.textSecondary, 1.4, 9), constraints: { horizontal: 'left', vertical: 'bottom' } },
        { ...t('H2', 'Environment Variables', 30, 108, 290, 42, { size: 13, weight: 500 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
      ]
    ),

    /* ============================ FOUNDATIONS ============================= */
    makeFoundationsItem({
      id: 'ant-foundations',
      rootName: 'AntD / Color Foundations',
      heading: 'ANT DESIGN 5.0 SEED TOKENS',
      fontFamily: 'Inter',
      surface: ANT_C.surface,
      outline: ANT_C.surfaceHigh,
      textPrimary: ANT_C.onSurface,
      textMuted: ANT_C.textSecondary,
      radius: 6,
      swatches: [
        { label: 'Primary', hex: ANT_C.primary },
        { label: 'Primary Bg', hex: ANT_C.primarySoft, border: ANT_C.primaryBorder },
        { label: 'Success', hex: ANT_C.secondary },
        { label: 'Warning', hex: ANT_C.tertiary },
        { label: 'Error', hex: ANT_C.error },
        { label: 'Border', hex: ANT_C.outline },
      ],
    }),
  ],
};
