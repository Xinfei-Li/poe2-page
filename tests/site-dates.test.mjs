import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import rawNav from '../src/data/catalog.ts';
import {
  isCalendarDate,
  isNewSite,
  NEW_SITE_DAYS,
  renderNewSiteBadge,
} from '../src/scripts/site-dates.ts';
import {
  validateNavigationDocument,
  validateNavigationSite,
} from '../src/server/navigation-schema.ts';

test('NEW includes the added date and day 14, but not day 15 or future dates', () => {
  assert.equal(NEW_SITE_DAYS, 14);
  const today = new Date(2026, 11, 14, 23, 59, 59);
  assert.equal(isNewSite('2026-12-14', today), true, 'day 1');
  assert.equal(isNewSite('2026-12-01', today), true, 'day 14');
  assert.equal(isNewSite('2026-11-30', today), false, 'day 15');
  assert.equal(isNewSite('2026-12-15', today), false, 'future');
  for (const value of [undefined, null, '', '2026-2-01', '2026-02-30', '2026-12-01T00:00:00Z']) {
    assert.equal(isNewSite(value, today), false, String(value));
  }
  assert.equal(isNewSite('2026-12-01', new Date(NaN)), false);
});

test('calendar dates handle leap years and crossing month/year boundaries', () => {
  assert.equal(isCalendarDate('2024-02-29'), true);
  assert.equal(isCalendarDate('2026-02-29'), false);
  assert.equal(isNewSite('2024-02-29', new Date(2024, 2, 13)), true);
  assert.equal(isNewSite('2024-02-29', new Date(2024, 2, 14)), false);
  assert.equal(isNewSite('2025-12-31', new Date(2026, 0, 13)), true);
  assert.equal(isNewSite('2025-12-31', new Date(2026, 0, 14)), false);
});

test('NEW uses the visitor calendar date across timezones and DST changes', () => {
  const moduleUrl = new URL('../src/scripts/site-dates.ts', import.meta.url).href;
  const cases = [
    ['America/Denver', '2026-12-15T06:30:00Z', '2026-12-01', true],
    ['Asia/Shanghai', '2026-12-14T17:30:00Z', '2026-12-01', false],
    ['America/Denver', '2026-03-09T05:30:00Z', '2026-02-23', true],
    ['America/Denver', '2026-03-09T05:30:00Z', '2026-02-22', false],
    ['America/Denver', '2026-11-02T06:30:00Z', '2026-10-19', true],
    ['America/Denver', '2026-11-02T06:30:00Z', '2026-10-18', false],
  ];
  for (const [TZ, instant, addedAt, expected] of cases) {
    const result = spawnSync(
      process.execPath,
      [
        '--experimental-strip-types',
        '--input-type=module',
        '-e',
        `import { isNewSite } from ${JSON.stringify(moduleUrl)}; console.log(isNewSite(${JSON.stringify(addedAt)}, new Date(${JSON.stringify(instant)})));`,
      ],
      { env: { ...process.env, TZ }, encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), String(expected), `${TZ} ${instant} ${addedAt}`);
  }
});

test('addedAt schema accepts optional real dates, preserves values and names bad fields', () => {
  const { addedAt: _, ...base } = rawNav.sites[0];
  for (const addedAt of [undefined, null, '']) {
    const site = validateNavigationSite({ ...base, addedAt });
    assert.ok(site);
    assert.equal('addedAt' in site, false);
  }
  assert.equal(validateNavigationSite({ ...base, addedAt: '2024-02-29' })?.addedAt, '2024-02-29');
  for (const addedAt of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-1-01', 20261201, true]) {
    const result = validateNavigationDocument({ ...rawNav, sites: [{ ...base, addedAt }] });
    assert.equal(result.ok, false);
    assert.match(result.errors.join(' '), /addedAt/);
  }
});

test('prerendered badges stay hidden until a browser supplies its current date', () => {
  const staticBadge = renderNewSiteBadge('2026-12-01');
  assert.match(staticBadge, / hidden>/);
  assert.doesNotMatch(renderNewSiteBadge('2026-12-01', new Date(2026, 11, 14)), / hidden>/);
  assert.match(renderNewSiteBadge('2026-12-01', new Date(2026, 11, 15)), / hidden>/);
  assert.equal(renderNewSiteBadge(undefined), '');
  assert.equal(renderNewSiteBadge('" onmouseover="alert(1)'), '');
});

test('CMS addedAt uses an optional date-only field with a current-day default', () => {
  const config = readFileSync(new URL('../public/admin/config.yml', import.meta.url), 'utf8');
  const field = config.split('name: addedAt')[1]?.split('      - label:')[0];
  assert.ok(field);
  assert.match(field, /widget: datetime/);
  assert.match(field, /type: date/);
  assert.match(field, /format: YYYY-MM-DD/);
  assert.match(field, /default: '\{\{now\}\}'/);
  assert.match(field, /required: false/);
});

test('CMS editing and reordering preserve added dates and leave unknown dates absent', () => {
  let formatter;
  vm.runInNewContext(
    readFileSync(new URL('../public/admin/navigation-format.js', import.meta.url), 'utf8'),
    {
      CMS: {
        registerCustomFormat: (_name, _extension, value) => {
          formatter = value;
        },
      },
      window: { primaryPurposeFor: (site) => site.primaryPurpose || 'crafting' },
    },
  );
  const { addedAt: _, ...undated } = rawNav.sites[1];
  const original = [{ ...rawNav.sites[0], addedAt: '2024-12-06' }, undated];
  const drafts = formatter.fromFile(JSON.stringify(original));
  drafts[0].description = 'Edited description';
  const saved = JSON.parse(formatter.toFile(drafts.reverse()));
  assert.equal('addedAt' in saved[0], false);
  assert.equal(saved[1].addedAt, '2024-12-06');
  assert.equal(saved[1].description, 'Edited description');
});
