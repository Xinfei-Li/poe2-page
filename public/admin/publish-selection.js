// Compare complete documents at the native formatter boundary, before the
// single file write. Key order can differ after editing through a CMS widget.
function canonicalSites(sites) {
  return JSON.stringify(sites, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  );
}

let expectedPublication;
let selectedRevision;
function checkPublication(sites) {
  if (expectedPublication && canonicalSites(sites) !== expectedPublication) {
    throw new Error('条目已变化，请刷新目录并重新选择。');
  }
}

const publishSelected = document.createElement('button');
publishSelected.type = 'button';
publishSelected.className = 'publish-selection';
const publishStatus = document.createElement('span');
publishStatus.setAttribute('role', 'status');

function hiddenSelection() {
  const { collection, entries, readonly } = window.siteSelection;
  if (collection?.name !== 'sites' || readonly) return [];
  return entries.filter(
    (entry) => entry.locales[collection._i18n.defaultLocale]?.content.hidden === true,
  );
}

function renderPublication() {
  const entries = hiddenSelection();
  if (!entries.length) selectedRevision = undefined;
  else selectedRevision ??= window.siteSelection.items;
  const heading = document.querySelector('[role="toolbar"] h2');
  if (!heading || window.siteSelection.collection?.name !== 'sites') {
    publishSelected.remove();
    publishStatus.remove();
    return;
  }
  if (publishSelected.parentNode !== heading.parentNode) {
    heading.after(publishSelected, publishStatus);
  }
  const label = '公开所选（' + entries.length + '）';
  if (publishSelected.textContent !== label) publishSelected.textContent = label;
  publishSelected.hidden = !entries.length;
  publishSelected.disabled = !!expectedPublication;
}

publishSelected.onclick = async () => {
  if (expectedPublication) return;
  const entries = hiddenSelection();
  if (!entries.length) return;
  const { collection, items } = window.siteSelection;
  const ids = new Set(
    entries.map((entry) => entry.locales[collection._i18n.defaultLocale].content.id),
  );
  try {
    const original = items.map(writeSite);
    if (
      items !== selectedRevision ||
      ids.size !== entries.length ||
      new Set(original.map((site) => site.id)).size !== original.length ||
      original.filter((site) => ids.has(site.id) && site.hidden === true).length !== entries.length
    ) {
      throw new Error('条目已变化，请刷新目录并重新选择。');
    }
    expectedPublication = canonicalSites(
      original.map((site) => (ids.has(site.id) ? { ...site, hidden: false } : site)),
    );
    renderPublication();
    publishStatus.textContent = '正在保存…';
    const edits = Object.fromEntries(entries.map((entry) => [entry.id, { hidden: false }]));
    const count = await window.siteSelection.save({ collection, entries, edits });
    if (count !== ids.size) throw new Error('请刷新目录核对保存结果。');
    window.siteSelection.clear();
    publishStatus.textContent = '已公开 ' + count + ' 项';
  } catch (error) {
    publishStatus.textContent = '保存未确认：' + error.message;
  } finally {
    expectedPublication = undefined;
    renderPublication();
  }
};
new MutationObserver(renderPublication).observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['aria-selected', 'aria-checked', 'aria-label'],
});
