import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  compareNavigationSites,
  validateNavigationDocument,
} from '../src/server/navigation-schema.ts';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
export const DEFAULT_NAVIGATION_FILE = path.join(repoRoot, 'src', 'data', 'navigation.json');

export async function validateNavigationFile(filePath = DEFAULT_NAVIGATION_FILE) {
  const raw = await readFile(filePath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    return { ok: false, errors: [`Invalid JSON in ${filePath}: ${error.message}`] };
  }

  const result = validateNavigationDocument(parsed);
  if (!result.ok) return result;

  const sorted = [...result.data.sites].sort(compareNavigationSites);
  const orderingErrors = [];
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].id !== result.data.sites[i].id) {
      orderingErrors.push(
        `sites order is not canonical at index ${i}: expected "${sorted[i].id}", found "${result.data.sites[i].id}".`,
      );
      break;
    }
  }
  if (orderingErrors.length) return { ok: false, errors: orderingErrors };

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
