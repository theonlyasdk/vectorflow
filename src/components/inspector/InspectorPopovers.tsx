import React from 'react';
import { DesignStore } from '../../engine/store';
import { KitColorToken } from '../../engine/kits';
import { Page, SceneNode } from '../../engine/types';
import { ColorPickerPopover } from '../Controls';
import { resolveShapeTextColor } from '../../engine/renderer';
import { ActivePopover, getNodeShadows, mutateNodeShadows } from './inspectorShared';

export const InspectorPopovers: React.FC<{
  store: DesignStore;
  page: Page;
  selIds: string[];
  primary: SceneNode | null;
  kitTokens?: KitColorToken[];
  popover: NonNullable<ActivePopover>;
  popRightOffset: number;
  setPopover: React.Dispatch<React.SetStateAction<ActivePopover>>;
}> = ({ store, page, selIds, primary, kitTokens, popover, popRightOffset, setPopover }) => (
        <div
          data-popover-root
          style={{ right: popRightOffset, top: popover.top }}
          className="fixed z-50"
        >
          {popover.kind === 'canvasBg' && (
            <ColorPickerPopover
              color={page.background || '#E8E9EC'}
              swatches={kitTokens}
              onChangeColor={(hex) =>
                store.mutateDoc((_d, p) => {
                  p.background = hex;
                })
              }
              onClose={() => setPopover(null)}
            />
          )}

          {popover.kind === 'fill' && primary?.fills[popover.index ?? 0] && (() => {
            const fIdx = popover.index ?? 0;
            const targetFill = primary.fills[fIdx];
            if (!targetFill) return null;
            return (
              <ColorPickerPopover
                color={targetFill.color}
                opacity={targetFill.opacity}
                fill={targetFill}
                swatches={kitTokens}
                allowGradient
                onEyedropper={() => store.setTool('eyedropper')}
                onChangeColor={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    if (!n.fills[fIdx]) return;
                    n.fills[fIdx].color = hex;
                    n.fills[fIdx].colorStyleId = null;
                    if (n.fills[fIdx].gradientStops?.[0]) {
                      n.fills[fIdx].gradientStops![0].color = hex;
                    }
                  }, false)
                }
                onChangeOpacity={(op) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.fills[fIdx]) n.fills[fIdx].opacity = op;
                  }, false)
                }
                onSetFillType={(nextType) =>
                  store.updateNodes(selIds, (n) => {
                    const f = n.fills[fIdx];
                    if (!f) return;
                    f.type = nextType;
                    if ((nextType === 'linear' || nextType === 'radial' || nextType === 'conic') && (!f.gradientStops || f.gradientStops.length < 2)) {
                      f.gradientAngle = f.gradientAngle ?? 135;
                      f.gradientStops = [
                        { offset: 0, color: f.color },
                        { offset: 1, color: '#6750A4' },
                      ];
                    }
                  })
                }
                onChangeFillPatch={(patch) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.fills[fIdx]) Object.assign(n.fills[fIdx], patch);
                  }, false)
                }
                onChangeGradientEnd={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.fills[fIdx]?.gradientStops?.[1]) {
                      n.fills[fIdx].gradientStops![1].color = hex;
                    }
                  }, false)
                }
                onChangeGradientAngle={(deg) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.fills[fIdx]) n.fills[fIdx].gradientAngle = deg;
                  }, false)
                }
                onClose={() => setPopover(null)}
              />
            );
          })()}

          {popover.kind === 'selectionColor' && popover.hex && (
            <ColorPickerPopover
              color={popover.hex}
              headerLabel="Selection Color"
              swatches={kitTokens}
              onChangeColor={(hex) => {
                if (popover.hex) {
                  store.replaceSelectionColor(selIds, popover.hex, hex);
                  setPopover((prev) => (prev ? { ...prev, hex } : null));
                }
              }}
              onClose={() => setPopover(null)}
            />
          )}

          {popover.kind === 'gridColor' && primary?.layoutGrids?.[popover.index ?? 0] && (() => {
            const gIdx = popover.index ?? 0;
            const g = primary.layoutGrids![gIdx];
            if (!g) return null;
            return (
              <ColorPickerPopover
                color={g.color}
                opacity={g.opacity}
                headerLabel="Layout Grid Color"
                swatches={kitTokens}
                onChangeColor={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].color = hex;
                  }, false)
                }
                onChangeOpacity={(op) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.layoutGrids?.[gIdx]) n.layoutGrids[gIdx].opacity = op;
                  }, false)
                }
                onClose={() => setPopover(null)}
              />
            );
          })()}

          {popover.kind === 'stroke' && primary?.strokes[popover.index ?? 0] && (() => {
            const stIdx = popover.index ?? 0;
            const targetStroke = primary.strokes[stIdx];
            if (!targetStroke) return null;
            return (
              <ColorPickerPopover
                color={targetStroke.color}
                opacity={targetStroke.opacity}
                swatches={kitTokens}
                onChangeColor={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.strokes[stIdx]) {
                      n.strokes[stIdx].color = hex;
                      n.strokes[stIdx].colorStyleId = null;
                    }
                  }, false)
                }
                onChangeOpacity={(op) =>
                  store.updateNodes(selIds, (n) => {
                    if (n.strokes[stIdx]) n.strokes[stIdx].opacity = op;
                  }, false)
                }
                onClose={() => setPopover(null)}
              />
            );
          })()}

          {popover.kind === 'textColor' && primary && (
            <ColorPickerPopover
              color={resolveShapeTextColor(primary)}
              headerLabel="Shape Text Color"
              swatches={kitTokens}
              onChangeColor={(hex) =>
                store.updateNodes(selIds, (n) => {
                  n.textColor = hex;
                }, false)
              }
              onClose={() => setPopover(null)}
            />
          )}

          {popover.kind === 'shadowColor' && primary && (() => {
            const shIdx = popover.index ?? 0;
            const shList = getNodeShadows(primary);
            const targetShadow = shList[shIdx];
            if (!targetShadow) return null;
            return (
              <ColorPickerPopover
                color={targetShadow.color}
                opacity={targetShadow.opacity}
                swatches={kitTokens}
                onChangeColor={(hex) =>
                  store.updateNodes(selIds, (n) => {
                    mutateNodeShadows(n, (arr) =>
                      arr.map((item, i) => (i === shIdx ? { ...item, color: hex } : item))
                    );
                  }, false)
                }
                onChangeOpacity={(op) =>
                  store.updateNodes(selIds, (n) => {
                    mutateNodeShadows(n, (arr) =>
                      arr.map((item, i) => (i === shIdx ? { ...item, opacity: op } : item))
                    );
                  }, false)
                }
                onClose={() => setPopover(null)}
              />
            );
          })()}
        </div>
);
