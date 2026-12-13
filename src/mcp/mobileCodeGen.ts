import type { AutoLayoutConfig, Page, SceneNode } from '../engine/types.ts';

function toPascal(name: string, fallback = 'GeneratedView'): string {
  const parts = (name || fallback)
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  const joined = parts.map((p) => p[0].toUpperCase() + p.slice(1)).join('');
  return /^[0-9]/.test(joined) ? `Component${joined}` : joined;
}

function hexToComposeColor(hex: string, opacity = 1): string {
  const clean = hex.replace('#', '').padEnd(6, '0').slice(0, 6).toUpperCase();
  const alpha = Math.round(Math.max(0, Math.min(1, opacity)) * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `Color(0x${alpha}${clean})`;
}

function hexToSwiftColor(hex: string, opacity = 1): string {
  const clean = hex.replace('#', '').padEnd(6, '0').slice(0, 6);
  const r = (parseInt(clean.slice(0, 2), 16) / 255).toFixed(3);
  const g = (parseInt(clean.slice(2, 4), 16) / 255).toFixed(3);
  const b = (parseInt(clean.slice(4, 6), 16) / 255).toFixed(3);
  return opacity < 0.995
    ? `Color(red: ${r}, green: ${g}, blue: ${b}).opacity(${Number(opacity.toFixed(2))})`
    : `Color(red: ${r}, green: ${g}, blue: ${b})`;
}

function composeBrushExpr(fill: NonNullable<SceneNode['fills'][number]>): string | null {
  if ((fill.type === 'linear' || fill.type === 'radial') && fill.gradientStops && fill.gradientStops.length >= 2) {
    const colors = fill.gradientStops
      .map((s) => hexToComposeColor(s.color, (s.opacity ?? 1) * fill.opacity))
      .join(', ');
    return fill.type === 'radial'
      ? `Brush.radialGradient(colors = listOf(${colors}))`
      : `Brush.linearGradient(colors = listOf(${colors}))`;
  }
  return null;
}

function renderComposeNode(
  page: Page,
  id: string,
  indent = '    ',
  isPositionedInBox = false
): string {
  const node = page.nodes[id];
  if (!node || !node.visible) return '';

  const fill = node.fills.find((f) => f.visible);
  const stroke = node.strokes.find((s) => s.visible && s.width > 0);
  const al: AutoLayoutConfig | undefined = node.autoLayout;
  const shadow = (node.shadows?.find((s) => s.visible)) ?? (node.shadow?.visible ? node.shadow : undefined);

  const mods: string[] = [];
  if (isPositionedInBox && (Math.round(node.x) !== 0 || Math.round(node.y) !== 0)) {
    mods.push(`.offset(x = ${Math.round(node.x)}.dp, y = ${Math.round(node.y)}.dp)`);
  }
  if (node.layoutSizingHorizontal === 'fill') mods.push('.fillMaxWidth()');
  else if (node.layoutSizingHorizontal !== 'hug') mods.push(`.width(${Math.round(node.width)}.dp)`);
  if (node.layoutSizingVertical === 'fill') mods.push('.fillMaxHeight()');
  else if (node.layoutSizingVertical !== 'hug') mods.push(`.height(${Math.round(node.height)}.dp)`);

  const shapeExpr =
    node.type === 'ellipse'
      ? 'CircleShape'
      : node.cornerRadii && node.cornerRadii.some((r) => r > 0)
        ? `RoundedCornerShape(topStart = ${Math.round(node.cornerRadii[0])}.dp, topEnd = ${Math.round(node.cornerRadii[1])}.dp, bottomEnd = ${Math.round(node.cornerRadii[2])}.dp, bottomStart = ${Math.round(node.cornerRadii[3])}.dp)`
        : node.cornerRadius > 0
          ? `RoundedCornerShape(${Math.round(node.cornerRadius)}.dp)`
          : 'RectangleShape';

  if (shadow) {
    mods.push(`.shadow(elevation = ${Math.max(1, Math.round(shadow.blur / 2))}.dp, shape = ${shapeExpr})`);
  }
  if (node.clipContent || node.cornerRadius > 0 || node.type === 'ellipse') {
    mods.push(`.clip(${shapeExpr})`);
  }
  if (fill) {
    const brush = composeBrushExpr(fill);
    if (brush) mods.push(`.background(brush = ${brush}, shape = ${shapeExpr})`);
    else mods.push(`.background(${hexToComposeColor(fill.color, fill.opacity)}, ${shapeExpr})`);
  }
  if (stroke) {
    mods.push(`.border(${stroke.width}.dp, ${hexToComposeColor(stroke.color, stroke.opacity)}, ${shapeExpr})`);
  }
  if (al && al.mode !== 'none') {
    mods.push(`.padding(start = ${al.paddingLeft}.dp, top = ${al.paddingTop}.dp, end = ${al.paddingRight}.dp, bottom = ${al.paddingBottom}.dp)`);
  }

  const modStr = `Modifier${mods.join('')}`;

  if (node.type === 'text') {
    const colorArg = fill ? `, color = ${hexToComposeColor(fill.color, fill.opacity)}` : '';
    const fs = Math.round(node.fontSize || 16);
    const fw = node.fontWeight && node.fontWeight >= 600 ? ', fontWeight = FontWeight.SemiBold' : '';
    const ta =
      node.textAlign === 'center'
        ? ', textAlign = TextAlign.Center'
        : node.textAlign === 'right'
          ? ', textAlign = TextAlign.End'
          : '';
    const lh = node.lineHeight ? `, lineHeight = ${Math.round(fs * node.lineHeight)}.sp` : '';
    const ls = node.letterSpacing ? `, letterSpacing = ${node.letterSpacing}.sp` : '';
    const escaped = (node.text || '').replace(/"/g, '\\"').replace(/\n/g, '\\n');
    const textMod = mods.length > 0 ? `, modifier = ${modStr}` : '';
    return `${indent}Text(text = "${escaped}", fontSize = ${fs}.sp${fw}${ta}${lh}${ls}${colorArg}${textMod})`;
  }

  const childInBox = !al || al.mode === 'none';
  const childrenCode = node.children
    .map((cid) => renderComposeNode(page, cid, `${indent}    `, childInBox))
    .filter(Boolean)
    .join('\n');

  if (al?.mode === 'vertical') {
    const spacing = al.gap ? `, verticalArrangement = Arrangement.spacedBy(${al.gap}.dp)` : '';
    return `${indent}Column(modifier = ${modStr}${spacing}) {\n${childrenCode}\n${indent}}`;
  }
  if (al?.mode === 'horizontal') {
    const spacing = al.gap ? `, horizontalArrangement = Arrangement.spacedBy(${al.gap}.dp)` : '';
    return `${indent}Row(modifier = ${modStr}${spacing}) {\n${childrenCode}\n${indent}}`;
  }
  if (childrenCode) {
    return `${indent}Box(modifier = ${modStr}) {\n${childrenCode}\n${indent}}`;
  }
  return `${indent}Box(modifier = ${modStr})`;
}

export function generateComposeCode(page: Page, rootIds: string[]): string {
  const first = page.nodes[rootIds[0]];
  const compName = toPascal(first?.name || page.name || 'VectorFlowScreen');
  const body = rootIds.map((id) => renderComposeNode(page, id)).filter(Boolean).join('\n');
  return `import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun ${compName}() {
${body || '    Box(modifier = Modifier.fillMaxSize())'}
}`;
}

function swiftGradientStops(fill: NonNullable<SceneNode['fills'][number]>): string {
  const stops = fill.gradientStops ?? [];
  return stops
    .map((s) => `.init(color: ${hexToSwiftColor(s.color, (s.opacity ?? 1) * fill.opacity)}, location: ${Number(s.offset.toFixed(2))})`)
    .join(', ');
}

function swiftFillExpr(fill: NonNullable<SceneNode['fills'][number]>, w: number, h: number): string {
  if (fill.type === 'linear' && fill.gradientStops && fill.gradientStops.length >= 2) {
    const rad = ((fill.gradientAngle ?? 135) - 90) * (Math.PI / 180);
    const sx = Number((0.5 - Math.cos(rad) * 0.5).toFixed(2));
    const sy = Number((0.5 - Math.sin(rad) * 0.5).toFixed(2));
    const ex = Number((0.5 + Math.cos(rad) * 0.5).toFixed(2));
    const ey = Number((0.5 + Math.sin(rad) * 0.5).toFixed(2));
    return `LinearGradient(stops: [${swiftGradientStops(fill)}], startPoint: UnitPoint(x: ${sx}, y: ${sy}), endPoint: UnitPoint(x: ${ex}, y: ${ey}))`;
  }
  if (fill.type === 'radial' && fill.gradientStops && fill.gradientStops.length >= 2) {
    const endR = Math.round(Math.max(w, h) / 2);
    return `RadialGradient(stops: [${swiftGradientStops(fill)}], center: .center, startRadius: 0, endRadius: ${endR})`;
  }
  return hexToSwiftColor(fill.color, fill.opacity);
}

function renderSwiftNode(
  page: Page,
  id: string,
  indent = '        ',
  isPositionedInZStack = false
): string {
  const node = page.nodes[id];
  if (!node || !node.visible) return '';

  const fill = node.fills.find((f) => f.visible);
  const stroke = node.strokes.find((s) => s.visible && s.width > 0);
  const al: AutoLayoutConfig | undefined = node.autoLayout;
  const shadow = (node.shadows?.find((s) => s.visible)) ?? (node.shadow?.visible ? node.shadow : undefined);
  const r = Math.round(node.cornerRadius || 0);

  const appendCommonModifiers = (lines: string[]) => {
    if (node.opacity < 0.995) {
      lines.push(`${indent}    .opacity(${Number(node.opacity.toFixed(2))})`);
    }
    if (node.blur && node.blur > 0) {
      lines.push(`${indent}    .blur(radius: ${Number((node.blur / 2).toFixed(1))})`);
    }
    if (node.rotation) {
      lines.push(`${indent}    .rotationEffect(.degrees(${Number(node.rotation.toFixed(1))}))`);
    }
    if (shadow) {
      lines.push(
        `${indent}    .shadow(color: ${hexToSwiftColor(shadow.color, shadow.opacity)}, radius: ${Number((shadow.blur / 2).toFixed(1))}, x: ${Math.round(shadow.x)}, y: ${Math.round(shadow.y)})`
      );
    }
    if (isPositionedInZStack && (Math.round(node.x) !== 0 || Math.round(node.y) !== 0)) {
      lines.push(`${indent}    .offset(x: ${Math.round(node.x)}, y: ${Math.round(node.y)})`);
    }
  };

  if (node.type === 'text') {
    const escaped = (node.text || '').replace(/"/g, '\\"').replace(/\n/g, '\\n');
    const fs = Math.round(node.fontSize || 16);
    const weight = node.fontWeight && node.fontWeight >= 600 ? '.semibold' : '.regular';
    const align =
      node.textAlign === 'center' ? '.center' : node.textAlign === 'right' ? '.trailing' : '.leading';
    const lines = [
      `${indent}Text("${escaped}")`,
      `${indent}    .font(.system(size: ${fs}, weight: ${weight}))`,
      `${indent}    .multilineTextAlignment(${align})`,
      `${indent}    .frame(width: ${Math.round(node.width)}, height: ${Math.round(node.height)}, alignment: ${node.textAlign === 'center' ? '.center' : node.textAlign === 'right' ? '.trailing' : '.leading'})`,
    ];
    if (fill) lines.push(`${indent}    .foregroundColor(${hexToSwiftColor(fill.color, fill.opacity)})`);
    appendCommonModifiers(lines);
    return lines.join('\n');
  }

  const childInZStack = !al || al.mode === 'none';
  const childrenCode = node.children
    .map((cid) => renderSwiftNode(page, cid, `${indent}    `, childInZStack))
    .filter(Boolean)
    .join('\n');

  const container =
    al?.mode === 'vertical'
      ? `VStack(alignment: .leading, spacing: ${al.gap ?? 12})`
      : al?.mode === 'horizontal'
        ? `HStack(alignment: .center, spacing: ${al.gap ?? 12})`
        : 'ZStack(alignment: .topLeading)';

  const shapeType =
    node.type === 'ellipse'
      ? Math.abs(node.width - node.height) < 0.5
        ? 'Circle()'
        : 'Ellipse()'
      : node.cornerRadii && node.cornerRadii.some((cr) => cr > 0)
        ? `UnevenRoundedRectangle(topLeadingRadius: ${Math.round(node.cornerRadii[0])}, bottomLeadingRadius: ${Math.round(node.cornerRadii[3])}, bottomTrailingRadius: ${Math.round(node.cornerRadii[2])}, topTrailingRadius: ${Math.round(node.cornerRadii[1])})`
        : `RoundedRectangle(cornerRadius: ${r})`;

  const lines: string[] = [];
  if (childrenCode) {
    lines.push(`${indent}${container} {`);
    lines.push(childrenCode);
    lines.push(`${indent}}`);
  } else {
    lines.push(`${indent}${shapeType}`);
    if (fill) lines.push(`${indent}    .fill(${swiftFillExpr(fill, node.width, node.height)})`);
    else lines.push(`${indent}    .fill(Color.clear)`);
  }

  if (al && al.mode !== 'none') {
    lines.push(
      `${indent}    .padding(EdgeInsets(top: ${al.paddingTop}, leading: ${al.paddingLeft}, bottom: ${al.paddingBottom}, trailing: ${al.paddingRight}))`
    );
  }
  const wArg =
    node.layoutSizingHorizontal === 'fill'
      ? 'maxWidth: .infinity'
      : node.layoutSizingHorizontal === 'hug'
        ? ''
        : `width: ${Math.round(node.width)}`;
  const hArg =
    node.layoutSizingVertical === 'fill'
      ? 'maxHeight: .infinity'
      : node.layoutSizingVertical === 'hug'
        ? ''
        : `height: ${Math.round(node.height)}`;
  const frameArgs = [wArg, hArg].filter(Boolean).join(', ');
  if (frameArgs) lines.push(`${indent}    .frame(${frameArgs}, alignment: .topLeading)`);

  if (childrenCode && fill) {
    lines.push(`${indent}    .background(${swiftFillExpr(fill, node.width, node.height)})`);
  }
  if (childrenCode && (node.clipContent || r > 0)) {
    lines.push(`${indent}    .clipShape(${shapeType})`);
  }
  if (stroke) {
    lines.push(
      `${indent}    .overlay(${shapeType}.stroke(${hexToSwiftColor(stroke.color, stroke.opacity)}, lineWidth: ${stroke.width}))`
    );
  }
  appendCommonModifiers(lines);
  return lines.join('\n');
}

export function generateSwiftUiCode(page: Page, rootIds: string[]): string {
  const first = page.nodes[rootIds[0]];
  const structName = toPascal(first?.name || page.name || 'VectorFlowView');
  const body = rootIds.map((id) => renderSwiftNode(page, id)).filter(Boolean).join('\n');
  return `import SwiftUI

struct ${structName}: View {
    var body: some View {
${body || '        EmptyView()'}
    }
}`;
}
