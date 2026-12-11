import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateNavigationDocument } from '../src/server/navigation-schema.ts';
import { validateSiteConfig } from '../src/server/site-config-schema.ts';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
export const DEFAULT_DATA_DIR = path.join(repoRoot, 'src', 'data');
export const DEFAULT_NAVIGATION_FILE = path.join(DEFAULT_DATA_DIR, 'navigation.json');

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

/**
 * Validate a navigation document. For a `navigation.json` that sits next to `sites.json`
 * (the CMS layout), the two files are combined before validation.
 */
export async function validateNavigationFile(filePath = DEFAULT_NAVIGATION_FILE) {
  let parsed;
  try {
    parsed = await readJson(filePath);
    if (path.basename(filePath) === 'navigation.json' && !('sites' in parsed)) {
      const sitesFile = path.join(path.dirname(filePath), 'sites.json');
      try {
        parsed.sites = await readJson(sitesFile);
      } catch (error) {
        return { ok: false, errors: [`Invalid JSON in ${sitesFile}: ${error.message}`] };
      }
    } else if (path.resolve(filePath) === DEFAULT_NAVIGATION_FILE) {
      throw new Error('Site entries belong in sites.json');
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

export async function validateSiteConfigFile(filePath) {
  let parsed;
  try {
    parsed = await readJson(filePath);
  } catch (error) {
    return { ok: false, errors: [`Invalid JSON in ${filePath}: ${error.message}`] };
  }
  const result = validateSiteConfig(parsed);
  return result.ok
    ? { ok: true }
    : { ok: false, errors: result.errors.map((e) => `${path.basename(filePath)}: ${e}`) };
}

/** Validate every CMS-edited data file: sites.json + navigation.json + site-config.json. */
export async function validateSiteData(dataDir = DEFAULT_DATA_DIR) {
  const navigation = await validateNavigationFile(path.join(dataDir, 'navigation.json'));
  const config = await validateSiteConfigFile(path.join(dataDir, 'site-config.json'));
  const errors = [...(navigation.ok ? [] : navigation.errors), ...(config.ok ? [] : config.errors)];
  return errors.length ? { ok: false, errors } : { ok: true, summary: navigation.summary };
}

/** Throwing variant used by the Astro build hook so a bad CMS save cannot be deployed. */
export async function assertSiteData(dataDir = DEFAULT_DATA_DIR) {
  const check = await validateSiteData(dataDir);
  if (!check.ok) {
    throw new Error(
      `Site data validation failed, build aborted (the live site keeps the previous version):\n- ${check.errors.join('\n- ')}`,
    );
  }
  return check.summary;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const fileIndex = process.argv.indexOf('--file');
  const dirIndex = process.argv.indexOf('--data-dir');
  const check =
    fileIndex !== -1 && process.argv[fileIndex + 1]
      ? await validateNavigationFile(path.resolve(process.argv[fileIndex + 1]))
      : await validateSiteData(
          dirIndex !== -1 && process.argv[dirIndex + 1]
            ? path.resolve(process.argv[dirIndex + 1])
            : DEFAULT_DATA_DIR,
        );
  if (!check.ok) {
    console.error('Site data validation failed:');
    for (const err of check.errors) console.error(`- ${err}`);
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify({ status: 'valid', ...check.summary }));
  }
}
