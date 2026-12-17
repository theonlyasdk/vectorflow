import React from 'react';
import { Pipette } from 'lucide-react';

interface IconProps {
  className?: string;
}

const base = {
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const cls = (extra?: string) => `w-4 h-4 shrink-0 block ${extra ?? ''}`.trim();

export const IconCursor = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3.5 2.5L12.5 8.5L8 9.5L6 13.5L3.5 2.5Z" />
  </svg>
);

export const IconFrame = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M4.5 2V14M11.5 2V14M2 4.5H14M2 11.5H14" />
  </svg>
);

export const IconRect = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="3.5" width="11" height="9" rx="1" />
  </svg>
);

export const IconEllipse = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="8" cy="8" r="5.5" />
  </svg>
);

export const IconLine = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3 13L13 3" />
  </svg>
);

export const IconPolygon = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M8 2.5L13.5 12.5H2.5L8 2.5Z" />
  </svg>
);

export const IconStar = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M8 2.5L9.8 6L13.5 6.5L10.8 9.2L11.5 13L8 11.2L4.5 13L5.2 9.2L2.5 6.5L6.2 6L8 2.5Z" />
  </svg>
);

export const IconPen = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M8 2.5L12.5 8.5L10.5 13.5H5.5L3.5 8.5L8 2.5Z" />
    <path d="M8 2.5V8" />
    <circle cx="8" cy="9.5" r="1.5" />
  </svg>
);

export const IconText = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3.5 5V3.5H11.5V5M7.5 3.5V12.5M5.5 12.5H9.5" />
  </svg>
);

export const IconBrush = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M13 3L7.5 8.5" />
    <path d="M5.5 9.5C4.2 9.5 3.5 10.5 3.5 11.8C3.5 12.4 3 13 2.5 13C3.8 13.5 5.8 13.5 7 12.3C7.7 11.6 7.7 10.3 7 9.6C6.6 9.2 6 9.5 5.5 9.5Z" />
  </svg>
);

export const IconEraser = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M9.5 3.5L13.5 7.5L7.5 13.5H4L2.5 12L9.5 3.5Z" />
    <path d="M6.5 7L10.5 11" />
    <path d="M8 13.5H13.5" />
  </svg>
);

export const IconEyedropper = ({ className }: IconProps) => (
  <Pipette size={14} strokeWidth={1.7} className={cls(className)} />
);

export const IconHand = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M6.5 8V3.5M8.5 7.5V2.5M10.5 8V3.5M12.5 9V5.5M4.5 9.5L3.5 7.5C3.2 7 3.7 6.3 4.3 6.5L6.5 8" />
    <path d="M4.5 9.5C5.2 12 6.8 13.5 9 13.5C11.2 13.5 12.5 11.8 12.5 9" />
  </svg>
);

export const IconZoom = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5L13.5 13.5" />
  </svg>
);

export const IconZoomIn = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5L13.5 13.5M7.5 5V9M5.5 7H9.5" />
  </svg>
);

export const IconZoomOut = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5L13.5 13.5M5 7H9" />
  </svg>
);

export const IconFit = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 5.5V3.5C2.5 3 3 2.5 3.5 2.5H5.5M10.5 2.5H12.5C13 2.5 13.5 3 13.5 3.5V5.5M13.5 10.5V12.5C13.5 13 13 13.5 12.5 13.5H10.5M5.5 13.5H3.5C3 13.5 2.5 13 2.5 12.5V10.5" />
    <rect x="5.5" y="5.5" width="5" height="5" rx="1" />
  </svg>
);

export const IconUndo = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M4 6.5H10C12 6.5 13.5 8 13.5 10C13.5 12 12 13.5 10 13.5H7" />
    <path d="M6.5 4L4 6.5L6.5 9" />
  </svg>
);

export const IconRedo = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M12 6.5H6C4 6.5 2.5 8 2.5 10C2.5 12 4 13.5 6 13.5H9" />
    <path d="M9.5 4L12 6.5L9.5 9" />
  </svg>
);

