import { cp } from 'node:fs/promises';

await cp('node_modules/@sveltia/cms/dist', 'public/admin/vendor', {
  recursive: true,
  filter: (source) => !source.endsWith('.map'),
});
