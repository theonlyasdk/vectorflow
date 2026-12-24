import type { DropShadowEffect } from '../types';
import {
  chevronDownIcon,
  chevronLeftIcon,
  chevronRightIcon,
  createTextHelper,
  hDivider,
  makeFoundationsItem,
  makeKitItem,
  plusIcons,
  searchIcon,
} from './helpers';
import { circleNode, KitDefinition, pathNode, rectNode } from './types';

/**
 * Apple Human Interface Guidelines (iOS & macOS) Light mode semantic colors.
 */
export const HIG_C = {
  primary: '#007AFF',
  primarySoft: '#E5F1FF',
  secondary: '#5856D6',
  secondaryContainer: '#E5E5EA',
  tertiary: '#34C759',
  error: '#FF3B30',
  errorContainer: '#FFE5E3',
  errorDark: '#D70015',
  surface: '#F2F2F7',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#F9F9FB',
  surfaceContainer: '#E5E5EA',
  surfaceHigh: '#D1D1D6',
  surfaceHighest: '#C7C7CC',
  outline: '#C6C6C8',
  onPrimary: '#FFFFFF',
  onSurface: '#1C1C1E',
  secondaryLabel: '#8E8E93',
  orange: '#FF9500',
  teal: '#30B0C7',
  trafficRed: '#FF5F57',
  trafficYellow: '#FEBC2E',
  trafficGreen: '#28C840',
} as const;

const t = createTextHelper('Inter', HIG_C.onSurface);

const shadowThumb: DropShadowEffect = {
  visible: true,
  x: 0,
  y: 2,
  blur: 5,
  spread: 0,
  color: '#000000',
  opacity: 0.16,
};

const shadowGlass: DropShadowEffect[] = [
  { visible: true, x: 0, y: 2, blur: 6, spread: 0, color: '#000000', opacity: 0.06 },
  { visible: true, x: 0, y: 12, blur: 28, spread: 0, color: '#000000', opacity: 0.11 },
];