export const IconMenu = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5H13.5M2.5 8.5H13.5M2.5 12.5H13.5" />
  </svg>
);

export const IconChevronDown = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M4.5 6.5L8 10L11.5 6.5" />
  </svg>
);

export const IconChevronRight = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M6.5 4.5L10 8L6.5 11.5" />
  </svg>
);

export const IconCheck = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3.5 8.5L6.5 11.5L12.5 4.5" />
  </svg>
);

export const IconEye = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2 8C3.6 5 5.6 4 8 4C10.4 4 12.4 5 14 8C12.4 11 10.4 12 8 12C5.6 12 3.6 11 2 8Z" />
    <circle cx="8" cy="8" r="1.5" />
  </svg>
);

export const IconEyeOff = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 2.5L13.5 13.5" />
    <path d="M6.2 4.3C6.8 4.1 7.4 4 8 4C10.4 4 12.4 5 14 8C13.4 9.1 12.7 10 11.9 10.6M9.8 11.7C9.2 11.9 8.6 12 8 12C5.6 12 3.6 11 2 8C2.6 6.9 3.3 6 4.1 5.4" />
  </svg>
);

export const IconLock = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="3.5" y="7.5" width="9" height="6" rx="1" />
    <path d="M5.5 7.5V5C5.5 3.6 6.6 2.5 8 2.5C9.4 2.5 10.5 3.6 10.5 5V7.5" />
  </svg>
);

export const IconUnlock = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="3.5" y="7.5" width="9" height="6" rx="1" />
    <path d="M5.5 7.5V5C5.5 3.6 6.6 2.5 8 2.5C9.1 2.5 10 3.2 10.3 4.2" />
  </svg>
);

export const IconPlus = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M7.5 3V12M3 7.5H12" />
  </svg>
);

export const IconMinus = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3 7.5H12" />
  </svg>
);

export const IconTrash = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5H13.5M5.5 4.5V2.5H10.5V4.5M4.5 4.5V12.5C4.5 13 5 13.5 5.5 13.5H10.5C11 13.5 11.5 13 11.5 12.5V4.5" />
    <path d="M6.5 7V11M9.5 7V11" />
  </svg>
);

export const IconCopy = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1" />
    <path d="M10.5 5.5V3.5C10.5 3 10 2.5 9.5 2.5H3.5C3 2.5 2.5 3 2.5 3.5V9.5C2.5 10 3 10.5 3.5 10.5H5.5" />
  </svg>
);

export const IconPaste = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="3.5" y="3.5" width="9" height="10" rx="1" />
    <path d="M6 2.5H10V4.5H6V2.5Z" />
  </svg>
);

export const IconDuplicate = IconCopy;

export const IconGroup = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="2.5" width="4" height="4" />
    <rect x="9.5" y="9.5" width="4" height="4" />
    <path d="M6.5 4.5H11.5V9.5M4.5 6.5V11.5H9.5" />
  </svg>
);

export const IconComponent = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M8 2.5L10 4.5L8 6.5L6 4.5L8 2.5Z" />
    <path d="M11.5 6L13.5 8L11.5 10L9.5 8L11.5 6Z" />
    <path d="M4.5 6L6.5 8L4.5 10L2.5 8L4.5 6Z" />
    <path d="M8 9.5L10 11.5L8 13.5L6 11.5L8 9.5Z" />
  </svg>
);

export const IconInstance = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M8 2.5L13.5 8L8 13.5L2.5 8L8 2.5Z" />
  </svg>
);

export const IconAutoLayout = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="2.5" width="4" height="11" rx="1" />
    <rect x="9.5" y="2.5" width="4" height="11" rx="1" />
  </svg>
);

export const IconMask = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M7.5 2.5V13.5" />
    <path d="M7.5 4.5L12 9M7.5 8L11 11.5" />
  </svg>
);

export const IconImage = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="3.5" width="11" height="9" rx="1" />
    <circle cx="5.5" cy="6.5" r="1" />
    <path d="M3 11.5L6.5 8L9 10.5L11 8.5L13 10.5" />
  </svg>
);

