import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import sites from '../../src/data/sites.json' with { type: 'json' };
export async function localData(page: Page, name: string, value?: string) {
  return page.evaluate(
    async ({ name, value }) => {
      let dir = await navigator.storage.getDirectory();
      for (const sub of ['poe2-page', 'src', 'data']) dir = await dir.getDirectoryHandle(sub);
      const handle = await dir.getFileHandle(name);
      if (value !== undefined) {
        const writer = await handle.createWritable();
        await writer.write(value);
        await writer.close();
      }
      return (await handle.getFile()).text();
    },
    { name, value },
  );
}

export async function openLocalEditor(page: Page, catalog?: typeof sites) {
  await page.addInitScript(() => {
    // The headless picker returns an OPFS directory, not an OS picker grant.
    // Select it again after reload instead of restoring a persisted picker grant.
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      return put.call(this, value instanceof FileSystemDirectoryHandle ? null : value, key);
    };
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle('poe2-page');
  });
  await page.goto('/admin/editor.html', { waitUntil: 'domcontentloaded' });
  const files = Object.fromEntries(
    await Promise.all(
      [
        'src/data/sites.json',
        'src/data/navigation.json',
        'src/data/site-config.json',
        'public/admin/config.yml',
      ].map(async (path) => [path, await readFile(path, 'utf8')]),
    ),
  );
  if (catalog) files['src/data/sites.json'] = JSON.stringify(catalog);
  await page.evaluate(async (files) => {
    const root = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle('poe2-page', { create: true });
    await root.getDirectoryHandle('.git', { create: true });
    for (const [path, text] of Object.entries(files)) {
      const parts = path.split('/');
      let dir = root;
      for (const sub of parts.slice(0, -1))
        dir = await dir.getDirectoryHandle(sub, { create: true });
      const writer = await (
        await dir.getFileHandle(parts.at(-1)!, { create: true })
      ).createWritable();
      await writer.write(text);
      await writer.close();
    }
  }, files);
  await page.getByRole('button', { name: 'Work with Local Repository' }).click();
  return files;
}
