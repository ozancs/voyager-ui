// Embedded solver: its own tab in Calibrations, opens a problem's guide, and accepts old issue links.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const server = await createServer({ mode: 'demo', logLevel: 'error', server: { host: '127.0.0.1', port: 0 } });
await server.listen();
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 1000 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`http://127.0.0.1:${server.httpServer.address().port}/#/calibrations`);
  await p.waitForSelector('.cal .tabstrip');
  // not shown until its tab is opened
  assert.equal(await p.locator('.ps.embedded').count(), 0);
  const tab = p.locator('.tabstrip').getByRole('tab', { name: 'Problem Solver', exact: true });
  await tab.click();
  const panel = p.locator('.ps.embedded');
  await panel.locator('.search input').waitFor();
  assert.equal(await tab.getAttribute('aria-selected'), 'true');
  assert.ok(p.url().endsWith('#/calibrations/solver'));
  await panel.locator('.search input').fill('ringing');
  await panel.locator('.rr').first().click();
  await panel.locator('.crumbs').waitFor();
  // an old issue link (#/solver/<id>) opens the tab with the error as evidence
  await p.evaluate(async () => {
    const { state } = await import('/src/store.js');
    state.settings.issues = [
      { id: 'test-issue', msg: 'Lost communication with MCU', source: 'klipper', at: Date.now(), count: 1 },
    ];
    location.hash = '/solver/test-issue';
  });
  await p.waitForTimeout(500);
  assert.equal(await tab.getAttribute('aria-selected'), 'true');
  assert.ok((await panel.innerText()).includes('Lost communication with MCU'));
  await panel.getByRole('button', { name: 'Start over', exact: true }).click();
  await p.waitForTimeout(200);
  assert.ok(p.url().endsWith('#/calibrations/solver'));
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(300);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  assert.deepEqual(errors, []);
  console.log('Solver tab: hidden until opened, problem guide, issue link, reset and phone width passed');
} finally {
  await browser.close();
  await server.close();
}
