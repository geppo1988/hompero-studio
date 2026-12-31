// Copies ../app (the web app) into web/, without the tests: the installer carries these files, so the app works offline.
import { cpSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const src = fileURLToPath(new URL('../app', import.meta.url)), dst = fileURLToPath(new URL('./web', import.meta.url));
const tests = join(src, 'test');
rmSync(dst, { recursive: true, force: true });
cpSync(src, dst, { recursive: true, filter: (p) => !p.startsWith(tests) });
console.log('web/ updated from ../app');
