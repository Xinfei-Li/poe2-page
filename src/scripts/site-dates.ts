/** Count the added date as day one. Keep calendar arithmetic independent of DST. */
export const NEW_SITE_DAYS = 14;
const DAY_MS = 86_400_000;

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isNewSite(addedAt: unknown, now = new Date()): boolean {
  if (!isCalendarDate(addedAt) || Number.isNaN(now.getTime())) return false;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const age = (today - Date.parse(`${addedAt}T00:00:00Z`)) / DAY_MS;
  return age >= 0 && age < NEW_SITE_DAYS;
}

/** Omit now during prerendering: only a visitor's browser may reveal the badge. */
export function renderNewSiteBadge(addedAt: unknown, now?: Date): string {
  if (!isCalendarDate(addedAt)) return '';
  return `<span class="site-new-badge" data-added-at="${addedAt}" role="img" aria-label="新收录网站，加入日期 ${addedAt}" title="新收录 · ${addedAt}"${now && isNewSite(addedAt, now) ? '' : ' hidden'}>NEW</span>`;
}

export function watchNewSiteBadges(root: ParentNode): void {
  let timer: ReturnType<typeof setTimeout>;
  const refresh = () => {
    clearTimeout(timer);
    const now = new Date();
    root.querySelectorAll<HTMLElement>('.site-new-badge').forEach((badge) => {
      badge.hidden = !isNewSite(badge.dataset.addedAt, now);
    });
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = setTimeout(refresh, midnight.getTime() - now.getTime() + 50);
  };
  window.addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  refresh();
}
