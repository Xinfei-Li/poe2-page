import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, open, readFile, readdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const playwrightCli = path.join(path.dirname(require.resolve('playwright/package.json')), 'cli.js');
const maxRounds = 4;
const maxPackages = 12;

// Chromium libraries and relevant transitive dependencies from Playwright 1.63.0.
// https://github.com/microsoft/playwright/blob/v1.63.0/packages/playwright-core/src/server/registry/nativeDeps.ts#L238
// Unknown libraries, including libc/its loader, deliberately have no fallback.
const libraryPackages = new Map(
  Object.entries({
    'libasound.so.2': 'libasound2t64',
    'libatk-1.0.so.0': 'libatk1.0-0t64',
    'libatk-bridge-2.0.so.0': 'libatk-bridge2.0-0t64',
    'libatomic.so.1': 'libatomic1',
    'libatspi.so.0': 'libatspi2.0-0t64',
    'libcairo-gobject.so.2': 'libcairo-gobject2',
    'libcairo.so.2': 'libcairo2',
    'libcups.so.2': 'libcups2t64',
    'libdbus-1.so.3': 'libdbus-1-3',
    'libdrm.so.2': 'libdrm2',
    'libfontconfig.so.1': 'libfontconfig1',
    'libfreetype.so.6': 'libfreetype6',
    'libgbm.so.1': 'libgbm1',
    'libgio-2.0.so.0': 'libglib2.0-0t64',
    'libglib-2.0.so.0': 'libglib2.0-0t64',
    'libgmodule-2.0.so.0': 'libglib2.0-0t64',
    'libgobject-2.0.so.0': 'libglib2.0-0t64',
    'libharfbuzz.so.0': 'libharfbuzz0b',
    'libnspr4.so': 'libnspr4',
    'libnss3.so': 'libnss3',
    'libnssutil3.so': 'libnss3',
    'libpango-1.0.so.0': 'libpango-1.0-0',
    'libpangocairo-1.0.so.0': 'libpangocairo-1.0-0',
    'libpng16.so.16': 'libpng16-16t64',
    'libsmime3.so': 'libnss3',
    'libX11-xcb.so.1': 'libx11-xcb1',
    'libX11.so.6': 'libx11-6',
    'libxcb-shm.so.0': 'libxcb-shm0',
    'libxcb.so.1': 'libxcb1',
    'libXcomposite.so.1': 'libxcomposite1',
    'libXcursor.so.1': 'libxcursor1',
    'libXdamage.so.1': 'libxdamage1',
    'libXext.so.6': 'libxext6',
    'libXfixes.so.3': 'libxfixes3',
    'libXi.so.6': 'libxi6',
    'libxkbcommon.so.0': 'libxkbcommon0',
    'libXrandr.so.2': 'libxrandr2',
    'libXrender.so.1': 'libxrender1',
  }),
);

async function run(command, args, { cwd = root, env = process.env, capture = false } = {}) {
  const child = spawn(command, args, {
    cwd,
    env,
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    windowsHide: true,
  });
  let output = '';
  if (capture) {
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
    });
  }
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });
  if (code !== 0) throw new Error(`${path.basename(command)} failed (${code}).\n${output}`);
  return output;
}

async function sharedLibraries(directory) {
  const libraries = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) libraries.push(...(await sharedLibraries(filename)));
    // The real versioned files are scanned once; symlinks and linker scripts are not binaries.
    else if (entry.isFile() && /\.so(?:\.|$)/.test(entry.name)) {
      const handle = await open(filename, 'r');
      try {
        const magic = Buffer.alloc(4);
        await handle.read(magic, 0, 4, 0);
        if (magic.equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))) libraries.push(filename);
      } finally {
        await handle.close();
      }
    }
  }
  return libraries;
}

