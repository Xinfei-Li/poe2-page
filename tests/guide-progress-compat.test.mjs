import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = readFileSync(
  new URL('../apps/home/guides/scripts/progress.js', import.meta.url),
  'utf8',
);
const chapters = JSON.parse(
  readFileSync(new URL('../apps/home/guides/data/chapters.json', import.meta.url), 'utf8'),
).filter((chapter) => chapter.storageKey);
const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/guide-progress-saves.json', import.meta.url), 'utf8'),
);
const allKeys = chapters.map((chapter) => chapter.storageKey);
const act1 = 'poe2-act1-v05';
const act4 = 'poe2-act4-v05';

function pageStepIds(chapter) {
  const html = readFileSync(
    new URL('../apps/home/guides/pages/' + chapter.file, import.meta.url),
    'utf8',
  );
  return [...html.matchAll(/data-step="([^"]+)"/g)].map((match) => match[1]);
}

function savedValues(progress = fixture.savedProgress) {
  return new Map(Object.entries(progress).map(([key, steps]) => [key, JSON.stringify(steps)]));
}

function encodeProgress(value) {
  return 'PoE2v05_' + Buffer.from(JSON.stringify(value), 'latin1').toString('base64');
}

// This small DOM adapter runs the real script through its public click events.
// It deliberately does not reimplement progress restoration or serialization.
function openGuide({ storageKey = act1, ids = ['1', '35', '66'], values = new Map() } = {}) {
  const listeners = new Map();
  const writes = [];
  const copied = [];
  const toasts = [];
  const steps = ids.map((id) => {
    const classes = new Set(['step']);
    const step = {
      dataset: { step: id },
      classList: {
        contains: (name) => classes.has(name),
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
        toggle(name, force = !classes.has(name)) {
          if (force) classes.add(name);
          else classes.delete(name);
          return force;
        },
      },
      closest: (selector) => (selector === '.step' ? step : null),
      querySelector: () => null,
    };
    return step;
  });
  const elements = {
    importDialog: { hidden: true },
    importCode: { value: '', focus() {} },
    progressBarFast: { style: {} },
    progressTextFast: {},
    progressBarComplete: { style: {} },
    progressTextComplete: {},
  };
  const document = {
    readyState: 'complete',
    addEventListener(name, listener) {
      listeners.set(name, [...(listeners.get(name) ?? []), listener]);
    },
    querySelectorAll(selector) {
      if (selector === '.zone-header') return [];
      if (selector === '.step' || selector === '.step:not(:has(.skip))') return steps;
      if (selector === '.step.completed' || selector === '.step.completed:not(:has(.skip))')
        return steps.filter((step) => step.classList.contains('completed'));
      throw new Error('Unsupported DOM selector: ' + selector);
    },
    querySelector(selector) {
      if (selector === '.toast') return toasts.at(-1) ?? null;
      const match = selector.match(/^\[data-step="(\d+)"\]$/);
      if (match) return steps.find((step) => step.dataset.step === match[1]) ?? null;
      throw new Error('Unsupported DOM selector: ' + selector);
    },
    getElementById: (id) => elements[id] ?? null,
    createElement: () => ({ remove() {} }),
    body: { appendChild: (toast) => toasts.push(toast) },
  };
  runInNewContext(
    script,
    {
      document,
      window: { POE2_PROGRESS: { storageKey, allKeys } },
      localStorage: {
        getItem: (key) => values.get(key) ?? null,
        setItem(key, value) {
          writes.push([key, String(value)]);
          values.set(key, String(value));
        },
        removeItem(key) {
          writes.push([key, null]);
          values.delete(key);
        },
      },
      navigator: { clipboard: { writeText: async (code) => copied.push(code) } },
      atob,
      btoa,
      setTimeout() {},
    },
    { filename: 'progress.js' },
  );
  const click = (target) => listeners.get('click')?.forEach((listener) => listener({ target }));
  const action = (progressAction) =>
    click({
      closest: (selector) =>
        selector === '[data-progress-action]' ? { dataset: { progressAction } } : null,
    });
  return {
    values,
    writes,
    copied,
    steps,
    elements,
    action,
    completedIds: () =>
      steps.filter((step) => step.classList.contains('completed')).map((step) => step.dataset.step),
    clickStep: (index) => click(steps[index]),
    importCode(code) {
      action('show-import');
      elements.importCode.value = code;
      action('import');
    },
  };
}

test('historical browser saves restore each real chapter without rewriting storage', () => {
  for (const chapter of chapters) {
    const values = savedValues();
    const before = [...values];
    const page = openGuide({
      storageKey: chapter.storageKey,
      ids: pageStepIds(chapter),
      values,
    });
    assert.deepEqual(
      page.completedIds().sort(),
      [...fixture.savedProgress[chapter.storageKey]].sort(),
    );
    assert.equal(page.elements.progressTextComplete.textContent, '3 / ' + page.steps.length);
    assert.deepEqual(
      [...values],
      before,
      chapter.file + ' must not rewrite saved data on page load',
    );
    assert.deepEqual(page.writes, []);
  }
});

test('reordering and adding steps retain completion by stable ID across reloads', () => {
  const values = savedValues({ [act4]: ['1', '43'] });
  const original = openGuide({ storageKey: act4, ids: ['1', '2', '43'], values });
  assert.deepEqual(original.completedIds(), ['1', '43']);

  const reordered = openGuide({ storageKey: act4, ids: ['1001', '43', '2', '1'], values });
  assert.deepEqual(reordered.completedIds(), ['43', '1']);
  assert.equal(reordered.elements.progressTextComplete.textContent, '2 / 4');
  assert.deepEqual(reordered.writes, [], 'reading a reordered page does not migrate storage');
  reordered.clickStep(0);
  assert.deepEqual(JSON.parse(values.get(act4)), ['1001', '43', '1']);

  const reloaded = openGuide({ storageKey: act4, ids: ['1', '2', '43', '1001'], values });
  assert.deepEqual(reloaded.completedIds(), ['1', '43', '1001']);
});

