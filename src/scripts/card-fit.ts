// Cards in one grid row share a fixed height, so long copy can spill past the card
// body and show half a line. Hide whole optional items, least important first,
// until the remaining content fits. Title and description are never hidden.
const optionalSelectors = [
  '.website-features li',
  '.website-taxonomy > span:not(.website-scope)',
  '.website-taxonomy > .website-scope',
  '.website-author',
  '.website-domain',
];
const CLIPPED = 'is-clipped';

function overflows(link: HTMLElement, limit: number): boolean {
  const copy = link.querySelector<HTMLElement>('.website-copy');
  if (!copy) return false;
  let bottom = 0;
  for (const child of copy.querySelectorAll<HTMLElement>(
    'h3, .website-description, .website-author, .website-domain, .website-taxonomy > span, .website-features li',
  )) {
    if (child.classList.contains(CLIPPED) || !child.getClientRects().length) continue;
    bottom = Math.max(bottom, child.getBoundingClientRect().bottom);
  }
  return bottom > limit + 0.5;
}

export function fitCard(card: HTMLElement): void {
  const link = card.querySelector<HTMLElement>('.website-link');
  if (!link) return;
  card.querySelectorAll(`.${CLIPPED}`).forEach((el) => el.classList.remove(CLIPPED));
  const rect = link.getBoundingClientRect();
  if (!rect.height) return;
  const limit = rect.bottom - parseFloat(getComputedStyle(link).paddingBottom);
  if (!overflows(link, limit)) return;
  for (const selector of optionalSelectors) {
    const items = [...card.querySelectorAll<HTMLElement>(selector)].reverse();
    for (const item of items) {
      if (!item.getClientRects().length) continue;
      item.classList.add(CLIPPED);
      if (!overflows(link, limit)) return;
    }
  }
}

export function fitCards(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('.website-card').forEach(fitCard);
}

/** Refit after layout-affecting changes: viewport resize and late web fonts. */
export function watchCardFit(root: HTMLElement): void {
  let frame = 0;
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => fitCards(root));
  };
  window.addEventListener('resize', schedule);
  document.fonts?.ready.then(schedule).catch(() => {});
  schedule();
}
