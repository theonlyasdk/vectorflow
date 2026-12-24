import { chromium } from 'playwright';
import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'docs', 'screenshots');
const baseUrl = process.env.VECTORFLOW_URL || process.env.BASE_URL || 'http://127.0.0.1:3000';

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  colorScheme: 'light',
  deviceScaleFactor: 1,
});

// Fresh-context seeding: suppress the MCP startup prompt and match the
// clean panel/ruler/minimap state used for the README shots.
await context.addInitScript(() => {
  localStorage.setItem('vectorflow_mcp_startup_pref', 'never');
  localStorage.setItem('vectorflow_documents_view_v1', 'large');
  localStorage.setItem(
    'vecta_panel_prefs_v1',
    JSON.stringify({
      theme: 'light',
      showGridDefault: false,
      showRulers: false,
      showMinimap: false,
      aiEnabled: false,
      prefsVersion: 2,
    })
  );
});

const page = await context.newPage();
page.setDefaultTimeout(30000);
const tid = (id) => page.locator(`[data-testid="${id}"]`);

async function settle(ms = 700) {
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

async function capture(name) {
  const file = path.join(outDir, name);
  const raw = await page.screenshot();
  const compressed = await sharp(raw)
    .png({ compressionLevel: 9, effort: 10, palette: true, quality: 90 })
    .toBuffer();
  await writeFile(file, compressed);
  console.log(`captured docs/screenshots/${name} (${Math.round(compressed.length / 1024)} KB)`);
}

try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await tid('left-tab-layers').waitFor();
  await tid('project-name-input').waitFor();
  await settle();

  // Templates gallery first, before a template is loaded into the workspace.
  await tid('main-menu').click();
  await tid('main-menu-file').hover();
  await tid('main-menu-documents').click();
  const dialog = tid('documents-dialog');
  await dialog.waitFor();
  await tid('documents-tab-templates').click();
  await tid('template-card-tpl_builtin_analytics').waitFor();
  await settle(900);
  await capture('templates-gallery.png');

  // Load the analytics template used by the remaining README shots; opening a
  // template also zooms the canvas to fit.
  await tid('template-card-tpl_builtin_analytics').click();
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(
    () => Boolean(document.querySelector('[data-testid="project-name-input"]')?.value)
  );
  await settle(900);
  await capture('workspace.png');

  await tid('left-tab-kits').click();
  await tid('kits-search').waitFor();
  await settle();
  await capture('design-kits.png');

  await tid('left-tab-layers').click();
  await tid('kits-search').waitFor({ state: 'hidden' });
  await settle();

  await tid('topbar-export').click();
  await tid('export-modal').waitFor();
  await tid('export-download').waitFor();
  await settle(900);
  await capture('export-modal.png');
} finally {
  await browser.close();
}
