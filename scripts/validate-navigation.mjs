import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateNavigationDocument } from '../src/server/navigation-schema.ts';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
export const DEFAULT_NAVIGATION_FILE = path.join(repoRoot, 'src', 'data', 'navigation.json');

export async function validateNavigationFile(filePath = DEFAULT_NAVIGATION_FILE) {
  const raw = await readFile(filePath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
    if (path.resolve(filePath) === DEFAULT_NAVIGATION_FILE) {
      if ('sites' in parsed) throw new Error('Site entries belong in sites.json');
      parsed.sites = JSON.parse(
        await readFile(path.join(path.dirname(filePath), 'sites.json'), 'utf8'),
      );
    }
  } catch (error) {
    return { ok: false, errors: [`Invalid JSON in ${filePath}: ${error.message}`] };
  }

  const result = validateNavigationDocument(parsed);
  if (!result.ok) return result;

  return {
    ok: true,
    summary: {
      file: filePath,
      schemaVersion: result.data.schemaVersion,
      categories: result.data.categories.length,
      sites: result.data.sites.length,
      visibleSites: result.data.sites.filter((site) => !site.hidden).length,
      hiddenSites: result.data.sites.filter((site) => site.hidden).length,
    },
  };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const fileIndex = process.argv.indexOf('--file');
  const target =
    fileIndex !== -1 && process.argv[fileIndex + 1]
      ? path.resolve(process.argv[fileIndex + 1])
      : DEFAULT_NAVIGATION_FILE;

  const check = await validateNavigationFile(target);
  if (!check.ok) {
    console.error('Navigation validation failed:');
    for (const err of check.errors) console.error(`- ${err}`);
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'valid', ...check.summary }));
  }
}
