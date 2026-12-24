import React, { useMemo, useState } from 'react';
import { DesignStore } from '../../engine/store';
import { CodeExportFormat, generateCodeForSelection } from '../../engine/codeGen';
import {
  ColorStyle,
  DEFAULT_CONSTRAINTS,
  DesignVariable,
  HorizontalConstraint,
  LayoutConstraints,
  PrototypeActionType,
  PrototypeInteraction,
  PrototypeTransition,
  PrototypeTrigger,
  SceneNode,
  TextStyle,
  VerticalConstraint,
} from '../../engine/types';
import { CustomCheckbox, CustomSelect, SlidingSegmentedControl } from '../Controls';
import { NumberField } from '../NumberField';
import {
  IconCheck,
  IconCode,
  IconCopy,
  IconMinus,
  IconPlay,
  IconPlus,
  IconTrash,
  IconVariable,
} from '../Icons';

const H_CONSTRAINTS: { value: HorizontalConstraint; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
  { value: 'left-right', label: 'Left & Right' },
  { value: 'center', label: 'Center' },
  { value: 'distribute', label: 'Space Evenly' },
  { value: 'scale', label: 'Scale' },
];

const V_CONSTRAINTS: { value: VerticalConstraint; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'top-bottom', label: 'Top & Bottom' },
  { value: 'center', label: 'Center' },
  { value: 'distribute', label: 'Space Evenly' },
  { value: 'scale', label: 'Scale' },
];

export const ConstraintsEditor: React.FC<{
  constraints?: LayoutConstraints;
  onChange: (next: LayoutConstraints) => void;
}> = ({ constraints, onChange }) => {
  const cur: LayoutConstraints = constraints || DEFAULT_CONSTRAINTS;

  const toggleHPin = (edge: 'left' | 'right') => {
    let next: HorizontalConstraint = cur.horizontal;
    if (edge === 'left') {
      if (cur.horizontal === 'left') next = 'center';
      else if (cur.horizontal === 'right') next = 'left-right';
      else if (cur.horizontal === 'left-right') next = 'right';
      else next = 'left';
    } else {
      if (cur.horizontal === 'right') next = 'center';
      else if (cur.horizontal === 'left') next = 'left-right';
      else if (cur.horizontal === 'left-right') next = 'left';
      else next = 'right';
    }
    onChange({ ...cur, horizontal: next });
  };

  const toggleVPin = (edge: 'top' | 'bottom') => {
    let next: VerticalConstraint = cur.vertical;
    if (edge === 'top') {
      if (cur.vertical === 'top') next = 'center';
      else if (cur.vertical === 'bottom') next = 'top-bottom';
      else if (cur.vertical === 'top-bottom') next = 'bottom';
      else next = 'top';
    } else {
      if (cur.vertical === 'bottom') next = 'center';
      else if (cur.vertical === 'top') next = 'top-bottom';
      else if (cur.vertical === 'top-bottom') next = 'top';
      else next = 'bottom';
    }
    onChange({ ...cur, vertical: next });
  };

  const pinLeft = cur.horizontal === 'left' || cur.horizontal === 'left-right';
  const pinRight = cur.horizontal === 'right' || cur.horizontal === 'left-right';
  const pinTop = cur.vertical === 'top' || cur.vertical === 'top-bottom';
  const pinBottom = cur.vertical === 'bottom' || cur.vertical === 'top-bottom';

  return (
    <div className="p-2.5 space-y-2">
      <div className="text-[0.9167rem] font-medium text-[var(--text-secondary)]">Constraints</div>
      <div className="flex items-center gap-2.5">
        {/* Visual Figma-style pin cross */}
        <div className="relative w-14 h-14 rounded-[0.4167em] bg-[var(--bg-input)] border border-[var(--border-hairline)] shrink-0">
          {/* Inner box */}
          <div className="absolute left-4 top-4 right-4 bottom-4 border border-dashed border-[var(--border-strong)] rounded-[0.1667em]" />

          {/* Top pin */}
          <button
            type="button"
            title="Pin Top"
            onClick={() => toggleVPin('top')}
            className="absolute top-0 left-1/2 -translate-x-1/2 w-4 h-4 flex items-center justify-center"
          >
            <span
              className={`w-[2px] h-2.5 rounded-full ${
                pinTop ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>

          {/* Bottom pin */}
          <button
            type="button"
            title="Pin Bottom"
            onClick={() => toggleVPin('bottom')}
            className="absolute bottom-0 left-1/2 -translate-x-1/2 w-4 h-4 flex items-center justify-center"
          >
            <span
              className={`w-[2px] h-2.5 rounded-full ${
                pinBottom ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>

          {/* Left pin */}
          <button
            type="button"
            title="Pin Left"
            onClick={() => toggleHPin('left')}
            className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center"
          >
            <span
              className={`h-[2px] w-2.5 rounded-full ${
                pinLeft ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>

          {/* Right pin */}
          <button
            type="button"
            title="Pin Right"
            onClick={() => toggleHPin('right')}
            className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 flex items-center justify-center"
          >
            <span
              className={`h-[2px] w-2.5 rounded-full ${
                pinRight ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
              }`}
            />
          </button>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <CustomSelect
            value={cur.horizontal}
            options={H_CONSTRAINTS}
            onChange={(val) => onChange({ ...cur, horizontal: val })}
            title="Horizontal Constraint"
          />
          <CustomSelect
            value={cur.vertical}
            options={V_CONSTRAINTS}
            onChange={(val) => onChange({ ...cur, vertical: val })}
            title="Vertical Constraint"
          />
        </div>
      </div>
    </div>
  );
};