export const IconAlignLeft = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 2V14" />
    <rect x="4.5" y="3.5" width="9" height="3" rx="0.5" />
    <rect x="4.5" y="9.5" width="6" height="3" rx="0.5" />
  </svg>
);

export const IconAlignCenterH = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M7.5 2V14" />
    <rect x="3.5" y="3.5" width="8" height="3" rx="0.5" />
    <rect x="4.5" y="9.5" width="6" height="3" rx="0.5" />
  </svg>
);

export const IconAlignRight = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M13.5 2V14" />
    <rect x="2.5" y="3.5" width="9" height="3" rx="0.5" />
    <rect x="5.5" y="9.5" width="6" height="3" rx="0.5" />
  </svg>
);

export const IconAlignTop = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2 2.5H14" />
    <rect x="3.5" y="4.5" width="3" height="9" rx="0.5" />
    <rect x="9.5" y="4.5" width="3" height="6" rx="0.5" />
  </svg>
);

export const IconAlignCenterV = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2 7.5H14" />
    <rect x="3.5" y="3.5" width="3" height="8" rx="0.5" />
    <rect x="9.5" y="4.5" width="3" height="6" rx="0.5" />
  </svg>
);

export const IconAlignBottom = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2 13.5H14" />
    <rect x="3.5" y="2.5" width="3" height="9" rx="0.5" />
    <rect x="9.5" y="5.5" width="3" height="6" rx="0.5" />
  </svg>
);

export const IconDistributeH = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 2V14M13.5 2V14" />
    <rect x="6.5" y="4.5" width="3" height="7" rx="0.5" />
  </svg>
);

export const IconDistributeV = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2 2.5H14M2 13.5H14" />
    <rect x="4.5" y="6.5" width="7" height="3" rx="0.5" />
  </svg>
);

export const IconBoolUnion = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 2.5H9.5V6.5H13.5V13.5H6.5V9.5H2.5V2.5Z" />
  </svg>
);

export const IconBoolSubtract = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 2.5H9.5V6.5H6.5V9.5H2.5V2.5Z" />
    <rect x="6.5" y="6.5" width="7" height="7" strokeDasharray="2 1" />
  </svg>
);

export const IconBoolIntersect = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="2.5" width="7" height="7" strokeDasharray="2 1" />
    <rect x="6.5" y="6.5" width="7" height="7" strokeDasharray="2 1" />
    <rect x="6.5" y="6.5" width="3" height="3" fill="currentColor" stroke="none" />
  </svg>
);

export const IconBoolExclude = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="2.5" width="7" height="7" />
    <rect x="6.5" y="6.5" width="7" height="7" />
  </svg>
);

export const IconFlipH = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M7.5 2.5V13.5M5.5 4.5L2.5 11.5H5.5V4.5ZM9.5 4.5L12.5 11.5H9.5V4.5Z" />
  </svg>
);

export const IconFlipV = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 7.5H13.5M4.5 5.5L11.5 2.5V5.5H4.5ZM4.5 9.5L11.5 12.5V9.5H4.5Z" />
  </svg>
);

export const IconExport = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M7.5 10V2.5M4.5 5.5L7.5 2.5L10.5 5.5M2.5 10.5V13.5H12.5V10.5" />
  </svg>
);

export const IconImport = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M7.5 2.5V10M4.5 7L7.5 10L10.5 7M2.5 10.5V13.5H12.5V10.5" />
  </svg>
);

export const IconFileNew = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3.5 2.5H9.5L12.5 5.5V13.5H3.5V2.5Z" />
    <path d="M9.5 2.5V5.5H12.5" />
  </svg>
);

export const IconFolderOpen = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5C2.5 3.9 3 3.5 3.5 3.5H6.5L8 5.5H12.5C13 5.5 13.5 6 13.5 6.5V11.5C13.5 12 13 12.5 12.5 12.5H3.5C3 12.5 2.5 12 2.5 11.5V4.5Z" />
  </svg>
);

