import { cp, copyFile, readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist');
const chapters = JSON.parse(await readFile(join(root, 'guides/data/chapters.json'), 'utf8'));
await mkdir(join(output, 'assets'), { recursive: true });
for (const chapter of chapters)
  await copyFile(join(root, 'guides/pages', chapter.file), join(output, chapter.file));
for (const folder of ['styles', 'scripts']) {
  for (const name of await readdir(join(root, 'guides', folder))) {
    await copyFile(join(root, 'guides', folder, name), join(output, 'assets', name));
  }
}
await cp(join(root, 'guides/assets'), output, { recursive: true });
for (const name of ['robots.txt', 'sitemap.xml', 'LICENSE'])
  await copyFile(join(root, name), join(output, name));
// Persisted keys and step IDs are a compatibility contract, independent of page layout.
const allKeys = chapters
  .filter((chapter) => chapter.storageKey)
  .map((chapter) => chapter.storageKey);
const configs = Object.fromEntries(
  chapters
    .filter((chapter) => chapter.storageKey)
    .map((chapter) => [
      chapter.file,
      { storageKey: chapter.storageKey, resetLabel: chapter.resetLabel, allKeys },
    ]),
);
await writeFile(
  join(output, 'assets/guide-config.js'),
  'window.POE2_PROGRESS = ' +
    JSON.stringify(configs) +
    '[location.pathname.split("/").pop()] || {};\n',
);
console.log('Guide pages, shared assets and stable progress configuration included in dist.');
