import type { DropShadowEffect, StrokeStyle } from '../types';
import {
  circleNode,
  KitItemDefinition,
  KitNodeBlueprint,
  pathNode,
  rectNode,
  solid,
  stroke,
  txt,
} from './types';

export interface TextOpts {
  size?: number;
  weight?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  vAlign?: 'top' | 'middle' | 'bottom';
  lh?: number;
  ls?: number;
  family?: string;
}

export function createTextHelper(defaultFamily: string, defaultColor: string) {
  return (
    name: string,
    text: string,
    x: number,
    y: number,
    width: number,
    height: number,
    opts: TextOpts = {}
  ): KitNodeBlueprint =>
    txt(name, text, x, y, width, height, {
      ...opts,
      family: opts.family ?? defaultFamily,
      color: opts.color ?? defaultColor,
    });
}

export interface ComponentRootOpts {
  rootName: string;
  r?: number;
  cornerRadii?: [number, number, number, number];
  fill?: string;
  fillOpacity?: number;
  strokeColor?: string;
  strokeWidth?: number;
  strokeAlign?: StrokeStyle['align'];
  dash?: number[];
  shadow?: DropShadowEffect;
  shadows?: DropShadowEffect[];
  backdropBlur?: number;
  clipContent?: boolean;
  type?: 'component' | 'frame';
}

export function makeKitItem(
  id: string,
  name: string,
  category: string,
  width: number,
  height: number,
  opts: ComponentRootOpts,
  children: KitNodeBlueprint[]
): KitItemDefinition {
  return {
    id,
    name,
    category,
    width,
    height,
    root: {
      type: opts.type ?? 'component',
      name: opts.rootName,
      x: 0,
      y: 0,
      width,
      height,
      ...(opts.r !== undefined ? { cornerRadius: opts.r } : {}),
      ...(opts.cornerRadii ? { cornerRadii: opts.cornerRadii } : {}),
      ...(opts.clipContent !== undefined ? { clipContent: opts.clipContent } : {}),
      ...(opts.backdropBlur !== undefined ? { backdropBlur: opts.backdropBlur } : {}),
      ...(opts.shadow ? { shadow: opts.shadow } : {}),
      ...(opts.shadows ? { shadows: opts.shadows } : {}),
      fills: opts.fill ? solid(opts.fill, opts.fillOpacity ?? 1) : [],
      ...(opts.strokeColor
        ? {
            strokes: stroke(
              opts.strokeColor,
              opts.strokeWidth ?? 1,
              opts.strokeAlign ?? 'inside',
              opts.dash ?? []
            ),
          }
        : {}),
      children,
    },
  };
}

export function checkIcon(
  name: string,
  x: number,
  y: number,
  color: string,
  strokeWidth = 1.75,
  size = 10
): KitNodeBlueprint {
  const s = size / 10;
  return pathNode(
    name,
    x,
    y,
    size,
    Math.round(8 * s),
    [
      { x: 0, y: 4 * s },
      { x: 3.4 * s, y: 7.4 * s },
      { x: 10 * s, y: 0.6 * s },
    ],
    { strokeColor: color, strokeWidth }
  );
}

export function chevronDownIcon(
  name: string,
  x: number,
  y: number,
  color: string,
  strokeWidth = 1.5,
  width = 10
): KitNodeBlueprint {
  const h = width * 0.5;
  return pathNode(
    name,
    x,
    y,
    width,
    h,
    [
      { x: 0, y: 0 },
      { x: width / 2, y: h },
      { x: width, y: 0 },
    ],
    { strokeColor: color, strokeWidth }
  );
}

export function chevronUpIcon(
  name: string,
  x: number,
  y: number,
  color: string,
  strokeWidth = 1.5,
  width = 10
): KitNodeBlueprint {
  const h = width * 0.5;
  return pathNode(
    name,
    x,
    y,
    width,
    h,
    [
      { x: 0, y: h },
      { x: width / 2, y: 0 },
      { x: width, y: h },
    ],
    { strokeColor: color, strokeWidth }
  );
}

export function chevronRightIcon(
  name: string,
  x: number,
  y: number,
  color: string,
  strokeWidth = 1.6,
  height = 10
): KitNodeBlueprint {
  const w = height * 0.5;
  return pathNode(
    name,
    x,
    y,
    w,
    height,
    [
      { x: 0, y: 0 },
      { x: w, y: height / 2 },
      { x: 0, y: height },
    ],
    { strokeColor: color, strokeWidth }
  );
}