export const IconSave = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 2.5H11L13.5 5V13.5H2.5V2.5Z" />
    <path d="M5.5 2.5V5.5H9.5V2.5M5.5 13.5V9.5H10.5V13.5" />
  </svg>
);

export const IconPage = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="3.5" y="2.5" width="9" height="11" rx="1" />
    <path d="M5.5 5.5H10.5M5.5 8.5H8.5" />
  </svg>
);

export const IconCommand = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M5.5 6.5V5C5.5 4.2 4.8 3.5 4 3.5S2.5 4.2 2.5 5 3.2 6.5 4 6.5H12C12.8 6.5 13.5 5.8 13.5 5S12.8 3.5 12 3.5 10.5 4.2 10.5 5V11C10.5 11.8 11.2 12.5 12 12.5S13.5 11.8 13.5 11 12.8 9.5 12 9.5H4C3.2 9.5 2.5 10.2 2.5 11S3.2 12.5 4 12.5 5.5 11.8 5.5 11V6.5Z" />
  </svg>
);

export const IconKeyboard = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="4.5" width="11" height="7" rx="1" />
    <path d="M4.5 6.5H5.5M7.5 6.5H8.5M10.5 6.5H11.5M5.5 9.5H10.5" />
  </svg>
);

export const IconSearch = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5L13.5 13.5" />
  </svg>
);

export const IconSun = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="8" cy="8" r="2.5" />
    <path d="M7.5 2V3.5M7.5 12.5V14M2 7.5H3.5M12.5 7.5H14M4 4L5 5M11 11L12 12M12 4L11 5M5 11L4 12" />
  </svg>
);

export const IconMoon = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M12.5 9.8C11.7 10.2 10.8 10.4 9.8 10.4C6.9 10.4 4.6 8.1 4.6 5.2C4.6 4.2 4.8 3.3 5.2 2.5C3.3 3.4 2 5.4 2 7.8C2 11 4.6 13.5 7.8 13.5C10.1 13.5 12 12 12.5 9.8Z" />
  </svg>
);

export const IconClose = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M4 4L12 12M12 4L4 12" />
  </svg>
);

export const IconSidebarLeft = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="3.5" width="11" height="9" rx="1" />
    <path d="M6.5 3.5V12.5" />
  </svg>
);

export const IconSidebarRight = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="3.5" width="11" height="9" rx="1" />
    <path d="M9.5 3.5V12.5" />
  </svg>
);

export const IconGrid = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 5.5H13.5M2.5 10.5H13.5M5.5 2.5V13.5M10.5 2.5V13.5" />
  </svg>
);

export const IconCorner = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3.5 12.5V7.5C3.5 5.3 5.3 3.5 7.5 3.5H12.5" />
  </svg>
);

export const IconRotate = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M4.5 11.5H12.5M4.5 11.5V3.5M4.5 11.5C4.5 8 7 5.5 10.5 5.5" />
  </svg>
);

export const IconTextAlignLeft = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5H13.5M2.5 8.5H10.5M2.5 12.5H12" />
  </svg>
);

export const IconTextAlignCenter = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5H13.5M4 8.5H12M3.5 12.5H12.5" />
  </svg>
);

export const IconTextAlignRight = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5H13.5M5.5 8.5H13.5M4 12.5H13.5" />
  </svg>
);

export const IconTextAlignJustify = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5H13.5M2.5 8.5H13.5M2.5 12.5H13.5" />
  </svg>
);

export const IconTextVAlignTop = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3 3.5H12M7.5 5.5V13M5 8L7.5 5.5L10 8" />
  </svg>
);

export const IconTextVAlignMiddle = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3 7.5H12M7.5 2V5.5M5.5 3.5L7.5 5.5L9.5 3.5M7.5 13V9.5M5.5 11.5L7.5 9.5L9.5 11.5" />
  </svg>
);

export const IconTextVAlignBottom = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3 12.5H12M7.5 3V10.5M5 8L7.5 10.5L10 8" />
  </svg>
);

