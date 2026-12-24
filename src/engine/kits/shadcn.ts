import type { DropShadowEffect } from '../types';
import {
  checkIcon,
  chevronDownIcon,
  chevronLeftIcon,
  chevronRightIcon,
  chevronUpIcon,
  createTextHelper,
  hDivider,
  makeFoundationsItem,
  makeKitItem,
  plusIcons,
  searchIcon,
} from './helpers';
import { circleNode, KitDefinition, pathNode, rectNode } from './types';

/**
 * shadcn/ui Zinc baseline tokens (Light mode).
 */
export const SHADCN_C = {
  primary: '#18181B',
  primarySoft: '#F4F4F5',
  secondary: '#3F3F46',
  secondaryContainer: '#E4E4E7',
  tertiary: '#2563EB',
  error: '#EF4444',
  errorContainer: '#FEE2E2',
  errorDark: '#991B1B',
  surface: '#FFFFFF',
  surfaceLowest: '#FCFCFD',
  surfaceLow: '#FAFAFA',
  surfaceContainer: '#F4F4F5',
  surfaceHigh: '#E4E4E7',
  surfaceHighest: '#D4D4D8',
  outline: '#E4E4E7',
  onPrimary: '#FAFAFA',
  onSurface: '#09090B',
  muted: '#71717A',
  ring: '#A1A1AA',
  success: '#16A34A',
  successBg: '#DCFCE7',
} as const;

const t = createTextHelper('Inter', SHADCN_C.onSurface);

const shadowXs: DropShadowEffect = {
  visible: true,
  x: 0,
  y: 1,
  blur: 2,
  spread: 0,
  color: '#09090B',
  opacity: 0.05,
};

const shadowPopover: DropShadowEffect[] = [
  { visible: true, x: 0, y: 1, blur: 3, spread: 0, color: '#09090B', opacity: 0.06 },
  { visible: true, x: 0, y: 8, blur: 20, spread: 0, color: '#09090B', opacity: 0.08 },
];

