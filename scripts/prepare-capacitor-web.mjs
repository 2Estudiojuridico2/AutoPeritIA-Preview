import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'www');
const excluded = new Set(['.git', 'node_modules', 'android', 'android-camera', 'www', 'dist', 'scripts', '.github', '.vscode']);
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(root, target, {
  recursive: true,
  filter(source) {
    const relative = path.relative(root, source);
    if (!relative) return true;
    const first = relative.split(path.sep)[0];
    return !excluded.has(first) && !['package.json', 'package-lock.json', 'capacitor.config.ts', 'tsconfig.json'].includes(relative);
  }
});
console.log('Frontend estático preparado en ./www sin modificar los archivos fuente.');
