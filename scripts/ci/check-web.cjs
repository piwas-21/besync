const fs = require('node:fs/promises');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { chromium } = require('../../apps/web/landing/node_modules/@playwright/test');

const origin = new URL(process.env.WEB_URL ?? `http://127.0.0.1:${process.env.WEB_PORT ?? 4173}`);
const axePath = process.env.AXE_PATH;
const output = path.join(__dirname, '../../apps/web/landing/dist');
const gzipBudget = 350 * 1024;
const chunkBudget = 500 * 1024;

async function auditPage(browser, viewport) {
  const page = await browser.newPage({ viewport, locale: 'en-US' });
  const scripts = new Set();
  try {
    await page.route('**/*', route =>
      new URL(route.request().url()).origin === origin.origin ? route.continue() : route.abort(),
    );
    page.on('response', response => {
      const url = new URL(response.url());
      if (response.ok() && url.origin === origin.origin && url.pathname.startsWith('/assets/') && url.pathname.endsWith('.js')) {
        scripts.add(url.pathname);
      }
    });
    await page.goto(origin.href, { waitUntil: 'networkidle' });
    await page.locator('h1').first().waitFor();
    await page.addScriptTag({ path: axePath });
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run({
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      });
      return result.violations.map(({ id, impact, nodes }) => ({
        id, impact, elements: nodes.map(node => node.target),
      }));
    });
    if (scripts.size === 0) throw new Error('Production JavaScript was not loaded');
    let gzipBytes = 0;
    let largestChunkBytes = 0;
    for (const script of scripts) {
      const contents = await fs.readFile(path.join(output, script));
      gzipBytes += gzipSync(contents).length;
      largestChunkBytes = Math.max(largestChunkBytes, contents.length);
    }
    return { viewport, gzipBytes, largestChunkBytes, violations };
  } finally {
    await page.close();
  }
}

async function main() {
  if (!axePath) throw new Error('Set AXE_PATH to the pinned axe-core script');
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
  });
  try {
    const reports = await Promise.all([
      auditPage(browser, { width: 1440, height: 900 }),
      auditPage(browser, { width: 390, height: 844 }),
    ]);
    console.log(JSON.stringify({ gzipBudget, chunkBudget, reports }, null, 2));
    if (reports.some(report => report.violations.length || report.gzipBytes > gzipBudget || report.largestChunkBytes > chunkBudget)) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
