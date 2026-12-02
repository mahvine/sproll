/**
 * Render the app icon and share card to PNG with the game's real art.
 *   node tools/marketing/render.cjs   (starts its own Vite server)
 * Outputs: assets/share.png (1200×630). The app icon (assets/icon.png) is a
 * supplied illustration now, so it is no longer rendered here (pass `icon` to
 * render the old one to assets/icon-rendered.png).
 */
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const root = path.resolve(__dirname, '../..');
const port = 5299;
(async () => {
  const vite = spawn('npx', ['vite', '--config', 'tools/marketing/vite.config.ts', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
  try {
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(`http://localhost:${port}/promo.html`)).ok) break; } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    const b = await chromium.launch();
    fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(root, 'public'), { recursive: true });
    const jobs = [['share', 1200, 630, 'assets/share.png']];
    if (process.argv.includes('icon')) jobs.push(['icon', 1024, 1024, 'assets/icon-rendered.png']);
    for (const [mode, w, h, out] of jobs) {
      const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      await p.goto(`http://localhost:${port}/promo.html?render=${mode}`);
      await p.waitForTimeout(800);
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: path.join(root, out) });
      console.log('wrote', out, (fs.statSync(path.join(root, out)).size / 1024).toFixed(0) + ' KB');
      await p.close();
    }
    await b.close();
  } finally {
    vite.kill();
  }
})();
