import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function loadGuideScript(file, document, extra = {}) {
  const listeners = new Map();
  document.readyState = 'complete';
  document.addEventListener = (name, listener) => {
    listeners.set(name, [...(listeners.get(name) ?? []), listener]);
  };
  const values = new Map();
  const context = {
    document,
    window: {},
    localStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
    ...extra,
  };
  runInNewContext(
    readFileSync(new URL('../apps/home/guides/scripts/' + file, import.meta.url), 'utf8'),
    context,
    { filename: file },
  );
  return {
    context,
    values,
    click: (target) => listeners.get('click')?.forEach((listener) => listener({ target })),
  };
}

test('delegated progress actions retain selection, links, persistence and import controls', () => {
  let completed = false;
  let selection = '';
  let allowReset = false;
  const step = {
    dataset: { step: '17' },
    closest: (selector) => (selector === '.step' ? step : null),
    contains: () => true,
    classList: {
      toggle: () => (completed = !completed),
      remove: () => (completed = false),
    },
  };
  const dialog = { hidden: true };
  const input = {
    value: 'previous code',
    focused: false,
    focus() {
      this.focused = true;
    },
  };
  const requiredText = { textContent: '' };
  const document = {
    querySelectorAll(selector) {
      if (selector === '.step' || selector === '.step:not(:has(.skip))') return [step];
      if (selector.startsWith('.step.completed')) return completed ? [step] : [];
      return [];
    },
    getElementById: (id) =>
      ({ importDialog: dialog, importCode: input, progressTextFast: requiredText })[id],
  };
  const { click, values } = loadGuideScript('progress.js', document, {
    window: {
      POE2_PROGRESS: { storageKey: 'poe2-act1-v05', allKeys: ['poe2-act1-v05'] },
      getSelection: () => ({ toString: () => selection, anchorNode: step }),
    },
    confirm: () => allowReset,
  });
  const rowChild = {
    closest: (selector) => (selector === '.step' ? step : null),
  };
  click(rowChild);
  assert.equal(completed, true);
  assert.equal(values.get('poe2-act1-v05'), '["17"]');
  assert.equal(requiredText.textContent, '1 / 1');

  click({
    closest: (selector) => (selector === '.step' ? step : selector === 'a, .zone-mark' ? {} : null),
  });
  assert.equal(completed, true, 'following links does not change progress');
  selection = 'selected step text';
  click(rowChild);
  assert.equal(completed, true, 'selecting text does not change progress');
  selection = '';
  click(rowChild);
  assert.equal(completed, false);

  const actionChild = (progressAction) => ({
    closest: (selector) =>
      selector === '[data-progress-action]' ? { dataset: { progressAction } } : null,
  });
  click(actionChild('show-import'));
  assert.equal(dialog.hidden, false);
  assert.equal(input.value, '');
  assert.equal(input.focused, true);
  click(actionChild('hide-import'));
  assert.equal(dialog.hidden, true);
  click(rowChild);
  click(actionChild('reset'));
  assert.equal(completed, true, 'canceling reset keeps completed steps');
  allowReset = true;
  click(actionChild('reset'));
  assert.equal(completed, false);
  assert.equal(values.has('poe2-act1-v05'), false);
});

test('theme and font controls work through child clicks and preserve saved preferences', () => {
  let theme = 'light';
  let scale = 1;
  const elements = {
    'theme-icon': {},
    'theme-label': {},
    'scale-label': {},
    'scale-down': { disabled: false },
    'scale-up': { disabled: false },
  };
  let injectedMarkup = '';
  const toggle = {
    parentNode: {
      insertBefore: (element) => {
        injectedMarkup = element.innerHTML;
      },
    },
  };
  const document = {
    documentElement: {
      getAttribute: () => theme,
      setAttribute: (_name, value) => {
        theme = value;
      },
      style: {
        setProperty: (_name, value) => {
          scale = value;
        },
      },
    },
    getElementById: (id) => elements[id],
    querySelector: (selector) => (selector === '.theme-toggle' ? toggle : null),
    createElement: () => ({ setAttribute() {} }),
  };
  const { click, values, context } = loadGuideScript('theme.js', document, {
    getComputedStyle: () => ({ getPropertyValue: () => String(scale) }),
  });
  const actionChild = (themeAction, disabled = false) => ({
    closest: (selector) =>
      selector === '[data-theme-action]' ? { dataset: { themeAction }, disabled } : null,
  });
  click(actionChild('toggle'));
  assert.equal(theme, 'dark');
  assert.equal(values.get('poe2-theme'), 'dark');
  assert.equal(elements['theme-label'].textContent, 'Dark');
  click(actionChild('increase-font'));
  assert.equal(scale, 1.05);
  assert.equal(values.get('poe2-font-scale'), '1.05');
  click(actionChild('decrease-font'));
  assert.equal(scale, 1);
  for (let i = 0; i < 10; i++) click(actionChild('increase-font'));
  assert.equal(scale, 1.3);
  assert.equal(elements['scale-up'].disabled, true);
  click(actionChild('decrease-font', true));
  assert.equal(scale, 1.3, 'disabled controls do not change the font scale');
  assert.doesNotMatch(injectedMarkup, /\son[a-z]+\s*=/i);
  assert.equal(context.window.toggleTheme, undefined);
  assert.equal(context.window.bumpFontScale, undefined);
});
