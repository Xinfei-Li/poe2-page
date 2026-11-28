import { cp, mkdir, readdir, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, relative, isAbsolute } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist');
// Only generated output inside this repository may be replaced.
const relativeOutput = relative(root, output);
if (relativeOutput !== 'dist' || isAbsolute(relativeOutput)) throw new Error('Invalid output path');
await mkdir(output, { recursive: true });
// Wrangler watches directories on Windows. Keep them and remove only stale build files.
async function clearFiles(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error('Unexpected link in generated output');
    if (entry.isDirectory()) await clearFiles(target);
    else await unlink(target);
  }
}
await clearFiles(output);
await cp(join(root, 'apps/home/dist'), output, { recursive: true });
await cp(join(root, 'apps/market/dist'), join(output, '_market'), { recursive: true });
await mkdir(join(output, 'portal-assets'), { recursive: true });
await cp(join(root, 'apps/portal/styles.css'), join(output, 'portal-assets/portal.css'));
console.log('Built homepage, guides, market, atlas and the xinfei.li portal for one Worker.');
