// Renders the link-preview card (icons/og-image.jpg, 1200×630) with the app's fonts.
// Usage: cd tests && node tools/og.mjs   (needs network for Google Fonts)
import { browser } from '../lib.mjs';
import path from 'node:path';
import fs from 'node:fs';
const root = path.resolve(new URL('../../', import.meta.url).pathname);
const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'icons/icon-512.png')).toString('base64');
const html = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@300&family=Sora:wght@300;400&display=swap" rel="stylesheet">
<style>html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{background:radial-gradient(900px 600px at 26% 50%,#122046 0%,#060A18 55%,#02040B 100%);color:#EAF0FF;font-family:Sora,sans-serif;position:relative}
.icon{position:absolute;left:70px;top:65px;width:500px;height:500px;border-radius:112px;background:url(${icon}) center/cover;box-shadow:0 30px 80px rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.06)}
.txt{position:absolute;left:640px;top:0;bottom:0;right:60px;display:flex;flex-direction:column;justify-content:center;gap:24px}
h1{margin:0;font-family:Unbounded,sans-serif;font-weight:300;font-size:66px;letter-spacing:.14em;line-height:1.08;text-shadow:0 0 40px rgba(116,164,255,.35)}
p{margin:0;font-size:28px;font-weight:300;color:#C9D4F2;line-height:1.35}
.modes{font-size:19px;color:#7C88A8;white-space:nowrap}.modes b{color:#FF8A3D;font-weight:400}
.dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:#74A4FF;box-shadow:0 0 12px #74A4FF;margin-right:12px;vertical-align:middle}</style></head>
<body><div class="icon"></div><div class="txt"><h1>TONE<br>FIELD</h1><p><span class="dot"></span>Ear training you can carry around</p>
<div class="modes">Intervals · Degrees · <b>Sing</b> · Chords · Find the key</div></div></body></html>`;
const b = await browser();
const p = await (await b.newContext({ viewport: { width: 1200, height: 630 } })).newPage();
await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
await p.screenshot({ path: path.join(root, 'icons/og-image.jpg'), type: 'jpeg', quality: 88 });
await b.close();