export const IconLayers = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M8 2.5L13.5 5.5L8 8.5L2.5 5.5L8 2.5Z" />
    <path d="M2.5 8.5L8 11.5L13.5 8.5" />
  </svg>
);

export const IconM3Kit = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="2.5" width="4" height="4" rx="0.5" />
    <rect x="9.5" y="2.5" width="4" height="4" rx="0.5" />
    <rect x="2.5" y="9.5" width="4" height="4" rx="0.5" />
    <circle cx="11.5" cy="11.5" r="2" />
  </svg>
);

export const IconShadow = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="2.5" width="8" height="8" rx="1" />
    <path d="M5.5 13.5H12.5C13 13.5 13.5 13 13.5 12.5V5.5" />
  </svg>
);

export const IconBringFront = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="2.5" width="7" height="7" rx="1" />
    <path d="M9.5 6.5H12.5C13 6.5 13.5 7 13.5 7.5V12.5C13.5 13 13 13.5 12.5 13.5H7.5C7 13.5 6.5 13 6.5 12.5V9.5" />
  </svg>
);

export const IconSendBack = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="6.5" y="6.5" width="7" height="7" rx="1" />
    <path d="M6.5 9.5H3.5C3 9.5 2.5 9 2.5 8.5V3.5C2.5 3 3 2.5 3.5 2.5H8.5C9 2.5 9.5 3 9.5 3.5V6.5" />
  </svg>
);

export const IconAlert = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M7.5 4.5V8.5M7.5 11H8.5" />
  </svg>
);

export const IconEmptyBox = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 5.5L8 2.5L13.5 5.5V11L8 14L2.5 11V5.5Z" />
    <path d="M2.5 5.5L8 8.5L13.5 5.5M7.5 8.5V14" />
  </svg>
);

export const IconRename = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M10.5 3.5L12.5 5.5L5.5 12.5H3.5V10.5L10.5 3.5Z" />
  </svg>
);

export const IconLasso = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M8 2.5C4.5 2.5 2.5 4.5 2.5 7C2.5 9.5 4.8 11 8 11C11.2 11 13.5 9.2 13.5 6.8C13.5 4.4 11.2 2.5 8 2.5Z" />
    <circle cx="8" cy="11.5" r="1.5" />
    <path d="M8 13V14.5" />
  </svg>
);

export const IconPencil = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M11.5 2.5L13.5 4.5L5.5 12.5L2.5 13.5L3.5 10.5L11.5 2.5Z" />
    <path d="M9.5 4.5L11.5 6.5" />
  </svg>
);

export const IconArrow = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3 13L13 3M7.5 3H13V8.5" />
  </svg>
);

export const IconRuler = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 5.5H13.5V10.5H2.5V5.5Z" />
    <path d="M5.5 5.5V8M8.5 5.5V9M11.5 5.5V8" />
  </svg>
);

export const IconSparkles = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M8 2L9.2 5.8L13 7L9.2 8.2L8 12L6.8 8.2L3 7L6.8 5.8L8 2Z" />
    <path d="M12.5 10.5L13 12L14.5 12.5L13 13L12.5 14.5L12 13L10.5 12.5L12 12L12.5 10.5Z" />
  </svg>
);

export const IconCode = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M5.5 4.5L2 8L5.5 11.5M10.5 4.5L14 8L10.5 11.5M9 3L7 13" />
  </svg>
);

export const IconSliders = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5H13.5M2.5 8H13.5M2.5 11.5H13.5" />
    <circle cx="5.5" cy="4.5" r="1.5" fill="var(--bg-panel, #ffffff)" />
    <circle cx="10.5" cy="8" r="1.5" fill="var(--bg-panel, #ffffff)" />
    <circle cx="6.5" cy="11.5" r="1.5" fill="var(--bg-panel, #ffffff)" />
  </svg>
);

