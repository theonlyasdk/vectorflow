import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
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
  await page.screenshot({ path: file });
  console.log(`captured docs/screenshots/${name}`);
}

try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Layers' }).waitFor();
  await page.getByLabel('Project Name').waitFor();
  await settle();

  // Templates gallery first, before a template is loaded into the workspace.
  await page.getByRole('button', { name: 'Main Menu' }).click();
  await page.getByRole('button', { name: 'File', exact: true }).hover();
  await page.getByRole('button', { name: /Documents/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Templates' }).click();
  await dialog.getByText('Usage & Billing Analytics').waitFor();
  await settle(900);
  await capture('templates-gallery.png');

  // Load the analytics template used by the remaining README shots; opening a
  // template also zooms the canvas to fit.
  await dialog
    .locator('[role="button"]')
    .filter({ hasText: 'Usage & Billing Analytics' })
    .first()
    .click();
  await dialog.waitFor({ state: 'hidden' });
  await page.waitForFunction(() =>
    document
      .querySelector('input[aria-label="Project Name"]')
      ?.value.includes('Usage & Billing')
  );
  await settle(900);
  await capture('workspace.png');

  await page.getByRole('button', { name: 'Kits' }).click();
  await page.waitForFunction(() => document.body.innerText.includes('Filled Button'));
  await settle();
  await capture('design-kits.png');

  await page.getByRole('button', { name: 'Layers' }).click();
  await page.getByText('Billing Analytics').first().waitFor();
  await settle();

  await page.getByRole('button', { name: 'Export', exact: true }).click();
  await page.getByRole('button', { name: /Download PNG/ }).waitFor();
  await settle(900);
  await capture('export-modal.png');
} finally {
  await browser.close();
}
