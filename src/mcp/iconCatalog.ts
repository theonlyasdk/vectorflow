import fs from 'node:fs';
import path from 'node:path';

function findLucideIconsDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'node_modules/lucide-react/dist/esm/icons'),
    path.resolve(path.dirname(process.argv[1] || process.cwd()), '../node_modules/lucide-react/dist/esm/icons'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return null;
}

export function listAvailableIcons(query?: string, limit = 50): string[] {
  const dir = findLucideIconsDir();
  if (!dir) return [];
  const q = query?.trim().toLowerCase();
  const names = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.js') && !f.endsWith('.map'))
    .map((f) => f.slice(0, -3));
  const filtered = q
    ? names
        .filter((n) => n.includes(q))
        .sort((a, b) => {
          const aExact = a === q ? 0 : a.startsWith(q) ? 1 : 2;
          const bExact = b === q ? 0 : b.startsWith(q) ? 1 : 2;
          if (aExact !== bExact) return aExact - bExact;
          return a.length - b.length || a.localeCompare(b);
        })
    : names;
  return filtered.slice(0, limit);
}

export function buildLucideIconSvg(
  iconName: string,
  opts?: { size?: number; color?: string; strokeWidth?: number }
): string {
  const dir = findLucideIconsDir();
  if (!dir) {
    throw new Error('lucide-react icons directory not found in node_modules.');
  }
  const slug = iconName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const filePath = path.join(dir, `${slug}.js`);
  if (!fs.existsSync(filePath)) {
    const suggestions = listAvailableIcons(slug.split('-')[0], 8);
    throw new Error(
      `Icon "${iconName}" not found.${suggestions.length ? ` Similar icons: ${suggestions.join(', ')}` : ''}`
    );
  }

  const src = fs.readFileSync(filePath, 'utf8');
  const match = src.match(/const __iconNode\s*=\s*(\[[\s\S]*?\]);/);
  if (!match) {
    throw new Error(`Could not parse icon geometry for "${iconName}".`);
  }
  // Convert JS object-literal keys (e.g., `d: "..."`, `cx: "12"`) into valid JSON
  const jsonText = match[1].replace(/([,{]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":');
  const nodes = JSON.parse(jsonText) as Array<[string, Record<string, string | number>]>;

  const size = opts?.size ?? 24;
  const color = opts?.color ?? '#141518';
  const strokeWidth = opts?.strokeWidth ?? 2;

  const elements = nodes
    .map(([tag, attrs]) => {
      const attrStr = Object.entries(attrs)
        .filter(([k]) => k !== 'key')
        .map(([k, v]) => `${k}="${String(v)}"`)
        .join(' ');
      return `<${tag} ${attrStr} />`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${elements}</svg>`;
}
