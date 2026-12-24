import React from 'react';
import { ColorStyle, DropShadowEffect, Page, SceneNode } from '../../engine/types';
import { CustomSelect } from '../Controls';
import { IconVariable } from '../Icons';

export type ActivePopover = null | {
  kind: 'canvasBg' | 'fill' | 'stroke' | 'shadowColor' | 'selectionColor' | 'gridColor' | 'textColor';
  index?: number;
  hex?: string;
  top: number;
};

export function isMixedValue(nodes: SceneNode[], getter: (n: SceneNode) => number): boolean {
  if (nodes.length <= 1) return false;
  const first = getter(nodes[0]);
  for (let i = 1; i < nodes.length; i++) {
    if (Math.abs(getter(nodes[i]) - first) > 0.001) return true;
  }
  return false;
}

export function collectSelectionColors(
  page: Page,
  rootIds: string[]
): Array<{ hex: string; count: number }> {
  const counts = new Map<string, number>();
  const visited = new Set<string>();
  const walk = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const node = page.nodes[id];
    if (!node) return;
    for (const f of node.fills) {
      if (!f.visible) continue;
      if (f.type === 'solid') {
        const hex = f.color.toUpperCase();
        counts.set(hex, (counts.get(hex) || 0) + 1);
      } else if (f.gradientStops) {
        for (const st of f.gradientStops) {
          const hex = st.color.toUpperCase();
          counts.set(hex, (counts.get(hex) || 0) + 1);
        }
      }
    }
    for (const s of node.strokes) {
      if (!s.visible) continue;
      const hex = s.color.toUpperCase();
      counts.set(hex, (counts.get(hex) || 0) + 1);
    }
    if (node.textColor) {
      const hex = node.textColor.toUpperCase();
      counts.set(hex, (counts.get(hex) || 0) + 1);
    }
    for (const cid of node.children) walk(cid);
  };
  for (const rid of rootIds) walk(rid);
  return Array.from(counts.entries()).map(([hex, count]) => ({ hex, count }));
}

export function getNodeShadows(node: SceneNode): DropShadowEffect[] {
  if (node.shadows !== undefined) return node.shadows;
  return node.shadow ? [node.shadow] : [];
}

export function mutateNodeShadows(
  node: SceneNode,
  updater: (list: DropShadowEffect[]) => DropShadowEffect[]
): void {
  const current = getNodeShadows(node).map((s) => ({ ...s }));
  node.shadows = updater(current);
  delete node.shadow;
}


export const IconBtn: React.FC<{
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onPointerDown?: (e: React.PointerEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
}> = ({ title, active, disabled, onClick, onPointerDown, children }) => (
  <button
    type="button"
    title={title}
    disabled={disabled}
    onClick={onClick}
    onPointerDown={onPointerDown}
    className={`h-7 w-7 rounded-[0.3333em] flex items-center justify-center transition-colors duration-100 ${
      disabled
        ? 'opacity-35 cursor-not-allowed text-[var(--text-muted)]'
        : active
          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
    }`}
  >
    {children}
  </button>
);

export const ColorStyleSelect: React.FC<{
  value: string | null | undefined;
  colorStyles: ColorStyle[];
  emptyLabel: string;
  title: string;
  className?: string;
  onChange: (styleId: string | null) => void;
}> = ({ value, colorStyles, emptyLabel, title, className, onChange }) => (
  <CustomSelect
    value={value || ''}
    options={[
      { value: '', label: emptyLabel, icon: <IconVariable /> },
      ...colorStyles.map((cs) => ({
        value: cs.id,
        label: cs.name,
        icon: (
          <span
            style={{ backgroundColor: cs.lightHex }}
            className="w-3 h-3 rounded-full border border-[var(--border-hairline)] block"
          />
        ),
      })),
    ]}
    onChange={(val) => onChange(val || null)}
    title={title}
    className={className}
  />
);

