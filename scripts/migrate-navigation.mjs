import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  buildNavigationDocument,
  defaultNavigationCategories,
  detectForbiddenPrivateKeys,
  mergeNavigationOverrides,
} from '../src/server/navigation-schema.ts';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
export const DEFAULT_SOURCE_URL = 'https://poe2.page/api/navigation/catalog';
export const DEFAULT_OUTPUT_PATH = path.join(repoRoot, 'src', 'data', 'sites.json');
const metadataPath = path.join(repoRoot, 'src', 'data', 'navigation.json');

function parseArgs(argv) {
  const options = {
    sourceUrl: null,
    liveJsonPath: null,
    d1OverridesPath: null,
    seedJsonPath: null,
    outPath: DEFAULT_OUTPUT_PATH,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--source-url') {
      options.sourceUrl = argv[++i];
    } else if (arg === '--live-json') {
      options.liveJsonPath = argv[++i];
    } else if (arg === '--d1-overrides') {
      options.d1OverridesPath = argv[++i];
    } else if (arg === '--seed-json') {
      options.seedJsonPath = argv[++i];
    } else if (arg === '--out') {
      options.outPath = path.resolve(argv[++i]);
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

/**
 * Accept either:
 * 1. Direct JSON array of D1 rows: [{ id, data_json, deleted }, ...]
 * 2. Wrangler `--json` output: [{ results: [{ id, data_json, deleted }, ...], success: true }]
 */
export function extractD1OverrideRows(payload) {
  const privateHits = detectForbiddenPrivateKeys(payload);
  if (privateHits.length) {
    throw new Error(
      `Refusing input containing private/sensitive keys: ${privateHits.join(', ')}. ` +
        'Never feed full DB dumps, guestbook, submissions, or session tables into migration.',
    );
  }
  if (Array.isArray(payload) && payload.length > 0 && Array.isArray(payload[0]?.results)) {
    return payload[0].results;
  }
  if (Array.isArray(payload)) {
    return payload;
  }
  throw new Error(
    'Unrecognized D1 overrides JSON shape; expected [{id, data_json, deleted}] or wrangler --json output.',
  );
}

async function loadBaseNavigation(seedJsonPath = DEFAULT_OUTPUT_PATH) {
  const raw = await readFile(seedJsonPath, 'utf8');
  const parsed = JSON.parse(raw);
  const sites = Array.isArray(parsed) ? parsed : parsed?.sites;
  const metadata =
    path.resolve(seedJsonPath) === DEFAULT_OUTPUT_PATH
      ? JSON.parse(await readFile(metadataPath, 'utf8'))
      : parsed;
  const categories = Array.isArray(metadata?.categories)
    ? metadata.categories
    : defaultNavigationCategories;
  if (!Array.isArray(sites)) {
    throw new Error(`Base navigation JSON at ${seedJsonPath} must contain a sites array.`);
  }
  return { sites, categories };
}

export async function migrateNavigation({
  sourceUrl = null,
  liveJsonPath = null,
  d1OverridesPath = null,
  seedJsonPath = DEFAULT_OUTPUT_PATH,
  fetchImpl = fetch,
} = {}) {
  const chosenSources = [sourceUrl, liveJsonPath, d1OverridesPath].filter(Boolean);
  if (chosenSources.length > 1) {
    throw new Error('Specify at most one source: --source-url, --live-json, or --d1-overrides.');
  }

  let existingCategories = defaultNavigationCategories;
  try {
    const base = await loadBaseNavigation(seedJsonPath);
    if (base.categories.length) existingCategories = base.categories;
  } catch {
    // Use default categories when base file does not exist yet.
  }

  if (d1OverridesPath) {
    const raw = await readFile(d1OverridesPath, 'utf8');
    const parsed = JSON.parse(raw);
    const rows = extractD1OverrideRows(parsed);
    const base = await loadBaseNavigation(seedJsonPath);
    const mergedSites = mergeNavigationOverrides(base.sites, rows);
    return buildNavigationDocument(mergedSites, base.categories);
  }

  let catalogPayload;
  if (liveJsonPath) {
    const raw = await readFile(liveJsonPath, 'utf8');
    catalogPayload = JSON.parse(raw);
  } else {
    const targetUrl = sourceUrl || DEFAULT_SOURCE_URL;
    const response = await fetchImpl(targetUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      throw new Error(
        `Failed to fetch live catalog from ${targetUrl} (HTTP ${response.status}). ` +
          'Migration refuses to silently fall back to default seed so admin overrides are never lost.',
      );
    }
    catalogPayload = await response.json();
  }

  const privateHits = detectForbiddenPrivateKeys(catalogPayload);
  if (privateHits.length) {
    throw new Error(`Refusing catalog containing private keys: ${privateHits.join(', ')}`);
  }
  if (!catalogPayload || !Array.isArray(catalogPayload.sites)) {
    throw new Error('Live catalog payload must be an object containing a "sites" array.');
  }
  return buildNavigationDocument(catalogPayload.sites, existingCategories);
}

export function serializeNavigationDocument(document) {
  return JSON.stringify(document, null, 2) + '\n';
}

export async function runMigrationCli(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (options.help) {
    console.log(
      [
        'Usage: node --experimental-strip-types scripts/migrate-navigation.mjs [options]',
        '',
        'Options:',
        `  --source-url <url>      Read-only live public catalog URL (default: ${DEFAULT_SOURCE_URL})`,
        '  --live-json <path>      Local read-only JSON snapshot in { sites: [...] } shape',
        '  --d1-overrides <path>   Read-only D1 navigation_site_overrides JSON export',
        `  --seed-json <path>      Base navigation JSON for --d1-overrides (default: ${DEFAULT_OUTPUT_PATH})`,
        `  --out <path>            Output path (default: ${DEFAULT_OUTPUT_PATH})`,
        '  --dry-run               Validate and summarize without writing the output file',
      ].join('\n'),
    );
    return;
  }

  const document = await migrateNavigation({
    sourceUrl: options.sourceUrl,
    liveJsonPath: options.liveJsonPath,
    d1OverridesPath: options.d1OverridesPath,
    seedJsonPath: options.seedJsonPath || DEFAULT_OUTPUT_PATH,
  });
  if (path.resolve(options.outPath) === metadataPath)
    throw new Error('Navigation metadata is maintained independently of site imports.');
  const serialized = serializeNavigationDocument(
    path.resolve(options.outPath) === DEFAULT_OUTPUT_PATH ? document.sites : document,
  );

  if (options.dryRun) {
    console.log(
      JSON.stringify(
        {
          status: 'dry-run',
          schemaVersion: document.schemaVersion,
          categories: document.categories.length,
          sites: document.sites.length,
          hiddenSites: document.sites.filter((site) => site.hidden).length,
          firstFiveIds: document.sites.slice(0, 5).map((site) => site.id),
        },
        null,
        2,
      ),
    );
    return;
  }

  let existing = null;
  try {
    existing = await readFile(options.outPath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  if (existing && path.resolve(options.outPath) === DEFAULT_OUTPUT_PATH) {
    const importedIds = new Set(document.sites.map((site) => site.id));
    const missing = JSON.parse(existing).filter((site) => !importedIds.has(site.id));
    if (missing.length) {
      throw new Error(
        `Import would remove ${missing.length} existing sites. Review the snapshot with --out in a temporary directory.`,
      );
    }
  }

  if (existing === serialized) {
    console.log(
      JSON.stringify({
        status: 'unchanged',
        path: options.outPath,
        sites: document.sites.length,
        categories: document.categories.length,
      }),
    );
    return;
  }

  await mkdir(path.dirname(options.outPath), { recursive: true });
  await writeFile(options.outPath, serialized, 'utf8');
  console.log(
    JSON.stringify({
      status: 'written',
      path: options.outPath,
      sites: document.sites.length,
      categories: document.categories.length,
    }),
  );
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await runMigrationCli();
}