export const APPLE_HIG_KIT: KitDefinition = {
  version: 1,
  id: 'apple-hig',
  name: 'Apple HIG',
  description:
    'Apple Human Interface Guidelines (iOS & macOS): systemBlue, grouped backgrounds, frosted translucency, capsule buttons, switches, and squircle widgets.',
  tokens: [
    { name: 'systemBlue', role: 'primary', hex: HIG_C.primary, onHex: HIG_C.onPrimary },
    { name: 'Blue Tint', role: 'primary-soft', hex: HIG_C.primarySoft, onHex: HIG_C.primary },
    { name: 'systemIndigo', role: 'secondary', hex: HIG_C.secondary, onHex: HIG_C.onPrimary },
    { name: 'systemGray5', role: 'secondary-container', hex: HIG_C.secondaryContainer, onHex: HIG_C.onSurface },
    { name: 'systemGreen', role: 'tertiary', hex: HIG_C.tertiary, onHex: HIG_C.onPrimary },
    { name: 'systemRed', role: 'error', hex: HIG_C.error, onHex: HIG_C.onPrimary },
    { name: 'Red Tint', role: 'error-container', hex: HIG_C.errorContainer, onHex: HIG_C.errorDark },
    { name: 'Grouped Bg', role: 'surface', hex: HIG_C.surface, onHex: HIG_C.onSurface },
    { name: 'systemBackground', role: 'surface-lowest', hex: HIG_C.surfaceLowest, onHex: HIG_C.onSurface },
    { name: 'Chrome Bar', role: 'surface-low', hex: HIG_C.surfaceLow, onHex: HIG_C.onSurface },
    { name: 'Gray 5', role: 'surface-container', hex: HIG_C.surfaceContainer, onHex: HIG_C.onSurface },
    { name: 'systemGray4', role: 'surface-high', hex: HIG_C.surfaceHigh, onHex: HIG_C.onSurface },
    { name: 'systemGray3', role: 'surface-highest', hex: HIG_C.surfaceHighest, onHex: HIG_C.onSurface },
    { name: 'Separator', role: 'outline', hex: HIG_C.outline, onHex: HIG_C.secondaryLabel },
  ],
  items: [
    /* ============================== BUTTONS =============================== */
    makeKitItem(
      'hig-btn-filled',
      'Filled Capsule Button',
      'Buttons',
      128,
      44,
      { rootName: 'HIG / Filled Button', r: 22, fill: HIG_C.primary },
      [t('Label', 'Continue', 0, 0, 128, 44, { size: 15, weight: 600, color: HIG_C.onPrimary, align: 'center', ls: -0.2 })]
    ),
    makeKitItem(
      'hig-btn-tinted',
      'Tinted Button',
      'Buttons',
      116,
      44,
      { rootName: 'HIG / Tinted Button', r: 22, fill: HIG_C.primarySoft },
      [t('Label', 'Get App', 0, 0, 116, 44, { size: 15, weight: 600, color: HIG_C.primary, align: 'center', ls: -0.2 })]
    ),
    makeKitItem(
      'hig-btn-gray',
      'Gray Capsule Button',
      'Buttons',
      112,
      44,
      { rootName: 'HIG / Gray Button', r: 22, fill: HIG_C.surfaceContainer },
      [t('Label', 'Edit', 0, 0, 112, 44, { size: 15, weight: 600, align: 'center', ls: -0.2 })]
    ),
    makeKitItem(
      'hig-btn-destructive',
      'Destructive Button',
      'Buttons',
      124,
      44,
      { rootName: 'HIG / Destructive Button', r: 22, fill: HIG_C.errorContainer },
      [t('Label', 'Remove', 0, 0, 124, 44, { size: 15, weight: 600, color: HIG_C.error, align: 'center', ls: -0.2 })]
    ),
    makeKitItem(
      'hig-macos-push',
      'macOS Push Button',
      'Buttons',
      104,
      28,
      {
        rootName: 'HIG / macOS Push',
        r: 6,
        fill: HIG_C.surfaceLowest,
        strokeColor: HIG_C.outline,
        strokeWidth: 0.75,
        shadow: { visible: true, x: 0, y: 1, blur: 2, spread: 0, color: '#000000', opacity: 0.08 },
      },
      [t('Label', 'Save Changes', 0, 0, 104, 28, { size: 12, weight: 500, align: 'center' })]
    ),

    /* ========================= INPUTS & SELECTION ========================= */
    makeKitItem(
      'hig-search-field',
      'iOS Search Field',
      'Inputs',
      312,
      36,
      { rootName: 'HIG / Search Field', r: 10, fill: HIG_C.surfaceContainer },
      [
        ...searchIcon('Search', 11, 11, HIG_C.secondaryLabel, 1.5),
        t('Placeholder', 'Search', 30, 0, 240, 36, { size: 15, weight: 400, color: HIG_C.secondaryLabel }),
        rectNode('Mic Capsule', 292, 10, 6, 10, { fill: HIG_C.secondaryLabel, r: 3 }),
        pathNode('Mic Stand', 290, 16, 10, 6, [{ x: 0, y: 0 }, { x: 0, y: 4 }, { x: 10, y: 4 }, { x: 10, y: 0 }], {
          strokeColor: HIG_C.secondaryLabel,
          strokeWidth: 1.3,
        }),
        rectNode('Mic Base', 294.3, 21, 1.4, 3, { fill: HIG_C.secondaryLabel }),
      ]
    ),
    makeKitItem(
      'hig-switch',
      'iOS Toggle Switch',
      'Selection',
      116,
      32,
      { rootName: 'HIG / Switch Pair' },
      [
        rectNode('On Track', 0, 0, 51, 31, { fill: HIG_C.tertiary, r: 15.5 }),
        circleNode('On Thumb', 22, 2, 27, { fill: HIG_C.surfaceLowest, shadow: shadowThumb }),
        rectNode('Off Track', 64, 0, 51, 31, { fill: HIG_C.surfaceContainer, r: 15.5 }),
        circleNode('Off Thumb', 66, 2, 27, { fill: HIG_C.surfaceLowest, shadow: shadowThumb }),
      ]
    ),
    makeKitItem(
      'hig-segmented',
      'Segmented Picker',
      'Selection',
      264,
      32,
      { rootName: 'HIG / Segmented Picker', r: 8, fill: HIG_C.surfaceContainer },
      [
        rectNode('Active Pill', 2, 2, 86, 28, { fill: HIG_C.surfaceLowest, r: 6.5, shadow: shadowThumb }),
        t('Seg 1', 'Day', 2, 2, 86, 28, { size: 12, weight: 600, align: 'center' }),
        t('Seg 2', 'Week', 89, 2, 86, 28, { size: 12, weight: 500, align: 'center' }),
        t('Seg 3', 'Month', 176, 2, 86, 28, { size: 12, weight: 500, align: 'center' }),
      ]
    ),
    makeKitItem(
      'hig-slider',
      'iOS Slider',
      'Selection',
      240,
      28,
      { rootName: 'HIG / Slider' },
      [
        rectNode('Track', 0, 12, 240, 4, { fill: HIG_C.surfaceHigh, r: 2 }),
        rectNode('Fill', 0, 12, 146, 4, { fill: HIG_C.primary, r: 2 }),
        circleNode('Knob', 132, 1, 26, { fill: HIG_C.surfaceLowest, shadow: shadowThumb }),
      ]
    ),
    makeKitItem(
      'hig-stepper',
      'iOS Stepper',
      'Selection',
      94,
      32,
      { rootName: 'HIG / Stepper', r: 8, fill: HIG_C.surfaceContainer },
      [
        rectNode('Minus', 17, 15, 12, 1.8, { fill: HIG_C.onSurface, r: 0.9 }),
        rectNode('Divider', 46.5, 7, 1, 18, { fill: HIG_C.outline }),
        ...plusIcons('Plus', 65, 10, 12, HIG_C.onSurface, 1.8),
      ]
    ),

    /* ============================= NAVIGATION ============================= */
    makeKitItem(
      'hig-nav-bar',
      'iOS Navigation Bar',
      'Navigation',
      375,
      96,
      {
        rootName: 'HIG / Navigation Bar',
        fill: HIG_C.surfaceLow,
        fillOpacity: 0.94,
        backdropBlur: 16,
      },
      [
        chevronLeftIcon('Back Arrow', 14, 15, HIG_C.primary, 2, 12),
        t('Back Lbl', 'Library', 26, 8, 66, 26, { size: 15, weight: 400, color: HIG_C.primary }),
        ...plusIcons('Add', 344, 14, 14, HIG_C.primary, 1.8),
        t('Large Title', 'Settings', 16, 44, 240, 40, { size: 30, weight: 700, ls: -0.6, vAlign: 'middle' }),
        hDivider('Hairline', 0, 95, 375, HIG_C.outline, 1),
      ]
    ),
    makeKitItem(
      'hig-tab-bar',
      'iOS Floating Tab Bar',
      'Navigation',
      344,
      62,
      {
        rootName: 'HIG / Floating Tab Bar',
        r: 31,
        fill: HIG_C.surfaceLowest,
        fillOpacity: 0.88,
        backdropBlur: 18,
        strokeColor: HIG_C.outline,
        strokeWidth: 0.75,
        shadows: shadowGlass,
      },
      [
        rectNode('Active Pill', 8, 6, 84, 50, { fill: HIG_C.primarySoft, r: 25 }),
        circleNode('Tab 1 Dot', 43, 14, 14, { fill: HIG_C.primary }),
        t('Tab 1', 'Home', 8, 34, 84, 16, { size: 10, weight: 600, color: HIG_C.primary, align: 'center' }),
        circleNode('Tab 2 Dot', 124, 14, 14, { strokeColor: HIG_C.secondaryLabel, strokeWidth: 1.6 }),
        t('Tab 2', 'Browse', 92, 34, 80, 16, { size: 10, weight: 500, color: HIG_C.secondaryLabel, align: 'center' }),
        rectNode('Tab 3 Icon', 207, 14, 14, 14, { strokeColor: HIG_C.secondaryLabel, strokeWidth: 1.6, r: 3 }),
        t('Tab 3', 'Library', 174, 34, 80, 16, { size: 10, weight: 500, color: HIG_C.secondaryLabel, align: 'center' }),
        ...searchIcon('Tab 4', 289, 14, HIG_C.secondaryLabel, 1.6),
        t('Tab 4', 'Search', 256, 34, 80, 16, { size: 10, weight: 500, color: HIG_C.secondaryLabel, align: 'center' }),
      ]
    ),
    makeKitItem(
      'hig-macos-toolbar',
      'macOS Window Toolbar',
      'Navigation',
      420,
      52,
      {
        rootName: 'HIG / macOS Titlebar',
        r: 12,
        fill: HIG_C.surfaceLow,
        strokeColor: HIG_C.outline,
        strokeWidth: 1,
        shadows: shadowGlass,
      },
      [
        circleNode('Close', 18, 20, 12, { fill: HIG_C.trafficRed }),
        circleNode('Minimize', 38, 20, 12, { fill: HIG_C.trafficYellow }),
        circleNode('Zoom', 58, 20, 12, { fill: HIG_C.trafficGreen }),
        chevronLeftIcon('Back', 92, 21, HIG_C.secondaryLabel, 1.6, 10),
        chevronRightIcon('Forward', 112, 21, HIG_C.surfaceHighest, 1.6, 10),
        t('Title', 'Design System', 132, 12, 140, 28, { size: 13, weight: 600, ls: -0.1 }),
        rectNode('Toolbar Pill', 286, 12, 84, 28, { fill: HIG_C.surfaceContainer, r: 7 }),
        rectNode('Active Seg', 288, 14, 40, 24, { fill: HIG_C.surfaceLowest, r: 5.5, shadow: shadowThumb }),
        t('View 1', 'Grid', 288, 14, 40, 24, { size: 11, weight: 600, align: 'center' }),
        t('View 2', 'List', 328, 14, 40, 24, { size: 11, weight: 500, color: HIG_C.secondaryLabel, align: 'center' }),
        circleNode('Add Circle', 382, 14, 24, { fill: HIG_C.surfaceContainer }),
        ...plusIcons('Add Icon', 389, 21, 10, HIG_C.onSurface, 1.5),
      ]
    ),

    /* =========================== LISTS & CARDS ============================ */
    makeKitItem(
      'hig-grouped-list',
      'Grouped Settings List',
      'Lists',
      344,
      138,
      {
        rootName: 'HIG / Grouped List',
        r: 12,
        fill: HIG_C.surfaceLowest,
        clipContent: true,
      },
      [
        ...[
          { title: 'Wi-Fi', val: 'Studio 5G', badge: HIG_C.primary },
          { title: 'Bluetooth', val: 'On', badge: HIG_C.secondary },
          { title: 'Notifications', val: 'Banner', badge: HIG_C.error },
        ].flatMap((row, idx) => {
          const y = idx * 46;
          return [
            ...(idx > 0 ? [hDivider(`Div ${idx}`, 54, y, 290, HIG_C.surfaceContainer)] : []),
            rectNode(`Badge ${idx}`, 16, y + 9, 28, 28, { fill: row.badge, r: 7 }),
            circleNode(`Glyph ${idx}`, 25, y + 18, 10, { fill: HIG_C.onPrimary }),
            t(`Title ${idx}`, row.title, 56, y, 140, 46, { size: 15, weight: 400 }),
            t(`Val ${idx}`, row.val, 194, y, 120, 46, { size: 14, weight: 400, color: HIG_C.secondaryLabel, align: 'right' }),
            chevronRightIcon(`Chev ${idx}`, 324, y + 18, HIG_C.surfaceHighest, 1.8, 10),
          ];
        }),
      ]
    ),
    makeKitItem(
      'hig-notification',
      'Notification Banner',
      'Feedback',
      344,
      74,
      {
        rootName: 'HIG / Notification Banner',
        r: 20,
        fill: HIG_C.surfaceLowest,
        fillOpacity: 0.9,
        backdropBlur: 18,
        strokeColor: HIG_C.surfaceContainer,
        strokeWidth: 0.75,
        shadows: shadowGlass,
      },
      [
        rectNode('App Icon', 14, 15, 42, 42, { fill: HIG_C.tertiary, r: 11 }),
        rectNode('Bubble', 23, 24, 24, 18, { fill: HIG_C.onPrimary, r: 9 }),
        t('App Name', 'Messages', 68, 14, 180, 18, { size: 13, weight: 600, vAlign: 'top' }),
        t('Time', 'now', 260, 14, 68, 16, { size: 12, weight: 400, color: HIG_C.secondaryLabel, align: 'right', vAlign: 'top' }),
        t('Body', 'Design review starts in 10 minutes.', 68, 34, 258, 28, {
          size: 13,
          weight: 400,
          color: HIG_C.onSurface,
          lh: 1.3,
          vAlign: 'top',
        }),
      ]
    ),
    makeKitItem(
      'hig-widget-card',
      'Metric Widget (Small)',
      'Cards',
      164,
      164,
      {
        rootName: 'HIG / Small Widget',
        r: 24,
        fill: HIG_C.surfaceLowest,
        strokeColor: HIG_C.surfaceContainer,
        strokeWidth: 0.75,
        shadows: shadowGlass,
      },
      [
        t('Location', 'Cupertino', 16, 16, 132, 18, { size: 13, weight: 600, vAlign: 'top' }),
        circleNode('Sun', 124, 14, 24, { fill: HIG_C.orange }),
        t('Temp', '72°', 16, 38, 120, 52, { size: 42, weight: 400, ls: -1.5, vAlign: 'middle' }),
        t('Cond', 'Mostly Sunny', 16, 98, 132, 18, { size: 12, weight: 500, color: HIG_C.secondaryLabel, vAlign: 'top' }),
        rectNode('Range Track', 16, 128, 132, 6, { fill: HIG_C.surfaceContainer, r: 3 }),
        rectNode('Range Fill', 44, 128, 72, 6, { fill: HIG_C.orange, r: 3 }),
        t('HL', 'H:76°  L:54°', 16, 138, 132, 16, { size: 11, weight: 500, color: HIG_C.secondaryLabel, vAlign: 'top' }),
      ]
    ),
    makeKitItem(
      'hig-now-playing',
      'Media Now Playing',
      'Cards',
      344,
      78,
      {
        rootName: 'HIG / Now Playing',
        r: 18,
        fill: HIG_C.surfaceLowest,
        strokeColor: HIG_C.surfaceContainer,
        strokeWidth: 0.75,
        shadows: shadowGlass,
      },
      [
        rectNode('Artwork', 14, 14, 50, 50, { fill: HIG_C.secondary, r: 10 }),
        circleNode('Disc', 28, 28, 22, { fill: HIG_C.primarySoft, opacity: 0.45 }),
        t('Track', 'Midnight City', 76, 18, 172, 20, { size: 14, weight: 600, vAlign: 'top' }),
        t('Artist', 'Ambient Sessions', 76, 40, 172, 18, { size: 12, weight: 400, color: HIG_C.secondaryLabel, vAlign: 'top' }),
        pathNode('Play', 268, 29, 14, 18, [{ x: 0, y: 0 }, { x: 14, y: 9 }, { x: 0, y: 18 }], {
          fill: HIG_C.onSurface,
          closed: true,
        }),
        pathNode('Next 1', 300, 31, 9, 14, [{ x: 0, y: 0 }, { x: 9, y: 7 }, { x: 0, y: 14 }], {
          fill: HIG_C.onSurface,
          closed: true,
        }),
        pathNode('Next 2', 309, 31, 9, 14, [{ x: 0, y: 0 }, { x: 9, y: 7 }, { x: 0, y: 14 }], {
          fill: HIG_C.onSurface,
          closed: true,
        }),
      ]
    ),

    /* ========================= OVERLAYS & FEEDBACK ======================== */
    makeKitItem(
      'hig-alert',
      'iOS Alert Dialog',
      'Overlays',
      270,
      146,
      {
        rootName: 'HIG / Alert Dialog',
        r: 14,
        fill: HIG_C.surfaceLowest,
        fillOpacity: 0.94,
        backdropBlur: 16,
        shadows: shadowGlass,
        clipContent: true,
      },
      [
        t('Title', 'Delete Document?', 20, 20, 230, 22, { size: 16, weight: 600, align: 'center', vAlign: 'top' }),
        t('Body', 'This item will be permanently\nremoved from iCloud Drive.', 20, 46, 230, 38, {
          size: 13,
          weight: 400,
          align: 'center',
          lh: 1.3,
          vAlign: 'top',
        }),
        hDivider('H Div', 0, 102, 270, HIG_C.surfaceContainer),
        rectNode('V Div', 134.5, 102, 1, 44, { fill: HIG_C.surfaceContainer }),
        t('Cancel', 'Cancel', 0, 102, 134, 44, { size: 16, weight: 600, color: HIG_C.primary, align: 'center' }),
        t('Delete', 'Delete', 136, 102, 134, 44, { size: 16, weight: 400, color: HIG_C.error, align: 'center' }),
      ]
    ),
    makeKitItem(
      'hig-action-sheet',
      'iOS Action Sheet',
      'Overlays',
      344,
      198,
      { rootName: 'HIG / Action Sheet' },
      [
        rectNode('Group Card', 0, 0, 344, 138, { fill: HIG_C.surfaceLowest, r: 14, shadows: shadowGlass }),
        t('Opt 1', 'Share Link', 0, 0, 344, 46, { size: 16, weight: 400, color: HIG_C.primary, align: 'center' }),
        hDivider('Div 1', 0, 46, 344, HIG_C.surfaceContainer),
        t('Opt 2', 'Duplicate File', 0, 46, 344, 46, { size: 16, weight: 400, color: HIG_C.primary, align: 'center' }),
        hDivider('Div 2', 0, 92, 344, HIG_C.surfaceContainer),
        t('Opt 3', 'Delete Draft', 0, 92, 344, 46, { size: 16, weight: 400, color: HIG_C.error, align: 'center' }),
        rectNode('Cancel Card', 0, 148, 344, 50, { fill: HIG_C.surfaceLowest, r: 14, shadows: shadowGlass }),
        t('Cancel', 'Cancel', 0, 148, 344, 50, { size: 16, weight: 600, color: HIG_C.primary, align: 'center' }),
      ]
    ),
    makeKitItem(
      'hig-progress',
      'Progress & Activity',
      'Feedback',
      228,
      36,
      { rootName: 'HIG / Progress' },
      [
        rectNode('Track', 0, 16, 176, 4, { fill: HIG_C.surfaceContainer, r: 2 }),
        rectNode('Fill', 0, 16, 118, 4, { fill: HIG_C.primary, r: 2 }),
        circleNode('Spinner Outer', 196, 6, 24, { strokeColor: HIG_C.surfaceHigh, strokeWidth: 2.5 }),
        pathNode(
          'Spinner Arc',
          196,
          6,
          24,
          24,
          [
            { x: 12, y: 0, outX: 7, outY: 0 },
            { x: 24, y: 12, inX: 0, inY: -7 },
          ],
          { strokeColor: HIG_C.secondaryLabel, strokeWidth: 2.5 }
        ),
      ]
    ),

    /* ============================= ACCORDION ============================== */
    makeKitItem(
      'hig-disclosure-group',
      'Disclosure Group (Accordion)',
      'Lists',
      344,
      206,
      {
        rootName: 'HIG / Disclosure Group',
        r: 12,
        fill: HIG_C.surfaceLowest,
        clipContent: true,
      },
      [
        { ...t('Row 1 Title', 'Appearance', 16, 0, 276, 44, { size: 15, weight: 600 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...chevronDownIcon('Row 1 Chev', 316, 19, HIG_C.primary, 1.8, 10), constraints: { horizontal: 'right', vertical: 'top' } },
        {
          ...t('Row 1 Body', 'Automatically adjusts display tone between\nLight and Dark modes at sunset.', 28, 42, 296, 40, {
            size: 13,
            weight: 400,
            color: HIG_C.secondaryLabel,
            lh: 1.35,
            vAlign: 'top',
          }),
          constraints: { horizontal: 'left-right', vertical: 'top-bottom' },
        },
        { ...rectNode('Pill Bg', 28, 86, 128, 22, { fill: HIG_C.primarySoft, r: 11 }), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('Pill Lbl', 'Automatic Schedule', 28, 86, 128, 22, { size: 11, weight: 600, color: HIG_C.primary, align: 'center' }), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...hDivider('Div 1', 16, 117, 328, HIG_C.surfaceContainer), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...t('Row 2 Title', 'Accessibility', 16, 118, 276, 44, { size: 15, weight: 400 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronRightIcon('Row 2 Chev', 320, 135, HIG_C.primary, 1.8, 10), constraints: { horizontal: 'right', vertical: 'bottom' } },
        { ...hDivider('Div 2', 16, 161, 328, HIG_C.surfaceContainer), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...t('Row 3 Title', 'Privacy & Security', 16, 162, 276, 44, { size: 15, weight: 400 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronRightIcon('Row 3 Chev', 320, 179, HIG_C.primary, 1.8, 10), constraints: { horizontal: 'right', vertical: 'bottom' } },
      ]
    ),
    makeKitItem(
      'hig-macos-disclosure',
      'macOS Disclosure Section',
      'Lists',
      280,
      148,
      {
        rootName: 'HIG / macOS Disclosure',
        r: 10,
        fill: HIG_C.surfaceLow,
        strokeColor: HIG_C.outline,
        strokeWidth: 0.75,
      },
      [
        { ...chevronDownIcon('Disc 1', 12, 16, HIG_C.secondaryLabel, 1.6, 8), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('Header 1', 'Layout & Constraints', 28, 8, 236, 22, { size: 12, weight: 600 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...rectNode('Bar Track', 28, 38, 236, 26, { fill: HIG_C.surfaceContainer, r: 6 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...rectNode('Bar Active', 30, 40, 114, 22, { fill: HIG_C.surfaceLowest, r: 5, shadow: shadowThumb }), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('Seg 1', 'Fixed', 30, 40, 114, 22, { size: 11, weight: 600, align: 'center' }), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('Seg 2', 'Scale', 148, 40, 112, 22, { size: 11, weight: 500, color: HIG_C.secondaryLabel, align: 'center' }), constraints: { horizontal: 'right', vertical: 'top' } },
        { ...t('Hint', 'Pin edges to parent container bounds', 28, 74, 236, 18, { size: 11, weight: 400, color: HIG_C.secondaryLabel, vAlign: 'top' }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...hDivider('Div', 0, 108, 280, HIG_C.surfaceContainer), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronRightIcon('Disc 2', 14, 123, HIG_C.secondaryLabel, 1.6, 8), constraints: { horizontal: 'left', vertical: 'bottom' } },
        { ...t('Header 2', 'Shadows & Effects', 28, 114, 236, 26, { size: 12, weight: 600 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
      ]
    ),

    /* ============================ FOUNDATIONS ============================= */
    makeFoundationsItem({
      id: 'hig-foundations',
      rootName: 'HIG / Color Foundations',
      heading: 'APPLE HIG SYSTEM PALETTE',
      fontFamily: 'Inter',
      surface: HIG_C.surfaceLowest,
      outline: HIG_C.surfaceContainer,
      textPrimary: HIG_C.onSurface,
      textMuted: HIG_C.secondaryLabel,
      radius: 14,
      swatches: [
        { label: 'Blue', hex: HIG_C.primary },
        { label: 'Indigo', hex: HIG_C.secondary },
        { label: 'Green', hex: HIG_C.tertiary },
        { label: 'Orange', hex: HIG_C.orange },
        { label: 'Red', hex: HIG_C.error },
        { label: 'Grouped', hex: HIG_C.surface, border: HIG_C.outline },
      ],
    }),
  ],
};