export const SHADCN_UI_KIT: KitDefinition = {
  version: 1,
  id: 'shadcn-ui',
  name: 'shadcn/ui',
  description:
    'Developer-first Radix + Tailwind UI kit: crisp 1px Zinc borders, 6px–10px radii, Command menu, OTP input, Data Table, and Sonner toast.',
  tokens: [
    { name: 'Primary', role: 'primary', hex: SHADCN_C.primary, onHex: SHADCN_C.onPrimary },
    { name: 'Primary Soft', role: 'primary-soft', hex: SHADCN_C.primarySoft, onHex: SHADCN_C.primary },
    { name: 'Secondary', role: 'secondary', hex: SHADCN_C.secondary, onHex: SHADCN_C.onPrimary },
    { name: 'Secondary Container', role: 'secondary-container', hex: SHADCN_C.secondaryContainer, onHex: SHADCN_C.primary },
    { name: 'Tertiary', role: 'tertiary', hex: SHADCN_C.tertiary, onHex: '#FFFFFF' },
    { name: 'Error', role: 'error', hex: SHADCN_C.error, onHex: '#FFFFFF' },
    { name: 'Error Container', role: 'error-container', hex: SHADCN_C.errorContainer, onHex: SHADCN_C.errorDark },
    { name: 'Surface', role: 'surface', hex: SHADCN_C.surface, onHex: SHADCN_C.onSurface },
    { name: 'Surface Lowest', role: 'surface-lowest', hex: SHADCN_C.surfaceLowest, onHex: SHADCN_C.onSurface },
    { name: 'Surface Low', role: 'surface-low', hex: SHADCN_C.surfaceLow, onHex: SHADCN_C.onSurface },
    { name: 'Surface Container', role: 'surface-container', hex: SHADCN_C.surfaceContainer, onHex: SHADCN_C.primary },
    { name: 'Surface High', role: 'surface-high', hex: SHADCN_C.surfaceHigh, onHex: SHADCN_C.primary },
    { name: 'Surface Highest', role: 'surface-highest', hex: SHADCN_C.surfaceHighest, onHex: SHADCN_C.onSurface },
    { name: 'Outline', role: 'outline', hex: SHADCN_C.outline, onHex: SHADCN_C.muted },
  ],
  items: [
    /* ============================== BUTTONS =============================== */
    makeKitItem(
      'shadcn-btn-primary',
      'Primary Button',
      'Buttons',
      116,
      36,
      { rootName: 'shadcn / Button Primary', r: 6, fill: SHADCN_C.primary, shadow: shadowXs },
      [t('Label', 'Get Started', 0, 0, 116, 36, { size: 13, weight: 500, color: SHADCN_C.onPrimary, align: 'center' })]
    ),
    makeKitItem(
      'shadcn-btn-secondary',
      'Secondary Button',
      'Buttons',
      110,
      36,
      { rootName: 'shadcn / Button Secondary', r: 6, fill: SHADCN_C.surfaceContainer },
      [t('Label', 'Secondary', 0, 0, 110, 36, { size: 13, weight: 500, color: SHADCN_C.primary, align: 'center' })]
    ),
    makeKitItem(
      'shadcn-btn-outline',
      'Outline Button',
      'Buttons',
      104,
      36,
      {
        rootName: 'shadcn / Button Outline',
        r: 6,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
        shadow: shadowXs,
      },
      [t('Label', 'Outline', 0, 0, 104, 36, { size: 13, weight: 500, align: 'center' })]
    ),
    makeKitItem(
      'shadcn-btn-destructive',
      'Destructive Button',
      'Buttons',
      128,
      36,
      { rootName: 'shadcn / Button Destructive', r: 6, fill: SHADCN_C.error, shadow: shadowXs },
      [t('Label', 'Delete Project', 0, 0, 128, 36, { size: 13, weight: 500, color: '#FFFFFF', align: 'center' })]
    ),
    makeKitItem(
      'shadcn-btn-icon',
      'Icon Action Button',
      'Buttons',
      132,
      36,
      { rootName: 'shadcn / Button Icon', r: 6, fill: SHADCN_C.primary, shadow: shadowXs },
      [
        ...plusIcons('Plus', 14, 13, 10, SHADCN_C.onPrimary, 1.6),
        t('Label', 'New Project', 32, 0, 88, 36, { size: 13, weight: 500, color: SHADCN_C.onPrimary }),
      ]
    ),

    /* ========================= INPUTS & CONTROLS ========================== */
    makeKitItem(
      'shadcn-input',
      'Input with Label',
      'Inputs',
      268,
      78,
      { rootName: 'shadcn / Input Field' },
      [
        t('Label', 'Email', 0, 0, 268, 18, { size: 13, weight: 500, vAlign: 'top' }),
        rectNode('Input Box', 0, 22, 268, 36, {
          fill: SHADCN_C.surface,
          strokeColor: SHADCN_C.outline,
          strokeWidth: 1,
          r: 6,
          shadow: shadowXs,
        }),
        t('Placeholder', 'name@company.com', 12, 22, 244, 36, { size: 13, weight: 400, color: SHADCN_C.muted }),
        t('Helper', 'Enter your work email address.', 0, 62, 268, 16, {
          size: 12,
          weight: 400,
          color: SHADCN_C.muted,
          vAlign: 'top',
        }),
      ]
    ),
    makeKitItem(
      'shadcn-select',
      'Select Trigger',
      'Inputs',
      220,
      36,
      {
        rootName: 'shadcn / Select',
        r: 6,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
        shadow: shadowXs,
      },
      [
        t('Value', 'Select a framework', 12, 0, 176, 36, { size: 13, weight: 400, color: SHADCN_C.muted }),
        chevronDownIcon('Chevron', 196, 15, SHADCN_C.muted, 1.5, 9),
      ]
    ),
    makeKitItem(
      'shadcn-input-otp',
      'Input OTP',
      'Inputs',
      248,
      62,
      { rootName: 'shadcn / Input OTP' },
      [
        t('Label', 'One-Time Password', 0, 0, 248, 16, { size: 12, weight: 500, vAlign: 'top' }),
        ...[0, 1, 2].map((i) =>
          rectNode(`Slot ${i + 1}`, i * 36, 20, 36, 42, {
            fill: SHADCN_C.surface,
            strokeColor: i === 2 ? SHADCN_C.primary : SHADCN_C.outline,
            strokeWidth: i === 2 ? 1.5 : 1,
            cornerRadii: i === 0 ? [6, 0, 0, 6] : i === 2 ? [0, 6, 6, 0] : [0, 0, 0, 0],
          })
        ),
        t('D1', '4', 0, 20, 36, 42, { family: 'JetBrains Mono', size: 15, weight: 500, align: 'center' }),
        t('D2', '2', 36, 20, 36, 42, { family: 'JetBrains Mono', size: 15, weight: 500, align: 'center' }),
        rectNode('Caret', 89, 31, 1.5, 20, { fill: SHADCN_C.primary }),
        rectNode('Dash', 119, 40, 10, 2, { fill: SHADCN_C.muted, r: 1 }),
        ...[0, 1, 2].map((i) =>
          rectNode(`Slot ${i + 4}`, 140 + i * 36, 20, 36, 42, {
            fill: SHADCN_C.surface,
            strokeColor: SHADCN_C.outline,
            strokeWidth: 1,
            cornerRadii: i === 0 ? [6, 0, 0, 6] : i === 2 ? [0, 6, 6, 0] : [0, 0, 0, 0],
          })
        ),
        t('D4', '•', 140, 20, 36, 42, { family: 'JetBrains Mono', size: 15, weight: 500, color: SHADCN_C.muted, align: 'center' }),
        t('D5', '•', 176, 20, 36, 42, { family: 'JetBrains Mono', size: 15, weight: 500, color: SHADCN_C.muted, align: 'center' }),
        t('D6', '•', 212, 20, 36, 42, { family: 'JetBrains Mono', size: 15, weight: 500, color: SHADCN_C.muted, align: 'center' }),
      ]
    ),
    makeKitItem(
      'shadcn-textarea',
      'Textarea Field',
      'Inputs',
      268,
      102,
      { rootName: 'shadcn / Textarea' },
      [
        t('Label', 'Bio', 0, 0, 268, 18, { size: 13, weight: 500, vAlign: 'top' }),
        rectNode('Area', 0, 22, 268, 80, {
          fill: SHADCN_C.surface,
          strokeColor: SHADCN_C.outline,
          strokeWidth: 1,
          r: 6,
          shadow: shadowXs,
        }),
        t('Placeholder', 'Tell us a little bit about yourself...', 12, 32, 244, 58, {
          size: 13,
          weight: 400,
          color: SHADCN_C.muted,
          vAlign: 'top',
        }),
      ]
    ),

    /* ============================= SELECTION ============================== */
    makeKitItem(
      'shadcn-checkbox',
      'Checkbox with Text',
      'Selection',
      248,
      40,
      { rootName: 'shadcn / Checkbox' },
      [
        rectNode('Box', 0, 2, 16, 16, { fill: SHADCN_C.primary, r: 4 }),
        checkIcon('Check', 4, 6, SHADCN_C.onPrimary, 1.7, 8),
        t('Label', 'Accept terms and conditions', 26, 0, 222, 18, { size: 13, weight: 500, vAlign: 'top' }),
        t('Sub', 'You agree to our Terms of Service.', 26, 20, 222, 16, {
          size: 12,
          weight: 400,
          color: SHADCN_C.muted,
          vAlign: 'top',
        }),
      ]
    ),
    makeKitItem(
      'shadcn-switch',
      'Switch Setting Card',
      'Selection',
      292,
      64,
      {
        rootName: 'shadcn / Switch Card',
        r: 8,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
      },
      [
        t('Title', 'Marketing emails', 14, 12, 200, 18, { size: 13, weight: 500, vAlign: 'top' }),
        t('Desc', 'Receive emails about new products.', 14, 32, 206, 16, {
          size: 12,
          weight: 400,
          color: SHADCN_C.muted,
          vAlign: 'top',
        }),
        rectNode('Track', 236, 20, 42, 24, { fill: SHADCN_C.primary, r: 12 }),
        circleNode('Thumb', 256, 22, 20, { fill: SHADCN_C.surface, shadow: shadowXs }),
      ]
    ),
    makeKitItem(
      'shadcn-radio-group',
      'Radio Group',
      'Selection',
      180,
      84,
      { rootName: 'shadcn / Radio Group' },
      [
        ...['Default', 'Comfortable', 'Compact'].flatMap((label, idx) => {
          const y = idx * 30;
          const active = idx === 0;
          return [
            circleNode(`Ring ${idx}`, 0, y + 2, 16, {
              fill: SHADCN_C.surface,
              strokeColor: active ? SHADCN_C.primary : SHADCN_C.ring,
              strokeWidth: 1.5,
            }),
            ...(active ? [circleNode('Dot', 4, y + 6, 8, { fill: SHADCN_C.primary })] : []),
            t(`Label ${idx}`, label, 26, y, 150, 20, { size: 13, weight: active ? 500 : 400 }),
          ];
        }),
      ]
    ),
    makeKitItem(
      'shadcn-slider',
      'Slider',
      'Selection',
      240,
      24,
      { rootName: 'shadcn / Slider' },
      [
        rectNode('Track', 0, 9, 240, 6, { fill: SHADCN_C.surfaceContainer, r: 3 }),
        rectNode('Range', 0, 9, 152, 6, { fill: SHADCN_C.primary, r: 3 }),
        circleNode('Thumb', 143, 3, 18, {
          fill: SHADCN_C.surface,
          strokeColor: SHADCN_C.primary,
          strokeWidth: 2,
          shadow: shadowXs,
        }),
      ]
    ),

    /* ============================= NAVIGATION ============================= */
    makeKitItem(
      'shadcn-tabs',
      'Tabs List',
      'Navigation',
      264,
      38,
      { rootName: 'shadcn / Tabs', r: 8, fill: SHADCN_C.surfaceContainer },
      [
        rectNode('Active Tab', 4, 4, 84, 30, { fill: SHADCN_C.surface, r: 6, shadow: shadowXs }),
        t('Tab 1', 'Account', 4, 4, 84, 30, { size: 13, weight: 500, align: 'center' }),
        t('Tab 2', 'Password', 90, 4, 86, 30, { size: 13, weight: 500, color: SHADCN_C.muted, align: 'center' }),
        t('Tab 3', 'Billing', 178, 4, 82, 30, { size: 13, weight: 500, color: SHADCN_C.muted, align: 'center' }),
      ]
    ),
    makeKitItem(
      'shadcn-breadcrumb',
      'Breadcrumb',
      'Navigation',
      250,
      24,
      { rootName: 'shadcn / Breadcrumb' },
      [
        t('Crumb 1', 'Home', 0, 0, 40, 24, { size: 13, weight: 400, color: SHADCN_C.muted }),
        chevronRightIcon('Sep 1', 46, 8, SHADCN_C.muted, 1.4, 8),
        t('Crumb 2', 'Components', 60, 0, 82, 24, { size: 13, weight: 400, color: SHADCN_C.muted }),
        chevronRightIcon('Sep 2', 148, 8, SHADCN_C.muted, 1.4, 8),
        t('Crumb 3', 'Data Table', 162, 0, 88, 24, { size: 13, weight: 500 }),
      ]
    ),
    makeKitItem(
      'shadcn-pagination',
      'Pagination',
      'Navigation',
      284,
      36,
      { rootName: 'shadcn / Pagination' },
      [
        chevronLeftIcon('Prev Arrow', 8, 13, SHADCN_C.onSurface, 1.5, 9),
        t('Prev', 'Previous', 20, 0, 56, 36, { size: 13, weight: 500 }),
        t('P1', '1', 82, 0, 32, 36, { size: 13, weight: 500, align: 'center' }),
        rectNode('Active Page', 118, 2, 32, 32, {
          fill: SHADCN_C.surface,
          strokeColor: SHADCN_C.outline,
          strokeWidth: 1,
          r: 6,
          shadow: shadowXs,
        }),
        t('P2', '2', 118, 2, 32, 32, { size: 13, weight: 600, align: 'center' }),
        t('P3', '3', 154, 0, 32, 36, { size: 13, weight: 500, align: 'center' }),
        t('Ellipsis', '···', 188, 0, 24, 36, { size: 13, weight: 500, color: SHADCN_C.muted, align: 'center' }),
        t('Next', 'Next', 222, 0, 36, 36, { size: 13, weight: 500, align: 'right' }),
        chevronRightIcon('Next Arrow', 266, 13, SHADCN_C.onSurface, 1.5, 9),
      ]
    ),
    makeKitItem(
      'shadcn-command',
      'Command Menu (⌘K)',
      'Navigation',
      320,
      198,
      {
        rootName: 'shadcn / Command',
        r: 10,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
        shadows: shadowPopover,
        clipContent: true,
      },
      [
        ...searchIcon('Search', 14, 14, SHADCN_C.muted, 1.5),
        t('Query', 'Type a command or search...', 36, 0, 224, 42, { size: 13, weight: 400, color: SHADCN_C.muted }),
        rectNode('Kbd Esc', 274, 11, 32, 20, { fill: SHADCN_C.surfaceContainer, r: 4 }),
        t('Esc Text', 'ESC', 274, 11, 32, 20, { family: 'JetBrains Mono', size: 10, weight: 500, color: SHADCN_C.muted, align: 'center' }),
        hDivider('Header Div', 0, 42, 320, SHADCN_C.outline),
        t('Group Label', 'Suggestions', 14, 52, 140, 18, { size: 11, weight: 500, color: SHADCN_C.muted }),
        rectNode('Row Active', 6, 74, 308, 34, { fill: SHADCN_C.surfaceContainer, r: 6 }),
        t('Item 1', 'Calendar', 16, 74, 180, 34, { size: 13, weight: 500 }),
        t('Kbd 1', '⌘J', 274, 74, 30, 34, { family: 'JetBrains Mono', size: 11, weight: 500, color: SHADCN_C.muted, align: 'right' }),
        t('Item 2', 'Search Emoji', 16, 110, 180, 34, { size: 13, weight: 400 }),
        t('Kbd 2', '⌘E', 274, 110, 30, 34, { family: 'JetBrains Mono', size: 11, weight: 500, color: SHADCN_C.muted, align: 'right' }),
        hDivider('Mid Div', 0, 150, 320, SHADCN_C.outline),
        t('Item 3', 'Settings & Billing', 16, 156, 200, 34, { size: 13, weight: 400 }),
        t('Kbd 3', '⌘,', 274, 156, 30, 34, { family: 'JetBrains Mono', size: 11, weight: 500, color: SHADCN_C.muted, align: 'right' }),
      ]
    ),

    /* ============================ CARDS & DATA ============================ */
    makeKitItem(
      'shadcn-card-auth',
      'Login Card',
      'Cards',
      312,
      256,
      {
        rootName: 'shadcn / Login Card',
        r: 10,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
        shadows: shadowPopover,
      },
      [
        t('Title', 'Sign in', 20, 18, 272, 24, { size: 18, weight: 600, ls: -0.3, vAlign: 'top' }),
        t('Subtitle', 'Enter your email below to access your account', 20, 44, 272, 18, {
          size: 12,
          weight: 400,
          color: SHADCN_C.muted,
          vAlign: 'top',
        }),
        t('Email Lbl', 'Email', 20, 74, 272, 16, { size: 12, weight: 500, vAlign: 'top' }),
        rectNode('Email Box', 20, 94, 272, 34, {
          fill: SHADCN_C.surface,
          strokeColor: SHADCN_C.outline,
          strokeWidth: 1,
          r: 6,
        }),
        t('Email Val', 'm@example.com', 30, 94, 252, 34, { size: 13, weight: 400, color: SHADCN_C.muted }),
        t('Pass Lbl', 'Password', 20, 138, 160, 16, { size: 12, weight: 500, vAlign: 'top' }),
        t('Forgot', 'Forgot password?', 172, 138, 120, 16, {
          size: 11,
          weight: 500,
          color: SHADCN_C.muted,
          align: 'right',
          vAlign: 'top',
        }),
        rectNode('Pass Box', 20, 158, 272, 34, {
          fill: SHADCN_C.surface,
          strokeColor: SHADCN_C.outline,
          strokeWidth: 1,
          r: 6,
        }),
        t('Pass Dots', '••••••••••', 30, 158, 252, 34, { size: 14, weight: 500, color: SHADCN_C.muted }),
        rectNode('Submit Btn', 20, 204, 272, 34, { fill: SHADCN_C.primary, r: 6 }),
        t('Submit Lbl', 'Login', 20, 204, 272, 34, {
          size: 13,
          weight: 500,
          color: SHADCN_C.onPrimary,
          align: 'center',
        }),
      ]
    ),
    makeKitItem(
      'shadcn-data-table',
      'Data Table',
      'Data',
      380,
      188,
      {
        rootName: 'shadcn / Data Table',
        r: 8,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
        clipContent: true,
      },
      [
        rectNode('Header Bg', 0, 0, 380, 40, { fill: SHADCN_C.surfaceLow }),
        hDivider('Header Line', 0, 40, 380, SHADCN_C.outline),
        t('Col 1', 'Invoice', 16, 0, 88, 40, { size: 12, weight: 500, color: SHADCN_C.muted }),
        t('Col 2', 'Status', 112, 0, 80, 40, { size: 12, weight: 500, color: SHADCN_C.muted }),
        t('Col 3', 'Method', 202, 0, 96, 40, { size: 12, weight: 500, color: SHADCN_C.muted }),
        t('Col 4', 'Amount', 300, 0, 64, 40, { size: 12, weight: 500, color: SHADCN_C.muted, align: 'right' }),
        ...[
          { id: 'INV001', status: 'Paid', method: 'Credit Card', amt: '$250.00', paid: true },
          { id: 'INV002', status: 'Pending', method: 'PayPal', amt: '$150.00', paid: false },
          { id: 'INV003', status: 'Paid', method: 'Bank Transfer', amt: '$350.00', paid: true },
        ].flatMap((row, idx) => {
          const y = 40 + idx * 48;
          return [
            ...(idx < 2 ? [hDivider(`Row Div ${idx}`, 0, y + 48, 380, SHADCN_C.outline)] : []),
            t(`Id ${idx}`, row.id, 16, y, 88, 48, { family: 'JetBrains Mono', size: 12, weight: 500 }),
            rectNode(`Badge ${idx}`, 112, y + 13, row.paid ? 44 : 62, 22, {
              fill: row.paid ? SHADCN_C.primary : SHADCN_C.surfaceContainer,
              r: 11,
            }),
            t(`Status ${idx}`, row.status, 112, y + 13, row.paid ? 44 : 62, 22, {
              size: 11,
              weight: 500,
              color: row.paid ? SHADCN_C.onPrimary : SHADCN_C.primary,
              align: 'center',
            }),
            t(`Method ${idx}`, row.method, 202, y, 96, 48, { size: 12, weight: 400, color: SHADCN_C.muted }),
            t(`Amt ${idx}`, row.amt, 296, y, 68, 48, {
              family: 'JetBrains Mono',
              size: 12,
              weight: 500,
              align: 'right',
            }),
          ];
        }),
      ]
    ),
    makeKitItem(
      'shadcn-badges',
      'Badge Variants',
      'Data',
      292,
      26,
      { rootName: 'shadcn / Badges' },
      [
        rectNode('Default', 0, 0, 64, 24, { fill: SHADCN_C.primary, r: 12 }),
        t('Default Lbl', 'Default', 0, 0, 64, 24, { size: 11, weight: 600, color: SHADCN_C.onPrimary, align: 'center' }),
        rectNode('Secondary', 72, 0, 76, 24, { fill: SHADCN_C.surfaceContainer, r: 12 }),
        t('Sec Lbl', 'Secondary', 72, 0, 76, 24, { size: 11, weight: 600, align: 'center' }),
        rectNode('Destructive', 156, 0, 76, 24, { fill: SHADCN_C.error, r: 12 }),
        t('Dest Lbl', 'Error', 156, 0, 76, 24, { size: 11, weight: 600, color: '#FFFFFF', align: 'center' }),
        rectNode('Outline', 240, 0, 52, 24, { fill: SHADCN_C.surface, strokeColor: SHADCN_C.outline, strokeWidth: 1, r: 12 }),
        t('Out Lbl', 'Beta', 240, 0, 52, 24, { size: 11, weight: 500, align: 'center' }),
      ]
    ),

    /* ======================== OVERLAYS & FEEDBACK ========================= */
    makeKitItem(
      'shadcn-alert',
      'Alert Callout',
      'Feedback',
      320,
      70,
      {
        rootName: 'shadcn / Alert',
        r: 8,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
      },
      [
        pathNode(
          'Terminal Icon',
          16,
          17,
          14,
          12,
          [
            { x: 0, y: 2 },
            { x: 5, y: 6 },
            { x: 0, y: 10 },
          ],
          { strokeColor: SHADCN_C.onSurface, strokeWidth: 1.6 }
        ),
        rectNode('Terminal Line', 24, 27, 6, 1.8, { fill: SHADCN_C.onSurface, r: 0.9 }),
        t('Title', 'Heads up!', 40, 14, 260, 18, { size: 13, weight: 600, vAlign: 'top' }),
        t('Body', 'You can add components to your app via CLI.', 40, 34, 264, 20, {
          size: 12,
          weight: 400,
          color: SHADCN_C.muted,
          vAlign: 'top',
        }),
      ]
    ),
    makeKitItem(
      'shadcn-dialog',
      'Alert Dialog',
      'Overlays',
      340,
      166,
      {
        rootName: 'shadcn / Alert Dialog',
        r: 10,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
        shadows: shadowPopover,
      },
      [
        t('Title', 'Are you absolutely sure?', 22, 20, 296, 22, { size: 16, weight: 600, ls: -0.2, vAlign: 'top' }),
        t('Body', 'This action cannot be undone. This will\npermanently delete your account and data.', 22, 48, 296, 54, {
          size: 13,
          weight: 400,
          color: SHADCN_C.muted,
          lh: 1.4,
          vAlign: 'top',
        }),
        rectNode('Cancel Btn', 158, 112, 74, 34, {
          fill: SHADCN_C.surface,
          strokeColor: SHADCN_C.outline,
          strokeWidth: 1,
          r: 6,
        }),
        t('Cancel Lbl', 'Cancel', 158, 112, 74, 34, { size: 13, weight: 500, align: 'center' }),
        rectNode('Continue Btn', 240, 112, 80, 34, { fill: SHADCN_C.primary, r: 6 }),
        t('Continue Lbl', 'Continue', 240, 112, 80, 34, {
          size: 13,
          weight: 500,
          color: SHADCN_C.onPrimary,
          align: 'center',
        }),
      ]
    ),
    makeKitItem(
      'shadcn-toast',
      'Sonner Toast',
      'Feedback',
      312,
      64,
      {
        rootName: 'shadcn / Sonner Toast',
        r: 8,
        fill: SHADCN_C.surface,
        strokeColor: SHADCN_C.outline,
        strokeWidth: 1,
        shadows: shadowPopover,
      },
      [
        t('Title', 'Event has been created', 16, 13, 210, 18, { size: 13, weight: 600, vAlign: 'top' }),
        t('Subtitle', 'Sunday, December 13 at 7:00 PM', 16, 33, 210, 16, {
          size: 12,
          weight: 400,
          color: SHADCN_C.muted,
          vAlign: 'top',
        }),
        rectNode('Undo Pill', 242, 18, 54, 28, { fill: SHADCN_C.primary, r: 6 }),
        t('Undo Lbl', 'Undo', 242, 18, 54, 28, { size: 12, weight: 500, color: SHADCN_C.onPrimary, align: 'center' }),
      ]
    ),

    /* ============================= ACCORDION ============================== */
    makeKitItem(
      'shadcn-accordion',
      'Accordion',
      'Data',
      320,
      192,
      { rootName: 'shadcn / Accordion', r: 8, fill: SHADCN_C.surface },
      [
        { ...t('Q1', 'Is it accessible?', 0, 0, 288, 44, { size: 13, weight: 500 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...chevronUpIcon('Chev 1', 302, 19, SHADCN_C.muted, 1.5, 9), constraints: { horizontal: 'right', vertical: 'top' } },
        {
          ...t('A1', 'Yes. It adheres to the WAI-ARIA design pattern.', 0, 42, 304, 42, {
            size: 13,
            weight: 400,
            color: SHADCN_C.muted,
            lh: 1.4,
            vAlign: 'top',
          }),
          constraints: { horizontal: 'left-right', vertical: 'top-bottom' },
        },
        { ...hDivider('Div 1', 0, 95, 320, SHADCN_C.outline), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...t('Q2', 'Is it styled?', 0, 96, 288, 48, { size: 13, weight: 500 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronDownIcon('Chev 2', 302, 117, SHADCN_C.muted, 1.5, 9), constraints: { horizontal: 'right', vertical: 'bottom' } },
        { ...hDivider('Div 2', 0, 143, 320, SHADCN_C.outline), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...t('Q3', 'Is it animated?', 0, 144, 288, 48, { size: 13, weight: 500 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronDownIcon('Chev 3', 302, 165, SHADCN_C.muted, 1.5, 9), constraints: { horizontal: 'right', vertical: 'bottom' } },
        { ...hDivider('Div 3', 0, 191, 320, SHADCN_C.outline), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
      ]
    ),
    makeKitItem(
      'shadcn-collapsible',
      'Collapsible',
      'Data',
      300,
      168,
      { rootName: 'shadcn / Collapsible', r: 8, fill: SHADCN_C.surface },
      [
        { ...t('Title', '@peduarte starred 3 repositories', 0, 6, 254, 24, { size: 13, weight: 600 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        {
          ...rectNode('Toggle Btn', 270, 2, 28, 28, {
            fill: SHADCN_C.surface,
            strokeColor: SHADCN_C.outline,
            strokeWidth: 1,
            r: 6,
            shadow: shadowXs,
          }),
          constraints: { horizontal: 'right', vertical: 'top' },
        },
        { ...chevronUpIcon('Toggle Up', 280, 10, SHADCN_C.onSurface, 1.4, 8), constraints: { horizontal: 'right', vertical: 'top' } },
        { ...chevronDownIcon('Toggle Down', 280, 18, SHADCN_C.onSurface, 1.4, 8), constraints: { horizontal: 'right', vertical: 'top' } },
        ...[
          '@radix-ui/primitives',
          '@radix-ui/colors',
          '@stitches/react',
        ].flatMap((repo, idx) => {
          const y = 40 + idx * 42;
          return [
            {
              ...rectNode(`Row ${idx + 1}`, 0, y, 300, 36, {
                fill: SHADCN_C.surface,
                strokeColor: SHADCN_C.outline,
                strokeWidth: 1,
                r: 6,
              }),
              constraints: { horizontal: 'left-right', vertical: 'top' } as const,
            },
            {
              ...t(`Repo ${idx + 1}`, repo, 14, y, 272, 36, {
                family: 'JetBrains Mono',
                size: 12,
                weight: 500,
              }),
              constraints: { horizontal: 'left-right', vertical: 'top' } as const,
            },
          ];
        }),
      ]
    ),

    /* ============================ FOUNDATIONS ============================= */
    makeFoundationsItem({
      id: 'shadcn-foundations',
      rootName: 'shadcn / Color Foundations',
      heading: 'SHADCN/UI ZINC TOKENS',
      fontFamily: 'Inter',
      surface: SHADCN_C.surface,
      outline: SHADCN_C.outline,
      textPrimary: SHADCN_C.onSurface,
      textMuted: SHADCN_C.muted,
      radius: 8,
      swatches: [
        { label: 'Primary', hex: SHADCN_C.primary },
        { label: 'Secondary', hex: SHADCN_C.secondary },
        { label: 'Muted', hex: SHADCN_C.surfaceContainer, border: SHADCN_C.outline },
        { label: 'Border', hex: SHADCN_C.outline },
        { label: 'Focus', hex: SHADCN_C.tertiary },
        { label: 'Error', hex: SHADCN_C.error },
      ],
    }),
  ],
};
