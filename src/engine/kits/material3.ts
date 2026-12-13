import { KitDefinition, M3 } from './types';
import { MATERIAL_3_CORE_ITEMS } from './material3CoreItems';
import { MATERIAL_3_EXTRA_ITEMS } from './material3ExtraItems';

export const MATERIAL_3_KIT: KitDefinition = {
  version: 2,
  id: 'material-3',
  name: 'Material 3',
  description: 'Material 3 Design System components & botanical tonal tokens',
  tokens: [
    { name: 'Primary', role: 'primary', hex: M3.primary, onHex: M3.onPrimary },
    { name: 'Primary Soft', role: 'primary-soft', hex: M3.primarySoft, onHex: M3.onSurface },
    { name: 'Secondary', role: 'secondary', hex: M3.secondary, onHex: M3.onPrimary },
    { name: 'Secondary Container', role: 'secondary-container', hex: M3.secondaryContainer, onHex: M3.onSurface },
    { name: 'Tertiary', role: 'tertiary', hex: M3.tertiary, onHex: M3.onPrimary },
    { name: 'Error', role: 'error', hex: M3.error, onHex: M3.onPrimary },
    { name: 'Error Container', role: 'error-container', hex: M3.errorContainer, onHex: M3.errorDark },
    { name: 'Surface', role: 'surface', hex: M3.surface, onHex: M3.onSurface },
    { name: 'Surface Lowest', role: 'surface-lowest', hex: M3.surfaceLowest, onHex: M3.onSurface },
    { name: 'Surface Low', role: 'surface-low', hex: M3.surfaceLow, onHex: M3.onSurface },
    { name: 'Surface Container', role: 'surface-container', hex: M3.surfaceContainer, onHex: M3.onSurface },
    { name: 'Surface High', role: 'surface-high', hex: M3.surfaceHigh, onHex: M3.onSurface },
    { name: 'Surface Highest', role: 'surface-highest', hex: M3.surfaceHighest, onHex: M3.onSurface },
    { name: 'Outline', role: 'outline', hex: M3.outline, onHex: M3.onPrimary },
  ],
  items: [
    ...MATERIAL_3_CORE_ITEMS,
    ...MATERIAL_3_EXTRA_ITEMS,
  ],
};
