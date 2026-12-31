// Screenshots of the Get the app panel as iPhone Safari and as Android with the install prompt.
import { browser, page } from '../lib.mjs';
import path from 'node:path';
const shots = path.resolve(new URL('../shots/', import.meta.url).pathname);
const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const b = await browser();
for (const skin of ['space', 'radio']) {
  const p = await page(b, { skin, mode: 'degrees' }, { userAgent: ios, colorScheme: 'dark' });
  await p.evaluate(() => { STATS.deg['maj:4'] = { n: 3, c: 2, conf: {} }; openInstall(); }); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(shots, `install-${skin}.png`) }); await p.close();
}
const p = await page(b, { skin: 'space', mode: 'degrees' }, { colorScheme: 'dark' });
await p.evaluate(() => { for (let i = 0; i < 5; i++) { nextQuestion(); answerDegree(Q.target); } }); await p.waitForTimeout(200);
await p.screenshot({ path: path.join(shots, 'nudge-line.png') });
await b.close();
