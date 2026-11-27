// Serves the app on :8765 and runs every suite. Usage: cd tests && npm install && npm test
// Run one suite: node run.mjs audio   (or behavior / layout)
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const server = spawn('python3', ['-m', 'http.server', '8765'], { cwd: root, stdio: 'ignore' });
await new Promise(r => setTimeout(r, 800));
const suites = process.argv.slice(2).length ? process.argv.slice(2) : ['audio', 'behavior', 'layout'];
let failed = 0;
for (const s of suites) {
  const code = await new Promise(r => spawn('node', [`${s}.mjs`], { cwd: path.join(root, 'tests'), stdio: 'inherit' }).on('exit', r));
  if (code) failed++;
}
server.kill();
process.exit(failed ? 1 : 0);