test('export includes all saved chapters using the existing code format, excluding preferences', async () => {
  const values = savedValues();
  values.set('poe2-theme', 'dark');
  values.set('unrelated-app', '["123"]');
  const before = [...values];
  const page = openGuide({ storageKey: act4, ids: ['1', '42', '67'], values });
  page.action('export');
  await Promise.resolve();
  assert.deepEqual(page.copied, [fixture.currentCode]);
  assert.deepEqual([...values], before);
  assert.deepEqual(page.writes, []);
});

test('both historical code prefixes import across chapters and refresh the open chapter', () => {
  for (const code of [fixture.legacyCode, fixture.currentCode]) {
    const values = savedValues({ [act4]: ['2'] });
    values.set('poe2-theme', 'light');
    const page = openGuide({ storageKey: act4, ids: ['1', '2', '42', '67'], values });
    assert.deepEqual(page.completedIds(), ['2']);
    page.importCode('  ' + code + '\n');
    for (const [key, expected] of Object.entries(fixture.savedProgress))
      assert.deepEqual(JSON.parse(values.get(key)), expected, key);
    assert.deepEqual(page.completedIds(), ['1', '42', '67']);
    assert.equal(page.elements.importDialog.hidden, true);
    assert.equal(values.get('poe2-theme'), 'light');
    assert.equal(page.writes.length, allKeys.length);
  }
});

test('invalid import codes and invalid chapter data do not clear existing progress', () => {
  const invalidCodes = [
    'not-a-progress-code',
    'PoE2v05_!!!!',
    'PoE2v05_' + btoa('{broken'),
    'PoE2v05_' + 'x'.repeat(10001),
    encodeProgress(null),
    encodeProgress([]),
    encodeProgress({ [act1]: null }),
    encodeProgress({ [act1]: { steps: ['1'] } }),
    encodeProgress({ [act1]: [1, 35] }),
    encodeProgress({ [act1]: ['1', 'not-an-id'] }),
    encodeProgress({ [act1]: Array(201).fill('1') }),
    encodeProgress({ unknown: ['1'], 'poe2-theme': ['1'] }),
  ];
  for (const code of invalidCodes) {
    const values = savedValues();
    const before = [...values];
    const page = openGuide({ values });
    page.importCode(code);
    assert.deepEqual([...values], before, 'invalid input must not replace saved progress');
    assert.deepEqual(page.completedIds(), ['1', '35', '66']);
    assert.deepEqual(page.writes, []);
  }
});

test('partial imports preserve omitted or invalid chapters; an explicit empty array clears only its chapter', () => {
  const values = savedValues();
  const page = openGuide({ values });
  page.importCode(encodeProgress({ [act1]: [], [act4]: ['42'], 'poe2-act2-v05': ['invalid'] }));
  assert.deepEqual(page.completedIds(), []);
  assert.equal(values.get(act1), '[]');
  assert.equal(values.get(act4), '["42"]');
  for (const key of allKeys.filter((key) => key !== act1 && key !== act4))
    assert.deepEqual(JSON.parse(values.get(key)), fixture.savedProgress[key]);
  assert.deepEqual(page.writes.map(([key]) => key).sort(), [act1, act4].sort());
});

test('corrupted stored JSON is preserved for recovery and does not block exporting other chapters', async () => {
  const values = savedValues();
  values.set(act1, '["1",broken');
  const before = [...values];
  const page = openGuide({ values });
  assert.deepEqual(page.completedIds(), []);
  page.action('export');
  await Promise.resolve();
  const exported = JSON.parse(atob(page.copied[0].slice('PoE2v05_'.length)));
  const expected = { ...fixture.savedProgress };
  delete expected[act1];
  assert.deepEqual(exported, expected);
  assert.deepEqual(
    [...values],
    before,
    'opening and exporting must leave the raw corrupt value intact',
  );
  assert.deepEqual(page.writes, []);
});

test('saved IDs absent from a page are not reassigned to another step or removed on load', () => {
  const values = savedValues({ [act1]: ['1', '9999'] });
  const page = openGuide({ ids: ['35', '1', '66'], values });
  assert.deepEqual(page.completedIds(), ['1']);
  assert.equal(values.get(act1), '["1","9999"]');
  assert.deepEqual(page.writes, []);
});

test('legacy duplicate IDs currently restore only the first matching row, even when saved twice', () => {
  // Characterization of an existing ambiguity, not a promise to keep the defect.
  // A future ID migration should intentionally replace this expectation.
  const chapter = chapters.find((entry) => entry.storageKey === act1);
  const ids = pageStepIds(chapter);
  const matches = ids.flatMap((id, index) => (id === '35' ? [index] : []));
  assert.equal(matches.length, 2, 'the fixture exercises an actual historical duplicate');
  const values = savedValues({ [act1]: ['35', '35'] });
  const page = openGuide({ ids, values });
  assert.equal(page.steps[matches[0]].classList.contains('completed'), true);
  assert.equal(page.steps[matches[1]].classList.contains('completed'), false);
  assert.deepEqual(page.completedIds(), ['35']);
  assert.equal(
    values.get(act1),
    '["35","35"]',
    'loading must not rewrite ambiguous historical data',
  );
});
