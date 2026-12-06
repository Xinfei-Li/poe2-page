import { build } from 'esbuild';
import { cp } from 'node:fs/promises';

await cp('node_modules/@sveltia/cms/dist', 'public/admin/vendor', {
  recursive: true,
  filter: (source) => !source.endsWith('.map'),
});

await build({
  entryPoints: ['src/scripts/cms-preview.js'],
  outfile: 'public/admin/vendor/card-preview.js',
  bundle: true,
  format: 'iife',
});
await cp('src/styles/home.css', 'public/admin/vendor/home.css');