export function chevronLeftIcon(
  name: string,
  x: number,
  y: number,
  color: string,
  strokeWidth = 1.6,
  height = 10
): KitNodeBlueprint {
  const w = height * 0.5;
  return pathNode(
    name,
    x,
    y,
    w,
    height,
    [
      { x: w, y: 0 },
      { x: 0, y: height / 2 },
      { x: w, y: height },
    ],
    { strokeColor: color, strokeWidth }
  );
}

export function closeXIcons(
  prefix: string,
  x: number,
  y: number,
  size: number,
  color: string,
  strokeWidth = 1.5
): KitNodeBlueprint[] {
  return [
    pathNode(`${prefix} Line A`, x, y, size, size, [{ x: 0, y: 0 }, { x: size, y: size }], {
      strokeColor: color,
      strokeWidth,
    }),
    pathNode(`${prefix} Line B`, x, y, size, size, [{ x: size, y: 0 }, { x: 0, y: size }], {
      strokeColor: color,
      strokeWidth,
    }),
  ];
}

export function plusIcons(
  prefix: string,
  x: number,
  y: number,
  size: number,
  color: string,
  thickness = 1.6
): KitNodeBlueprint[] {
  const half = size / 2;
  const halfT = thickness / 2;
  return [
    rectNode(`${prefix} V`, x + half - halfT, y, thickness, size, {
      fill: color,
      r: thickness / 2,
    }),
    rectNode(`${prefix} H`, x, y + half - halfT, size, thickness, {
      fill: color,
      r: thickness / 2,
    }),
  ];
}

export function searchIcon(
  prefix: string,
  x: number,
  y: number,
  color: string,
  strokeWidth = 1.5
): KitNodeBlueprint[] {
  return [
    circleNode(`${prefix} Lens`, x, y, 10, { strokeColor: color, strokeWidth }),
    pathNode(
      `${prefix} Handle`,
      x + 8.5,
      y + 8.5,
      4,
      4,
      [
        { x: 0, y: 0 },
        { x: 3.6, y: 3.6 },
      ],
      { strokeColor: color, strokeWidth }
    ),
  ];
}

export function arrowRightIcon(
  prefix: string,
  x: number,
  y: number,
  color: string,
  strokeWidth = 1.5,
  size = 12
): KitNodeBlueprint[] {
  const mid = size / 2;
  return [
    pathNode(
      `${prefix} Shaft`,
      x,
      y + mid,
      size,
      1,
      [
        { x: 0, y: 0 },
        { x: size - 1, y: 0 },
      ],
      { strokeColor: color, strokeWidth }
    ),
    pathNode(
      `${prefix} Head`,
      x + size - 5,
      y + mid - 4,
      4.5,
      8,
      [
        { x: 0, y: 0 },
        { x: 4.5, y: 4 },
        { x: 0, y: 8 },
      ],
      { strokeColor: color, strokeWidth }
    ),
  ];
}

export function hDivider(
  name: string,
  x: number,
  y: number,
  width: number,
  color: string,
  height = 1
): KitNodeBlueprint {
  return rectNode(name, x, y, width, height, { fill: color });
}

export function makeFoundationsItem(opts: {
  id: string;
  rootName: string;
  heading: string;
  fontFamily: string;
  surface: string;
  outline: string;
  textPrimary: string;
  textMuted: string;
  radius: number;
  swatches: Array<{ label: string; hex: string; border?: string }>;
}): KitItemDefinition {
  const t = createTextHelper(opts.fontFamily, opts.textPrimary);
  const w = 16 + opts.swatches.length * 54 + 8;
  return makeKitItem(
    opts.id,
    'Color Foundations',
    'Foundations',
    w,
    108,
    {
      type: 'frame',
      rootName: opts.rootName,
      r: opts.radius,
      fill: opts.surface,
      strokeColor: opts.outline,
      strokeWidth: 1,
    },
    [
      t('Heading', opts.heading, 16, 12, w - 32, 18, {
        size: 12,
        weight: 600,
        color: opts.textMuted,
        vAlign: 'top',
      }),
      ...opts.swatches.flatMap((sw, i) => [
        rectNode(sw.label, 16 + i * 54, 36, 42, 40, {
          fill: sw.hex,
          r: Math.min(opts.radius, 8),
          strokeColor: sw.border,
          strokeWidth: sw.border ? 1 : 0,
        }),
        t(`${sw.label} Label`, sw.label, 12 + i * 54, 82, 50, 16, {
          size: 10,
          weight: 500,
          align: 'center',
          color: opts.textMuted,
        }),
      ]),
    ]
  );
}
