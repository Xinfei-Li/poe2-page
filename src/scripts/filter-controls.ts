import {
  activeFilters,
  badgeFilters,
  clearFilter,
  defaultFilters,
  type DirectoryFilters,
} from './filters.ts';
import { escapeHtml } from './html.ts';
import { primaryPurposeFor } from './purposes.ts';
import { topicGroupFor, topicGroups } from './topics.ts';
import type { DirectoryOrder } from './tiers.ts';
import type { Website } from './types.ts';

const filterButtons = [
  ['scope', 'data-scope-filter'],
  ['tier', 'data-tier-filter'],
  ['group', 'data-group-filter'],
  ['topic', 'data-topic-filter'],
  ['language', 'data-language-filter'],
] as const;

export function initFilterControls(
  filters: DirectoryFilters,
  change: () => void,
  changeTopic: () => void,
  changeOrder: (order: DirectoryOrder) => void,
) {
  const root = document.querySelector<HTMLElement>('.navigation-filters')!;
  const search = document.querySelector<HTMLInputElement>('#site-search-input')!;
  const more = document.querySelector<HTMLButtonElement>('#btn-more-filters')!;
  const morePanel = document.querySelector<HTMLElement>('#more-filters')!;
  const selected = document.querySelector<HTMLElement>('#active-filters')!;
  const reset = document.querySelector<HTMLButtonElement>('#btn-reset-filters')!;
  const scopeAll = root.querySelector<HTMLButtonElement>('[data-scope-filter="all"]')!;

  search.addEventListener('input', () => {
    filters.search = search.value;
    change();
  });
  for (const [key, attribute] of filterButtons) {
    for (const button of root.querySelectorAll<HTMLButtonElement>(`[${attribute}]`)) {
      button.addEventListener('click', () => {
        const value = button.getAttribute(attribute)!;
        Object.assign(filters, {
          [key]: (key === 'group' || key === 'tier') && filters[key] === value ? 'all' : value,
        });
        if (key === 'group') filters.topic = 'all';
        if (key === 'group' || key === 'topic') changeTopic();
        change();
      });
    }
  }
  for (const { key } of badgeFilters) {
    for (const button of root.querySelectorAll<HTMLButtonElement>(`[data-badge-filter="${key}"]`)) {
      button.addEventListener('click', () => {
        filters[key] = button.dataset.filterValue as 'any' | 'yes' | 'no';
        change();
      });
    }
  }
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
    button.addEventListener('click', () =>
      changeOrder(button.dataset.sort === 'editor' ? 'editor' : 'tier'),
    );
  }
  function setMore(open: boolean) {
    more.setAttribute('aria-expanded', String(open));
    morePanel.hidden = !open;
  }
  more.addEventListener('click', () => setMore(morePanel.hidden));
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !morePanel.hidden) {
      event.preventDefault();
      setMore(false);
      more.focus();
    }
  });
  selected.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-remove-filter]');
    if (!button) return;
    const index = Array.from(selected.querySelectorAll('button')).indexOf(button);
    const key = button.dataset.removeFilter as keyof DirectoryFilters;
    clearFilter(filters, key);
    if (key === 'group' || key === 'topic') changeTopic();
    if (key === 'search') search.value = '';
    change();
    const remaining = selected.querySelectorAll<HTMLButtonElement>('button');
    (remaining[Math.min(index, remaining.length - 1)] ?? scopeAll).focus();
  });
  reset.addEventListener('click', () => {
    Object.assign(filters, defaultFilters);
    search.value = '';
    changeTopic();
    change();
    scopeAll.focus();
  });

  return (eligible: Website[], totalMatched: number, order: DirectoryOrder) => {
    for (const [key, attribute] of filterButtons) {
      for (const button of root.querySelectorAll(`[${attribute}]`)) {
        button.setAttribute(
          'aria-pressed',
          String(button.getAttribute(attribute) === filters[key]),
        );
      }
    }
    for (const { key } of badgeFilters) {
      for (const button of root.querySelectorAll<HTMLButtonElement>(
        `[data-badge-filter="${key}"]`,
      )) {
        button.setAttribute('aria-pressed', String(button.dataset.filterValue === filters[key]));
      }
    }
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-sort]')) {
      button.setAttribute('aria-pressed', String(button.dataset.sort === order));
    }
    for (const group of topicGroups) {
      const count = eligible.filter(
        (site) =>
          (!site.custom && primaryPurposeFor(site) === group.key) ||
          site.topics?.some((topic) => topicGroupFor(topic) === group.key),
      ).length;
      root.querySelector(`[data-group-count="${group.key}"]`)!.textContent = String(count);
      const row = root.querySelector<HTMLElement>(`[data-subtopics="${group.key}"]`)!;
      row.hidden = group.key !== filters.group;
      if (row.hidden) continue;
      for (const button of row.querySelectorAll<HTMLButtonElement>('[data-topic-filter]')) {
        const topic = button.dataset.topicFilter;
        if (topic === 'all') continue;
        const count = eligible.filter((site) =>
          site.topics?.some((value) => value === topic),
        ).length;
        button.hidden = count === 0 && topic !== filters.topic;
        button.querySelector('span')!.textContent = String(count);
      }
    }
    const active = activeFilters(filters);
    selected.innerHTML = active
      .map(
        ({ key, label }) =>
          `<button type="button" data-remove-filter="${key}" aria-label="移除${escapeHtml(label)}"><span>${escapeHtml(label)}</span><span aria-hidden="true">×</span></button>`,
      )
      .join('');
    root.querySelector<HTMLElement>('#filter-feedback')!.hidden = !active.length;
    const summary = root.querySelector('#filter-summary')!;
    summary.textContent = `${totalMatched} 项`;
    summary.setAttribute('aria-label', `当前匹配 ${totalMatched} 个网站`);
    const moreCount =
      Number(filters.language !== 'any') +
      badgeFilters.filter(({ key }) => filters[key] !== 'any').length +
      Number(order !== 'tier');
    const count = root.querySelector<HTMLElement>('#more-filter-count')!;
    count.textContent = String(moreCount);
    count.hidden = moreCount === 0;
  };
}
