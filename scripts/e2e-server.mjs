import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const runDirectory = path.join(root, '.local', 'e2e', randomUUID());
const configPath = path.join(runDirectory, 'wrangler.json');
const persistPath = path.join(runDirectory, 'state');
const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
if (!process.env.E2E_ADMIN_PASSWORD) throw new Error('Run this server through npm run test:e2e.');
await access(path.join(root, 'dist', 'index.html'));
await mkdir(runDirectory, { recursive: true });

// No production configuration, remote database ID, account ID or deploy route is loaded.
await writeFile(
  configPath,
  JSON.stringify({
    name: 'poe2-page-browser-tests',
    main: path.join(root, 'worker.ts'),
    compatibility_date: '2026-09-17',
    workers_dev: false,
    assets: {
      directory: path.join(root, 'dist'),
      binding: 'ASSETS',
      run_worker_first: true,
      html_handling: 'none',
      not_found_handling: 'none',
    },
    vars: { APP_ENV: 'preview' },
    d1_databases: [
      {
        binding: 'DB',
        database_name: 'poe2-page-browser-tests',
        database_id: '00000000-0000-0000-0000-000000000002',
      },
    ],
  }),
);
await writeFile(
  path.join(runDirectory, '.dev.vars'),
  `ADMIN_PASSWORD=${process.env.E2E_ADMIN_PASSWORD}\n`,
  { mode: 0o600 },
);

const environment = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true' };
// Cloudflare Builds credentials are never needed for this local test service.
for (const key of Object.keys(environment)) {
  if (/^(CLOUDFLARE_|CLOUDFLARE_ENV$|WORKERS_CI|WRANGLER_API)/.test(key)) delete environment[key];
}

function launch(args) {
  return spawn(process.execPath, [wrangler, ...args, '--config', configPath], {
    cwd: runDirectory,
    env: environment,
    stdio: 'inherit',
    windowsHide: true,
  });
}
const setup = launch([
  'd1',
  'execute',
  'DB',
  '--local',
  '--persist-to',
  persistPath,
  '--file',
  path.join(root, 'apps', 'home', 'server', 'schema.sql'),
]);
const setupCode = await new Promise((resolve, reject) => {
  setup.on('error', reject);
  setup.on('exit', resolve);
});
if (setupCode !== 0) throw new Error(`Test database initialization failed: ${setupCode}`);
const server = launch([
  'dev',
  '--local',
  '--ip',
  '127.0.0.1',
  '--port',
  '8795',
  '--persist-to',
  persistPath,
]);
server.on('error', (error) => {
  throw error;
});
server.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal));
}
