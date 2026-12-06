// Sveltia's local filesystem backend does not compare Git blob revisions.
// Hold the browser's exclusive write lock while checking the version the editor read.
const localCatalogInputs = new Map();
const catalogFiles = new Set(['sites.json', 'navigation.json', 'site-config.json']);
const conflictMessage = '本地目录已被其他编辑修改。请刷新后重新打开条目。';

function rememberCatalogInput(text, data) {
  const name = Array.isArray(data)
    ? 'sites.json'
    : 'schemaVersion' in data
      ? 'navigation.json'
      : 'contactEmail' in data
        ? 'site-config.json'
        : undefined;
  if (name) localCatalogInputs.set(name, text.trim());
}

if (typeof FileSystemFileHandle !== 'undefined') {
  // Current Chromium stages a write in a sibling temporary file and renames it.
  const move = FileSystemFileHandle.prototype.move;
  if (move) {
    FileSystemFileHandle.prototype.move = async function (directory, name) {
      if (!catalogFiles.has(name)) return move.apply(this, arguments);
      return navigator.locks.request('poe2-catalog:' + name, async () => {
        const target = await directory.getFileHandle(name);
        const actual = (await (await target.getFile()).text()).trim();
        if (actual !== localCatalogInputs.get(name)) {
          throw new Error(conflictMessage);
        }
        const next = (await (await this.getFile()).text()).trim();
        await move.call(this, directory, name);
        localCatalogInputs.set(name, next);
      });
    };
  }
  const createWritable = FileSystemFileHandle.prototype.createWritable;
  FileSystemFileHandle.prototype.createWritable = async function (options) {
    const name = this.name;
    if (!catalogFiles.has(name)) return createWritable.call(this, options);
    const writer = await createWritable.call(this, { ...options, mode: 'exclusive' });
    const expected = localCatalogInputs.get(name) ?? '';
    const check = async () => {
      if ((await (await this.getFile()).text()).trim() !== expected) {
        await writer.abort();
        throw new Error(conflictMessage);
      }
    };
    await check();
    const close = writer.close.bind(writer);
    writer.close = async () => {
      await check();
      await close();
      localCatalogInputs.set(name, (await (await this.getFile()).text()).trim());
    };
    return writer;
  };
}
