import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const chapters = JSON.parse(
  readFileSync(new URL('../apps/home/guides/data/chapters.json', import.meta.url), 'utf8'),
);
const original = JSON.parse(
  readFileSync(new URL('./fixtures/guide-progress.json', import.meta.url), 'utf8'),
);
test('guide refactoring preserves every existing URL, progress key and step ID', () => {
  assert.deepEqual(chapters.map((c) => c.file).sort(), Object.keys(original).sort());
  for (const chapter of chapters) {
    const html = readFileSync(
      new URL('../apps/home/guides/pages/' + chapter.file, import.meta.url),
      'utf8',
    );
    assert.deepEqual(
      [...html.matchAll(/data-step="([^"]+)"/g)].map((m) => m[1]),
      original[chapter.file].steps,
      chapter.file,
    );
    assert.equal(chapter.storageKey ?? null, original[chapter.file].storageKey, chapter.file);
  }
});
test('guide presentation and executable scripts stay separate from chapter content', () => {
  for (const chapter of chapters) {
    const html = readFileSync(
      new URL('../apps/home/guides/pages/' + chapter.file, import.meta.url),
      'utf8',
    );
    assert.doesNotMatch(html, /<style[\s>]/i, chapter.file);
    assert.doesNotMatch(html, /\sstyle\s*=/i, chapter.file);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i, chapter.file);
    for (const script of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (!/application\/ld\+json/.test(script[1]))
        assert.equal(script[2].trim(), '', chapter.file);
    }
  }
});
