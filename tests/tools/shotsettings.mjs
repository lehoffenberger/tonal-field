// Screenshots of the settings panel per mode (tests/shots/settings-<skin>-<mode>.png).
import { browser, page } from '../lib.mjs';
import path from 'node:path';
const shots = path.resolve(new URL('../shots/', import.meta.url).pathname);
const b = await browser();
for (const skin of ['space', 'radio']) for (const m of ['degrees', 'context', 'quality']) {
  const p = await page(b, { skin, mode: m, degSet: 'custom', degPick: [0, 3, 4, 7, 10], chordOn: { iii: false } }, { viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
  await p.evaluate(() => openSheet()); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(shots, `settings-${skin}-${m}.png`) }); await p.close();
}
await b.close();