export const IconImageSparkle = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M9 3.5H3.5C2.9 3.5 2.5 3.9 2.5 4.5V12.5C2.5 13.1 2.9 13.5 3.5 13.5H11.5C12.1 13.5 12.5 13.1 12.5 12.5V8" />
    <circle cx="5.5" cy="7" r="1" />
    <path d="M3 12L6.5 8.5L9 11L10.5 9.5L12 11" />
    <path d="M12.5 1.5L13.1 3.4L15 4L13.1 4.6L12.5 6.5L11.9 4.6L10 4L11.9 3.4L12.5 1.5Z" />
  </svg>
);

export const IconGlobeSearch = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M2.8 8H13.2" />
    <path d="M8 2.5C9.6 4.1 10.4 6 10.4 8C10.4 10 9.6 11.9 8 13.5C6.4 11.9 5.6 10 5.6 8C5.6 6 6.4 4.1 8 2.5Z" />
  </svg>
);

export const IconExternalLink = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M9.5 2.5H13.5V6.5" />
    <path d="M7.5 8.5L13.5 2.5" />
    <path d="M12.5 9V12.5C12.5 13 12 13.5 11.5 13.5H3.5C3 13.5 2.5 13 2.5 12.5V4.5C2.5 4 3 3.5 3.5 3.5H7" />
  </svg>
);

export const IconPlay = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M4.5 3L13 8L4.5 13V3Z" fill="currentColor" stroke="none" />
  </svg>
);

export const IconVariable = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
    <circle cx="11.25" cy="11.25" r="2.25" />
  </svg>
);

export const IconWrap = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M2.5 4.5H13.5" />
    <path d="M2.5 8H11C12.4 8 13.5 9.1 13.5 10.5C13.5 11.9 12.4 13 11 13H8.5" />
    <path d="M10 11.2L8.2 13L10 14.8" />
    <path d="M2.5 12H5.5" />
  </svg>
);

/* -------------------------------------------------------------------------- */
/* FILLED TOOLBAR ICONS (24x24 optically centered, solid fill)                */
/* -------------------------------------------------------------------------- */
const toolCls = (extra?: string) => `w-5 h-5 shrink-0 block ${extra ?? ''}`.trim();

export const IconToolCaretDown = ({ className }: IconProps) => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="currentColor"
    className={`w-3 h-3 shrink-0 block ${className ?? ''}`.trim()}
  >
    <path d="M6.4 8.7a1 1 0 0 1 .7-.3h9.8a1 1 0 0 1 .76 1.65l-4.9 5.5a1 1 0 0 1-1.52 0l-4.9-5.5a1 1 0 0 1 .06-1.35Z" />
  </svg>
);

export const IconToolCursor = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M6.7 3.8a.8.8 0 0 0-1.25.66v13.2a.8.8 0 0 0 1.35.53l3.6-3.7 2.4 5.15a.8.8 0 0 0 1.07.38l1.65-.77a.8.8 0 0 0 .38-1.07l-2.4-5.12 4.65-.68a.8.8 0 0 0 .34-1.45L6.7 3.8Z" />
  </svg>
);

export const IconToolLasso = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 4C7.03 4 3.5 6.95 3.5 10.7c0 3.25 2.7 5.85 6.65 6.48v1.82a1.2 1.2 0 1 0 2.4 0v-1.74c4.3-.32 7.95-3 7.95-6.56C20.5 6.95 16.97 4 12 4Zm0 2.4c3.55 0 6.1 2.04 6.1 4.3 0 2.26-2.55 4.3-6.1 4.3-3.55 0-6.1-2.04-6.1-4.3 0-2.26 2.55-4.3 6.1-4.3Z"
    />
    <circle cx="11.35" cy="16" r="2.2" />
  </svg>
);

export const IconToolFrame = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M8.1 4a1.1 1.1 0 0 1 1.1 1.1V7h5.6V5.1a1.1 1.1 0 1 1 2.2 0V7h1.9a1.1 1.1 0 1 1 0 2.2H17v5.6h1.9a1.1 1.1 0 1 1 0 2.2H17v1.9a1.1 1.1 0 1 1-2.2 0V17H9.2v1.9a1.1 1.1 0 1 1-2.2 0V17H5.1a1.1 1.1 0 1 1 0-2.2H7V9.2H5.1a1.1 1.1 0 0 1 0-2.2H7V5.1A1.1 1.1 0 0 1 8.1 4Zm1.1 5.2v5.6h5.6V9.2H9.2Z" />
  </svg>
);

