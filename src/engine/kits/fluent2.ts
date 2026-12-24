import type { DropShadowEffect } from '../types';
import {
  checkIcon,
  chevronDownIcon,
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
 * Microsoft Fluent 2 Web (@fluentui/react-components v9) Light theme tokens.
 */
export const FLUENT_C = {
  primary: '#0F6CBD',
  primarySoft: '#EBF3FC',
  secondary: '#115EA3',
  secondaryContainer: '#CFE4FA',
  tertiary: '#107C10',
  error: '#C50F1F',
  errorContainer: '#FDF3F4',
  errorDark: '#B10E1C',
  surface: '#F5F5F5',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#FAFAFA',
  surfaceContainer: '#F0F0F0',
  surfaceHigh: '#E6E6E6',
  surfaceHighest: '#E0E0E0',
  outline: '#D1D1D1',
  onPrimary: '#FFFFFF',
  onSurface: '#242424',
  foreground2: '#424242',
  foreground3: '#616161',
  successBg: '#F1FAF1',
  warning: '#F7630C',
  warningBg: '#FFF9F5',
} as const;

const t = createTextHelper('Inter', FLUENT_C.onSurface);

const shadow4: DropShadowEffect[] = [
  { visible: true, x: 0, y: 0, blur: 2, spread: 0, color: '#000000', opacity: 0.12 },
  { visible: true, x: 0, y: 2, blur: 4, spread: 0, color: '#000000', opacity: 0.14 },
];

const shadow8: DropShadowEffect[] = [
  { visible: true, x: 0, y: 0, blur: 2, spread: 0, color: '#000000', opacity: 0.12 },
  { visible: true, x: 0, y: 4, blur: 8, spread: 0, color: '#000000', opacity: 0.14 },
];

const shadow16: DropShadowEffect[] = [
  { visible: true, x: 0, y: 0, blur: 2, spread: 0, color: '#000000', opacity: 0.12 },
  { visible: true, x: 0, y: 8, blur: 16, spread: 0, color: '#000000', opacity: 0.14 },
];

export const FLUENT_2_KIT: KitDefinition = {
  version: 1,
  id: 'fluent-2',
  name: 'Microsoft Fluent 2',
  description:
    'Fluent 2 Web & Windows 11 design kit: Brand #0F6CBD, dual-layer elevation shadows, bottom-accent inputs, Persona badges, CommandBar, and MessageBar.',
  tokens: [
    { name: 'Brand Primary', role: 'primary', hex: FLUENT_C.primary, onHex: FLUENT_C.onPrimary },
    { name: 'Brand Soft', role: 'primary-soft', hex: FLUENT_C.primarySoft, onHex: FLUENT_C.primary },
    { name: 'Brand Pressed', role: 'secondary', hex: FLUENT_C.secondary, onHex: FLUENT_C.onPrimary },
    { name: 'Brand Tint 20', role: 'secondary-container', hex: FLUENT_C.secondaryContainer, onHex: FLUENT_C.secondary },
    { name: 'Success Green', role: 'tertiary', hex: FLUENT_C.tertiary, onHex: FLUENT_C.onPrimary },
    { name: 'Danger', role: 'error', hex: FLUENT_C.error, onHex: FLUENT_C.onPrimary },
    { name: 'Danger Tint', role: 'error-container', hex: FLUENT_C.errorContainer, onHex: FLUENT_C.errorDark },
    { name: 'Neutral Bg 3', role: 'surface', hex: FLUENT_C.surface, onHex: FLUENT_C.onSurface },
    { name: 'Neutral Bg 1', role: 'surface-lowest', hex: FLUENT_C.surfaceLowest, onHex: FLUENT_C.onSurface },
    { name: 'Neutral Bg 2', role: 'surface-low', hex: FLUENT_C.surfaceLow, onHex: FLUENT_C.onSurface },
    { name: 'Neutral Bg 4', role: 'surface-container', hex: FLUENT_C.surfaceContainer, onHex: FLUENT_C.onSurface },
    { name: 'Neutral Bg 5', role: 'surface-high', hex: FLUENT_C.surfaceHigh, onHex: FLUENT_C.onSurface },
    { name: 'Neutral Bg 6', role: 'surface-highest', hex: FLUENT_C.surfaceHighest, onHex: FLUENT_C.onSurface },
    { name: 'Neutral Stroke 1', role: 'outline', hex: FLUENT_C.outline, onHex: FLUENT_C.foreground3 },
  ],
  items: [
    /* ============================== BUTTONS =============================== */
    makeKitItem(
      'fluent-btn-primary',
      'Primary Button',
      'Buttons',
      112,
      32,
      { rootName: 'Fluent 2 / Primary Button', r: 4, fill: FLUENT_C.primary },
      [t('Label', 'Primary', 0, 0, 112, 32, { size: 13, weight: 600, color: FLUENT_C.onPrimary, align: 'center' })]
    ),
    makeKitItem(
      'fluent-btn-secondary',
      'Secondary Button',
      'Buttons',
      112,
      32,
      {
        rootName: 'Fluent 2 / Secondary Button',
        r: 4,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 1,
      },
      [t('Label', 'Secondary', 0, 0, 112, 32, { size: 13, weight: 600, align: 'center' })]
    ),
    makeKitItem(
      'fluent-btn-split',
      'Split Button',
      'Buttons',
      132,
      32,
      { rootName: 'Fluent 2 / Split Button', r: 4, fill: FLUENT_C.primary, clipContent: true },
      [
        t('Label', 'Save File', 0, 0, 96, 32, { size: 13, weight: 600, color: FLUENT_C.onPrimary, align: 'center' }),
        rectNode('Split Div', 96, 0, 1, 32, { fill: FLUENT_C.onPrimary, opacity: 0.35 }),
        chevronDownIcon('Chevron', 110, 14, FLUENT_C.onPrimary, 1.5, 9),
      ]
    ),
    makeKitItem(
      'fluent-btn-compound',
      'Compound Button',
      'Buttons',
      196,
      56,
      {
        rootName: 'Fluent 2 / Compound Button',
        r: 4,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 1,
      },
      [
        rectNode('Icon Box', 14, 15, 24, 24, { fill: FLUENT_C.primarySoft, r: 4 }),
        ...plusIcons('Plus', 21, 22, 10, FLUENT_C.primary, 1.6),
        t('Primary Text', 'Create report', 48, 10, 134, 18, { size: 13, weight: 600, vAlign: 'top' }),
        t('Secondary Text', 'Generate quarterly PDF', 48, 30, 136, 16, {
          size: 11,
          weight: 400,
          color: FLUENT_C.foreground3,
          vAlign: 'top',
        }),
      ]
    ),

    /* ========================= INPUTS & CONTROLS ========================== */
    makeKitItem(
      'fluent-input',
      'Text Input (Resting)',
      'Inputs',
      268,
      60,
      { rootName: 'Fluent 2 / Input' },
      [
        t('Label', 'Project name', 0, 0, 268, 18, { size: 13, weight: 600, vAlign: 'top' }),
        rectNode('Input Box', 0, 24, 268, 32, {
          fill: FLUENT_C.surfaceLowest,
          strokeColor: FLUENT_C.outline,
          strokeWidth: 1,
          r: 4,
        }),
        rectNode('Bottom Accent', 2, 55, 264, 1.2, { fill: FLUENT_C.foreground3 }),
        t('Placeholder', 'Enter project name...', 10, 24, 248, 32, {
          size: 13,
          weight: 400,
          color: FLUENT_C.foreground3,
        }),
      ]
    ),
    makeKitItem(
      'fluent-input-focused',
      'Text Input (Focused)',
      'Inputs',
      268,
      60,
      { rootName: 'Fluent 2 / Input Focused' },
      [
        t('Label', 'Workspace URL', 0, 0, 268, 18, { size: 13, weight: 600, vAlign: 'top' }),
        rectNode('Input Box', 0, 24, 268, 32, {
          fill: FLUENT_C.surfaceLowest,
          strokeColor: FLUENT_C.outline,
          strokeWidth: 1,
          r: 4,
        }),
        rectNode('Focus Bar', 0, 54, 268, 2, { fill: FLUENT_C.primary, cornerRadii: [0, 0, 4, 4] }),
        t('Value', 'fluent.contoso.com', 10, 24, 248, 32, { size: 13, weight: 400 }),
      ]
    ),
    makeKitItem(
      'fluent-searchbox',
      'SearchBox',
      'Inputs',
      260,
      32,
      {
        rootName: 'Fluent 2 / SearchBox',
        r: 4,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 1,
      },
      [
        ...searchIcon('Search', 10, 9, FLUENT_C.foreground3, 1.4),
        t('Placeholder', 'Search files and people', 30, 0, 200, 32, {
          size: 13,
          weight: 400,
          color: FLUENT_C.foreground3,
        }),
        rectNode('Bottom Line', 2, 30.8, 256, 1.2, { fill: FLUENT_C.foreground3 }),
      ]
    ),
    makeKitItem(
      'fluent-dropdown',
      'Dropdown',
      'Inputs',
      220,
      32,
      {
        rootName: 'Fluent 2 / Dropdown',
        r: 4,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 1,
      },
      [
        t('Value', 'Select an option', 10, 0, 176, 32, { size: 13, weight: 400, color: FLUENT_C.foreground3 }),
        chevronDownIcon('Chevron', 196, 13, FLUENT_C.foreground2, 1.4, 9),
        rectNode('Bottom Line', 2, 30.8, 216, 1.2, { fill: FLUENT_C.foreground3 }),
      ]
    ),

    /* ============================= SELECTION ============================== */
    makeKitItem(
      'fluent-checkbox',
      'Checkbox & Label',
      'Selection',
      210,
      24,
      { rootName: 'Fluent 2 / Checkbox' },
      [
        rectNode('Box', 0, 4, 16, 16, { fill: FLUENT_C.primary, r: 2 }),
        checkIcon('Check', 4, 8, FLUENT_C.onPrimary, 1.7, 8),
        t('Label', 'Sync across devices', 26, 0, 180, 24, { size: 13, weight: 400 }),
      ]
    ),
    makeKitItem(
      'fluent-switch',
      'Switch (Checked & Unchecked)',
      'Selection',
      110,
      24,
      { rootName: 'Fluent 2 / Switch' },
      [
        rectNode('On Track', 0, 2, 40, 20, { fill: FLUENT_C.primary, r: 10 }),
        circleNode('On Thumb', 23, 5, 14, { fill: FLUENT_C.onPrimary }),
        rectNode('Off Track', 56, 2, 40, 20, {
          fill: FLUENT_C.surfaceLowest,
          strokeColor: FLUENT_C.foreground3,
          strokeWidth: 1,
          r: 10,
        }),
        circleNode('Off Thumb', 59, 5, 14, { fill: FLUENT_C.foreground3 }),
      ]
    ),
    makeKitItem(
      'fluent-slider',
      'Slider',
      'Selection',
      240,
      24,
      { rootName: 'Fluent 2 / Slider' },
      [
        rectNode('Track', 0, 10, 240, 4, { fill: FLUENT_C.surfaceHighest, r: 2 }),
        rectNode('Fill', 0, 10, 142, 4, { fill: FLUENT_C.primary, r: 2 }),
        circleNode('Outer Ring', 132, 2, 20, {
          fill: FLUENT_C.surfaceLowest,
          strokeColor: FLUENT_C.outline,
          strokeWidth: 1,
          shadows: shadow4,
        }),
        circleNode('Inner Dot', 136, 6, 12, { fill: FLUENT_C.primary }),
      ]
    ),

    /* ============================= NAVIGATION ============================= */
    makeKitItem(
      'fluent-tabs',
      'TabList',
      'Navigation',
      292,
      40,
      { rootName: 'Fluent 2 / TabList', fill: FLUENT_C.surfaceLowest },
      [
        hDivider('Base Line', 0, 39, 292, FLUENT_C.surfaceHigh),
        t('Tab 1', 'Overview', 12, 0, 68, 38, { size: 13, weight: 600, align: 'center' }),
        rectNode('Active Bar', 16, 37, 60, 3, { fill: FLUENT_C.primary, r: 1.5 }),
        t('Tab 2', 'Activity', 92, 0, 64, 38, { size: 13, weight: 400, color: FLUENT_C.foreground2, align: 'center' }),
        t('Tab 3', 'Files', 168, 0, 52, 38, { size: 13, weight: 400, color: FLUENT_C.foreground2, align: 'center' }),
        t('Tab 4', 'Settings', 228, 0, 58, 38, { size: 13, weight: 400, color: FLUENT_C.foreground2, align: 'center' }),
      ]
    ),
    makeKitItem(
      'fluent-command-bar',
      'CommandBar Toolbar',
      'Navigation',
      380,
      44,
      {
        rootName: 'Fluent 2 / CommandBar',
        r: 4,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 1,
        shadows: shadow4,
      },
      [
        rectNode('New Pill', 6, 6, 76, 32, { fill: FLUENT_C.primarySoft, r: 4 }),
        ...plusIcons('New Plus', 16, 17, 10, FLUENT_C.primary, 1.6),
        t('New', 'New', 32, 6, 40, 32, { size: 13, weight: 600, color: FLUENT_C.primary }),
        rectNode('Div 1', 88, 12, 1, 20, { fill: FLUENT_C.outline }),
        t('Upload', 'Upload', 98, 6, 56, 32, { size: 13, weight: 400, color: FLUENT_C.foreground2, align: 'center' }),
        t('Share', 'Share', 162, 6, 52, 32, { size: 13, weight: 400, color: FLUENT_C.foreground2, align: 'center' }),
        t('Export', 'Export', 222, 6, 56, 32, { size: 13, weight: 400, color: FLUENT_C.foreground2, align: 'center' }),
        t('Delete', 'Delete', 316, 6, 54, 32, { size: 13, weight: 400, color: FLUENT_C.error, align: 'right' }),
      ]
    ),
    makeKitItem(
      'fluent-breadcrumb',
      'Breadcrumb',
      'Navigation',
      268,
      26,
      { rootName: 'Fluent 2 / Breadcrumb' },
      [
        t('C1', 'Workspace', 0, 0, 72, 26, { size: 13, weight: 400, color: FLUENT_C.foreground3 }),
        chevronRightIcon('Sep 1', 78, 9, FLUENT_C.foreground3, 1.4, 8),
        t('C2', 'Design System', 92, 0, 96, 26, { size: 13, weight: 400, color: FLUENT_C.foreground3 }),
        chevronRightIcon('Sep 2', 194, 9, FLUENT_C.foreground3, 1.4, 8),
        t('C3', 'Tokens', 208, 0, 58, 26, { size: 13, weight: 600 }),
      ]
    ),

    /* ============================ CARDS & DATA ============================ */
    makeKitItem(
      'fluent-persona',
      'Persona with Presence',
      'Data',
      224,
      52,
      { rootName: 'Fluent 2 / Persona' },
      [
        circleNode('Avatar', 0, 4, 44, { fill: FLUENT_C.primarySoft }),
        t('Initials', 'MA', 0, 4, 44, 44, { size: 14, weight: 600, color: FLUENT_C.primary, align: 'center' }),
        circleNode('Presence Ring', 32, 34, 14, { fill: FLUENT_C.surfaceLowest }),
        circleNode('Presence Dot', 34, 36, 10, { fill: FLUENT_C.tertiary }),
        t('Name', 'Maya Alverez', 56, 6, 164, 20, { size: 14, weight: 600, vAlign: 'top' }),
        t('Role', 'Available · Design Lead', 56, 26, 164, 18, {
          size: 12,
          weight: 400,
          color: FLUENT_C.foreground3,
          vAlign: 'top',
        }),
      ]
    ),
    makeKitItem(
      'fluent-card',
      'Fluent Elevated Card',
      'Cards',
      312,
      198,
      {
        rootName: 'Fluent 2 / Card',
        r: 8,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 0.75,
        shadows: shadow4,
        clipContent: true,
      },
      [
        rectNode('Preview Banner', 12, 12, 288, 86, { fill: FLUENT_C.primarySoft, r: 6 }),
        rectNode('Accent Shape', 26, 28, 52, 52, { fill: FLUENT_C.primary, r: 8 }),
        rectNode('Doc Sheet', 42, 40, 20, 26, { fill: FLUENT_C.onPrimary, r: 2, opacity: 0.95 }),
        rectNode('Doc Line 1', 46, 47, 12, 2, { fill: FLUENT_C.primary, r: 1 }),
        rectNode('Doc Line 2', 46, 53, 9, 2, { fill: FLUENT_C.primary, r: 1 }),
        t('Banner Title', 'Q4 Release Spec', 92, 30, 190, 20, { size: 14, weight: 600, color: FLUENT_C.primary, vAlign: 'top' }),
        t('Banner Meta', 'Updated 2h ago · 14 components', 92, 54, 196, 18, {
          size: 11,
          weight: 400,
          color: FLUENT_C.foreground2,
          vAlign: 'top',
        }),
        t('Card Title', 'Fluent 2 Design System', 14, 108, 284, 20, { size: 14, weight: 600, vAlign: 'top' }),
        t('Card Sub', 'Standardized tokens and accessible UI primitives.', 14, 130, 284, 20, {
          size: 12,
          weight: 400,
          color: FLUENT_C.foreground3,
          vAlign: 'top',
        }),
        rectNode('Open Btn', 14, 156, 76, 30, { fill: FLUENT_C.primary, r: 4 }),
        t('Open Lbl', 'Open', 14, 156, 76, 30, { size: 12, weight: 600, color: FLUENT_C.onPrimary, align: 'center' }),
        rectNode('Share Btn', 98, 156, 76, 30, {
          fill: FLUENT_C.surfaceLowest,
          strokeColor: FLUENT_C.outline,
          strokeWidth: 1,
          r: 4,
        }),
        t('Share Lbl', 'Share', 98, 156, 76, 30, { size: 12, weight: 600, align: 'center' }),
      ]
    ),
    makeKitItem(
      'fluent-badges',
      'Presence & Status Badges',
      'Data',
      292,
      26,
      { rootName: 'Fluent 2 / Badges' },
      [
        rectNode('Info', 0, 1, 78, 24, { fill: FLUENT_C.primarySoft, r: 12 }),
        t('Info Lbl', 'In Review', 0, 1, 78, 24, { size: 11, weight: 600, color: FLUENT_C.primary, align: 'center' }),
        rectNode('Success', 86, 1, 78, 24, { fill: FLUENT_C.successBg, r: 12 }),
        t('Success Lbl', 'Approved', 86, 1, 78, 24, { size: 11, weight: 600, color: FLUENT_C.tertiary, align: 'center' }),
        rectNode('Warning', 172, 1, 64, 24, { fill: FLUENT_C.warningBg, r: 12 }),
        t('Warn Lbl', 'Draft', 172, 1, 64, 24, { size: 11, weight: 600, color: FLUENT_C.warning, align: 'center' }),
        rectNode('Danger', 244, 1, 48, 24, { fill: FLUENT_C.error, r: 12 }),
        t('Err Lbl', '9+', 244, 1, 48, 24, { size: 11, weight: 600, color: FLUENT_C.onPrimary, align: 'center' }),
      ]
    ),

    /* ======================== OVERLAYS & FEEDBACK ========================= */
    makeKitItem(
      'fluent-message-bar',
      'MessageBar (Success)',
      'Feedback',
      340,
      40,
      {
        rootName: 'Fluent 2 / MessageBar',
        r: 4,
        fill: FLUENT_C.successBg,
        strokeColor: FLUENT_C.tertiary,
        strokeWidth: 1,
      },
      [
        circleNode('Icon Circle', 12, 11, 18, { fill: FLUENT_C.tertiary }),
        checkIcon('Check', 17, 16, FLUENT_C.onPrimary, 1.7, 8),
        t('Msg', 'Changes published to production.', 38, 0, 232, 40, { size: 12, weight: 400 }),
        t('Link', 'Undo', 274, 0, 36, 40, { size: 12, weight: 600, color: FLUENT_C.primary, align: 'right' }),
        ...closeXIcons('Close', 320, 16, 8, FLUENT_C.foreground3, 1.5),
      ]
    ),
    makeKitItem(
      'fluent-progress',
      'ProgressBar',
      'Feedback',
      240,
      20,
      { rootName: 'Fluent 2 / ProgressBar' },
      [
        rectNode('Track', 0, 8, 240, 4, { fill: FLUENT_C.surfaceHigh, r: 2 }),
        rectNode('Indicator', 0, 8, 156, 4, { fill: FLUENT_C.primary, r: 2 }),
      ]
    ),
    makeKitItem(
      'fluent-dialog',
      'Dialog',
      'Overlays',
      340,
      168,
      {
        rootName: 'Fluent 2 / Dialog',
        r: 8,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 0.75,
        shadows: shadow16,
      },
      [
        t('Title', 'Publish design tokens?', 24, 22, 250, 24, { size: 18, weight: 600, vAlign: 'top' }),
        ...closeXIcons('Close', 304, 26, 10, FLUENT_C.foreground2, 1.5),
        t('Body', 'All connected projects will receive the\nupdated brand and surface values.', 24, 54, 292, 44, {
          size: 13,
          weight: 400,
          color: FLUENT_C.foreground2,
          lh: 1.4,
          vAlign: 'top',
        }),
        rectNode('Cancel Btn', 160, 114, 76, 32, {
          fill: FLUENT_C.surfaceLowest,
          strokeColor: FLUENT_C.outline,
          strokeWidth: 1,
          r: 4,
        }),
        t('Cancel Lbl', 'Cancel', 160, 114, 76, 32, { size: 13, weight: 600, align: 'center' }),
        rectNode('Publish Btn', 244, 114, 72, 32, { fill: FLUENT_C.primary, r: 4 }),
        t('Publish Lbl', 'Publish', 244, 114, 72, 32, {
          size: 13,
          weight: 600,
          color: FLUENT_C.onPrimary,
          align: 'center',
        }),
      ]
    ),

    /* ============================= ACCORDION ============================== */
    makeKitItem(
      'fluent-accordion',
      'Accordion',
      'Lists',
      340,
      200,
      {
        rootName: 'Fluent 2 / Accordion',
        r: 8,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 0.75,
        shadows: shadow4,
        clipContent: true,
      },
      [
        { ...chevronDownIcon('Chev 1', 16, 20, FLUENT_C.foreground2, 1.6, 9), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('H1', 'General Settings', 34, 6, 290, 32, { size: 14, weight: 600 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        {
          ...t('B1', 'Configure default workspace theme, notifications,\nand synced preferences across devices.', 34, 42, 290, 44, {
            size: 13,
            weight: 400,
            color: FLUENT_C.foreground2,
            lh: 1.4,
            vAlign: 'top',
          }),
          constraints: { horizontal: 'left-right', vertical: 'top-bottom' },
        },
        { ...hDivider('Div 1', 0, 103, 340, FLUENT_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronRightIcon('Chev 2', 18, 123, FLUENT_C.foreground2, 1.6, 9), constraints: { horizontal: 'left', vertical: 'bottom' } },
        { ...t('H2', 'Permissions & Access', 34, 104, 290, 48, { size: 14, weight: 600 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...hDivider('Div 2', 0, 151, 340, FLUENT_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
        { ...chevronRightIcon('Chev 3', 18, 171, FLUENT_C.foreground2, 1.6, 9), constraints: { horizontal: 'left', vertical: 'bottom' } },
        { ...t('H3', 'Keyboard Shortcuts', 34, 152, 290, 48, { size: 14, weight: 600 }), constraints: { horizontal: 'left-right', vertical: 'bottom' } },
      ]
    ),
    makeKitItem(
      'fluent-collapsible-panel',
      'Collapsible Panel',
      'Cards',
      320,
      154,
      {
        rootName: 'Fluent 2 / Collapsible Panel',
        r: 8,
        fill: FLUENT_C.surfaceLowest,
        strokeColor: FLUENT_C.outline,
        strokeWidth: 0.75,
        shadows: shadow4,
        clipContent: true,
      },
      [
        { ...rectNode('Header Bg', 0, 0, 320, 46, { fill: FLUENT_C.surfaceLow }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...rectNode('Icon Box', 14, 11, 24, 24, { fill: FLUENT_C.primarySoft, r: 4 }), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...plusIcons('Icon Plus', 21, 18, 10, FLUENT_C.primary, 1.5)[0], constraints: { horizontal: 'left', vertical: 'top' } },
        { ...plusIcons('Icon Plus', 21, 18, 10, FLUENT_C.primary, 1.5)[1], constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('Title', 'Advanced Options', 46, 0, 194, 46, { size: 13, weight: 600 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...rectNode('Count Pill', 252, 13, 24, 20, { fill: FLUENT_C.primarySoft, r: 10 }), constraints: { horizontal: 'right', vertical: 'top' } },
        { ...t('Count', '3', 252, 13, 24, 20, { size: 11, weight: 600, color: FLUENT_C.primary, align: 'center' }), constraints: { horizontal: 'right', vertical: 'top' } },
        { ...chevronUpIcon('Chev Up', 292, 20, FLUENT_C.foreground2, 1.5, 9), constraints: { horizontal: 'right', vertical: 'top' } },
        { ...hDivider('Div', 0, 46, 320, FLUENT_C.surfaceHigh), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...rectNode('Check 1', 16, 62, 16, 16, { fill: FLUENT_C.primary, r: 2 }), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...checkIcon('Check 1 Mark', 20, 66, FLUENT_C.onPrimary, 1.7, 8), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('Opt 1', 'Auto-sync design tokens on save', 42, 58, 260, 24, { size: 13, weight: 400 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...rectNode('Check 2', 16, 94, 16, 16, { fill: FLUENT_C.surfaceLowest, strokeColor: FLUENT_C.foreground3, strokeWidth: 1, r: 2 }), constraints: { horizontal: 'left', vertical: 'top' } },
        { ...t('Opt 2', 'Include deprecated variables', 42, 90, 260, 24, { size: 13, weight: 400, color: FLUENT_C.foreground2 }), constraints: { horizontal: 'left-right', vertical: 'top' } },
        { ...t('Footer Link', 'Reset defaults', 16, 120, 120, 22, { size: 12, weight: 600, color: FLUENT_C.primary }), constraints: { horizontal: 'left', vertical: 'bottom' } },
      ]
    ),

    /* ============================ FOUNDATIONS ============================= */
    makeFoundationsItem({
      id: 'fluent-foundations',
      rootName: 'Fluent 2 / Color Foundations',
      heading: 'MICROSOFT FLUENT 2 TOKENS',
      fontFamily: 'Inter',
      surface: FLUENT_C.surfaceLowest,
      outline: FLUENT_C.outline,
      textPrimary: FLUENT_C.onSurface,
      textMuted: FLUENT_C.foreground3,
      radius: 8,
      swatches: [
        { label: 'Brand', hex: FLUENT_C.primary },
        { label: 'Pressed', hex: FLUENT_C.secondary },
        { label: 'Tint', hex: FLUENT_C.primarySoft, border: FLUENT_C.outline },
        { label: 'Success', hex: FLUENT_C.tertiary },
        { label: 'Warning', hex: FLUENT_C.warning },
        { label: 'Danger', hex: FLUENT_C.error },
      ],
    }),
  ],
};
