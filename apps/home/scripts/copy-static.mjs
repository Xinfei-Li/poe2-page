import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist');
for (const name of ['robots.txt', 'sitemap.xml', 'LICENSE']) {
  await copyFile(join(root, name), join(output, name));
}
console.log('Static root files copied into dist.');