export const IconToolRect = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <rect x="4" y="5.5" width="16" height="13" rx="2.5" />
  </svg>
);

export const IconToolEllipse = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <circle cx="12" cy="12" r="7.5" />
  </svg>
);

export const IconToolLine = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M5.1 18.9a1.3 1.3 0 0 1 0-1.84L17.06 5.1a1.3 1.3 0 1 1 1.84 1.84L6.94 18.9a1.3 1.3 0 0 1-1.84 0Z" />
  </svg>
);

export const IconToolArrow = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M5.1 18.9a1.3 1.3 0 0 1 0-1.84l8.8-8.8H10.5a1.3 1.3 0 1 1 0-2.6h7.2A1.3 1.3 0 0 1 19 6.96v7.2a1.3 1.3 0 1 1-2.6 0v-3.4l-8.8 8.8a1.3 1.3 0 0 1-1.84 0Z" />
  </svg>
);

export const IconToolPolygon = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M11.1 5a1.05 1.05 0 0 1 1.8 0l6.9 11.8a1.05 1.05 0 0 1-.9 1.58H5.1a1.05 1.05 0 0 1-.9-1.58L11.1 5Z" />
  </svg>
);

export const IconToolStar = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M12 3.8l2.48 5.02 5.54.81-4.01 3.91.95 5.52L12 16.45l-4.96 2.61.95-5.52-4.01-3.91 5.54-.81L12 3.8Z" />
  </svg>
);

export const IconToolPen = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 3.2c.38 0 .74.2.93.53l5.15 8.75a1.1 1.1 0 0 1-.08 1.24l-2.3 3.03H8.3L6 13.72a1.1 1.1 0 0 1-.08-1.24l5.15-8.75c.2-.33.55-.53.93-.53Zm-.55 1.7h1.1v5.15a1.65 1.65 0 1 1-1.1 0V4.9Z"
    />
    <rect x="7.5" y="18" width="9" height="2.6" rx="1" />
  </svg>
);

export const IconToolPencil = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M16.2 4.3a1.6 1.6 0 0 1 2.26 0l1.24 1.24a1.6 1.6 0 0 1 0 2.26l-1.45 1.45-3.5-3.5 1.45-1.45Z" />
    <path d="M13.7 6.8l3.5 3.5-8.6 8.6a1.2 1.2 0 0 1-.56.31l-3.4.85a.65.65 0 0 1-.79-.79l.85-3.4a1.2 1.2 0 0 1 .31-.56L13.7 6.8Z" />
  </svg>
);

export const IconToolText = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M5.2 4.5C4.54 4.5 4 5.04 4 5.7v2.1a1.1 1.1 0 1 0 2.2 0V6.7h4.7v10.6H9.3a1.1 1.1 0 1 0 0 2.2h5.4a1.1 1.1 0 1 0 0-2.2h-1.6V6.7h4.7v1.1a1.1 1.1 0 1 0 2.2 0V5.7c0-.66-.54-1.2-1.2-1.2H5.2Z" />
  </svg>
);

export const IconToolBrush = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M18.9 4.2a1.6 1.6 0 0 1 0 2.26l-7.05 7.05-2.26-2.26 7.05-7.05a1.6 1.6 0 0 1 2.26 0Z" />
    <path d="M8.6 12.25c1.55 0 2.8 1.25 2.8 2.8 0 1.95-1.55 3.7-3.85 3.95-1.45.16-2.9-.35-3.8-1.25-.35-.35-.15-.95.32-1.05.95-.2 1.55-.85 1.73-1.75.25-1.55 1.35-2.7 2.8-2.7Z" />
  </svg>
);

