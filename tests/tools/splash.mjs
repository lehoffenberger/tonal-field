// Renders iPhone launch images (apple-touch-startup-image) into icons/splash/ and prints the <link> tags.
// Usage: cd tests && node tools/splash.mjs   (needs network for the Google font)
import { browser } from '../lib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const out = path.resolve(new URL('../../icons/splash/', import.meta.url).pathname);
// [css width, css height, device pixel ratio] — current and recent iPhones, portrait
const DEV = [[440,956,3],[402,874,3],[430,932,3],[393,852,3],[428,926,3],[390,844,3],[414,896,3],[375,812,3],[414,896,2],[375,667,2],[320,568,2]];
const icon = 'data:image/png;base64,' + fs.readFileSync(path.resolve(new URL('../../icons/icon-512.png', import.meta.url).pathname)).toString('base64');
const html = `<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@300&display=swap" rel="stylesheet">
<style>html,body{margin:0;height:100%}body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;
background:radial-gradient(70vmax 70vmax at 50% 45%,#0E1838,#02040B 70%)}
img{width:120px;height:120px;border-radius:28px;box-shadow:0 20px 60px rgba(0,0,0,.6)}
span{font-family:Unbounded,sans-serif;font-weight:300;letter-spacing:.32em;font-size:14px;color:#EAF0FF}</style></head>
<body><img src="${icon}"><span>TONAL FIELD</span></body></html>`;
const b = await browser(); const tags = [];
for (const [w, h, d] of DEV) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d })).newPage();
  await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  const f = `launch-${w * d}x${h * d}.png`; await p.screenshot({ path: path.join(out, f) });
  tags.push(`<link rel="apple-touch-startup-image" href="icons/splash/${f}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)">`);
  await p.close();
}
await b.close(); console.log(tags.join('\n'));