async function localAptEnvironment(directory) {
  const aptDirectory = path.join(directory, 'apt');
  const configuration = path.join(aptDirectory, 'apt.conf');
  const emptyConfiguration = path.join(aptDirectory, 'empty.conf');
  const settings = {
    // APT_CONFIG is read first: redirect both later configuration locations to
    // empty local files/directories so system update hooks cannot be loaded.
    // Sources, source fragments and trusted keys retain their system defaults.
    // https://manpages.debian.org/bookworm/apt/apt.conf.5.en.html
    'Dir::Etc::parts': path.join(aptDirectory, 'apt.conf.d'),
    'Dir::Etc::main': emptyConfiguration,
    'Dir::State': path.join(aptDirectory, 'state'),
    'Dir::State::status': '/var/lib/dpkg/status',
    'Dir::State::lists': path.join(aptDirectory, 'state', 'lists'),
    'Dir::Cache': path.join(aptDirectory, 'cache'),
    'Dir::Log': path.join(aptDirectory, 'log'),
    'Acquire::Languages': 'none',
    'APT::Update::Error-Mode': 'any',
  };
  for (const relative of ['apt.conf.d', 'state/lists/partial', 'cache/archives/partial', 'log'])
    await mkdir(path.join(aptDirectory, relative), { recursive: true });
  await writeFile(emptyConfiguration, '');
  const lines = Object.entries(settings).map(([key, value]) => {
    if (/["\\\r\n]/.test(value)) throw new Error('Unsupported character in local APT path.');
    return `${key} "${value}";`;
  });
  await writeFile(configuration, lines.join('\n') + '\n');
  const env = { ...process.env, APT_CONFIG: configuration };
  await run('apt-get', ['update'], { env });
  return env;
}

async function localLibraryEnvironment() {
  if (process.platform !== 'linux' || process.arch !== 'x64') return process.env;
  const release = await readFile('/etc/os-release', 'utf8');
  if (!/^ID=(?:"ubuntu"|ubuntu)$/m.test(release) || !/^VERSION_ID="?24\.04"?$/m.test(release)) {
    return process.env;
  }

  // This API follows the project's pinned Playwright version and honors its cache settings.
  const {
    registry: { registry },
  } = require('playwright-core/lib/coreBundle');
  const browser = registry.findExecutable('chromium-headless-shell')?.executablePath();
  if (!browser) throw new Error('Cannot locate the installed Chromium headless shell.');
  const parent = path.join(root, '.local', 'browser-libs');
  await mkdir(parent, { recursive: true });
  const directory = await mkdtemp(path.join(parent, 'run-'));
  const extracted = path.join(directory, 'root');
  await mkdir(extracted);
  const env = {
    ...process.env,
    LD_LIBRARY_PATH: [
      path.join(extracted, 'usr', 'lib', 'x86_64-linux-gnu'),
      path.join(extracted, 'lib', 'x86_64-linux-gnu'),
      path.join(extracted, 'usr', 'lib'),
      path.join(extracted, 'lib'),
      ...(process.env.LD_LIBRARY_PATH || '').split(':').filter(Boolean),
    ].join(':'),
  };
  const downloaded = new Set();
  let aptEnvironment;
  for (let round = 0; round <= maxRounds; round++) {
    const missing = new Set();
    for (const binary of [browser, ...(await sharedLibraries(extracted))]) {
      const output = await run('ldd', [binary], { env: { ...env, LC_ALL: 'C' }, capture: true });
      for (const match of output.matchAll(/^\s*(\S+)\s+=>\s+not found\s*$/gm))
        missing.add(match[1]);
      if (/version [`'].*not found/.test(output))
        throw new Error(`Incompatible system library:\n${output}`);
    }
    if (!missing.size) return env;
    const unknown = [...missing].filter((library) => !libraryPackages.has(library));
    if (unknown.length)
      throw new Error(`Unsupported missing browser libraries: ${unknown.join(', ')}`);
    const packages = [...new Set([...missing].map((library) => libraryPackages.get(library)))];
    if (
      round === maxRounds ||
      packages.some((name) => downloaded.has(name)) ||
      downloaded.size + packages.length > maxPackages
    ) {
      throw new Error(`Browser libraries remain unresolved: ${[...missing].join(', ')}`);
    }
    console.log(`Downloading local Ubuntu browser libraries: ${packages.join(', ')}`);
    const downloads = path.join(directory, `downloads-${round}`);
    await mkdir(downloads);
    aptEnvironment ??= await localAptEnvironment(directory);
    // download preserves APT repository verification, does not install packages or run hooks.
    await run('apt-get', ['download', ...packages.map((name) => `${name}:amd64`)], {
      cwd: downloads,
      env: aptEnvironment,
    });
    const archives = (await readdir(downloads)).filter((name) => name.endsWith('.deb'));
    if (archives.length !== packages.length)
      throw new Error('Unexpected number of downloaded Ubuntu packages.');
    for (const archive of archives)
      await run('dpkg-deb', ['--extract', path.join(downloads, archive), extracted]);
    for (const name of packages) downloaded.add(name);
  }
  throw new Error('Browser dependency resolution did not complete.');
}

await run(process.execPath, [playwrightCli, 'install', '--only-shell', 'chromium']);
const testEnvironment = await localLibraryEnvironment();
if (!process.env.npm_execpath) throw new Error('Run this script through npm run check:cloudflare.');
await run(process.execPath, [process.env.npm_execpath, 'run', 'test:e2e'], {
  env: testEnvironment,
});