export const IconToolEraser = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M13.15 4.4a2 2 0 0 1 2.83 0l3.62 3.62a2 2 0 0 1 0 2.83l-7.2 7.2a2 2 0 0 1-1.41.58H7.1a2 2 0 0 1-1.41-.58l-1.9-1.9a2 2 0 0 1 0-2.83l9.36-8.92Zm-4.8 7.45-3.14 3.14a.4.4 0 0 0 0 .57l1.82 1.82c.1.1.25.15.4.15h3.22c.15 0 .3-.06.4-.17l1.62-1.62-4.32-3.89Z"
    />
    <rect x="11" y="17.8" width="9" height="2" rx="1" />
  </svg>
);

export const IconToolEyedropper = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M19.35 4.65a2.4 2.4 0 0 0-3.4 0l-2.35 2.35-.7-.7a1.1 1.1 0 0 0-1.56 1.56l.5.5-6.6 6.6a1.5 1.5 0 0 0-.38.68l-.78 3.12a.75.75 0 0 0 .91.91l3.12-.78c.26-.07.5-.2.68-.38l6.6-6.6.5.5a1.1 1.1 0 0 0 1.56-1.56l-.7-.7 2.6-2.6a2.4 2.4 0 0 0 0-3.4Zm-6.1 5.15 1 1-6.2 6.2-1.7.42.42-1.7 6.48-5.92Z"
    />
  </svg>
);

export const IconToolRuler = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M4.8 7.5A1.8 1.8 0 0 0 3 9.3v5.4a1.8 1.8 0 0 0 1.8 1.8h14.4a1.8 1.8 0 0 0 1.8-1.8V9.3a1.8 1.8 0 0 0-1.8-1.8H4.8Zm2.4 1.6v3.1h1.6V9.1H7.2Zm4 0v4.4h1.6V9.1h-1.6Zm4 0v3.1h1.6V9.1h-1.6Z"
    />
  </svg>
);

export const IconToolHand = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path d="M12.2 3.5a1.15 1.15 0 0 1 1.15 1.15v5.6H14V5.15a1.15 1.15 0 1 1 2.3 0v5.1h.65V6.65a1.15 1.15 0 1 1 2.3 0v6.6c0 4.05-2.75 7.25-6.9 7.25-2.95 0-5.15-1.55-6.45-4.05L4.65 14a1.2 1.2 0 0 1 2.02-1.26l1.48 1.8V6.15a1.15 1.15 0 1 1 2.3 0v4.1h.6v-5.6A1.15 1.15 0 0 1 12.2 3.5Z" />
  </svg>
);

export const IconToolZoom = ({ className }: IconProps) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" className={toolCls(className)}>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M10.5 4a6.5 6.5 0 1 0 3.74 11.82l3.82 3.82a1.35 1.35 0 0 0 1.91-1.91l-3.82-3.82A6.5 6.5 0 0 0 10.5 4Zm-4 6.5a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z"
    />
  </svg>
);

export const IconMoreVertical = ({ className }: IconProps) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" className={cls(className)}>
    <circle cx="8" cy="3.5" r="1.2" />
    <circle cx="8" cy="8" r="1.2" />
    <circle cx="8" cy="12.5" r="1.2" />
  </svg>
);

export const IconPortrait = ({ className }: IconProps) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.35"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`w-3.5 h-3.5 shrink-0 block ${className ?? ''}`.trim()}
  >
    <rect x="4" y="2" width="6" height="10" rx="1" />
  </svg>
);

export const IconLandscape = ({ className }: IconProps) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.35"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`w-3.5 h-3.5 shrink-0 block ${className ?? ''}`.trim()}
  >
    <rect x="2" y="4" width="10" height="6" rx="1" />
  </svg>
);

export const IconFullscreen = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M3 6V3H6M10 3H13V6M13 10V13H10M6 13H3V10" />
  </svg>
);

export const IconExitFullscreen = ({ className }: IconProps) => (
  <svg {...base} className={cls(className)}>
    <path d="M6 3V6H3M10 3V6H13M13 10H10V13M3 10H6V13" />
  </svg>
);

