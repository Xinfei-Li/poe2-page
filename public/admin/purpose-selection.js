const purposeActions = document.createElement('div');
purposeActions.className = 'purpose-actions';
const purposeFilter = document.createElement('select');
purposeFilter.className = 'purpose-filter';
purposeFilter.setAttribute('aria-label', '整理主用途');
purposeFilter.add(new Option('全部主用途', 'all'));
const purposeTarget = document.createElement('select');
purposeTarget.setAttribute('aria-label', '移至主用途');
for (const group of window.sitePurposeGroups) {
  purposeFilter.add(new Option(group.label, group.key));
  purposeTarget.add(new Option(group.label, group.key));
}
const movePurpose = document.createElement('button');
movePurpose.type = 'button';
const purposeStatus = document.createElement('span');
purposeStatus.setAttribute('role', 'status');
purposeActions.append(purposeTarget, movePurpose, purposeStatus);
let purposeRevision;
let purposeBusy = false;
function purposeSelection() {
  const { collection, entries, readonly } = window.siteSelection;
  return collection?.name === 'sites' && !readonly ? entries : [];
}
function renderPurposeActions() {
  if (!window.siteSelection) return;
  const heading = document.querySelector('[role="toolbar"] h2');
  if (!heading || window.siteSelection.collection?.name !== 'sites') {
    purposeActions.remove();
    purposeFilter.remove();
    return;
  }
  const toolbar = heading.closest('[role="toolbar"]');
  const listToolbar = document
    .querySelector('[aria-label="搜索网站条目"]')
    ?.closest('[role="toolbar"]');
  const listControls = listToolbar?.querySelector(':scope > .inner');
  if (listControls && purposeFilter.parentElement !== listControls)
    listControls.prepend(purposeFilter);
  if (purposeActions.previousElementSibling !== toolbar) toolbar.after(purposeActions);
  const entries = purposeSelection();
  purposeActions.hidden = !entries.length && !purposeStatus.textContent;
  if (!entries.length) purposeRevision = undefined;
  else purposeRevision ??= window.siteSelection.items;
  if (purposeFilter.value !== window.siteSelection.purpose)
    purposeFilter.value = window.siteSelection.purpose;
  const label = '移组所选（' + entries.length + '）';
  if (movePurpose.textContent !== label) movePurpose.textContent = label;
  const reordering = !!document.querySelector('button[aria-label="Done Reordering Entries"]');
  purposeFilter.disabled = purposeBusy || reordering;
  purposeTarget.hidden = movePurpose.hidden = !entries.length;
  purposeTarget.disabled = movePurpose.disabled = purposeBusy || !!expectedPublication;
}
purposeFilter.onchange = () => {
  window.siteSelection.purpose = purposeFilter.value;
};
movePurpose.onclick = async () => {
  if (purposeBusy || expectedPublication) return;
  const { collection, items } = window.siteSelection;
  const primaryPurpose = purposeTarget.value;
  const entries = purposeSelection().filter(
    (entry) =>
      entry.locales[collection._i18n.defaultLocale].content.primaryPurpose !== primaryPurpose,
  );
  if (!entries.length) {
    purposeStatus.textContent = '所选条目已在该用途';
    return;
  }
  const ids = new Set(
    entries.map((entry) => entry.locales[collection._i18n.defaultLocale].content.id),
  );
  try {
    if (
      !window.sitePurposeGroups.some((group) => group.key === primaryPurpose) ||
      items !== purposeRevision ||
      ids.size !== entries.length
    ) {
      throw new Error('条目已变化，请刷新目录并重新选择。');
    }
    const original = items.map(writeSite);
    expectedPublication = canonicalSites(
      original.map((site) => (ids.has(site.id) ? writeSite({ ...site, primaryPurpose }) : site)),
    );
    purposeBusy = true;
    renderPurposeActions();
    purposeStatus.textContent = '正在保存…';
    const edits = Object.fromEntries(
      entries.map((entry) => [
        entry.id,
        {
          primaryPurpose,
          cmsEmptyFields: (
            entry.locales[collection._i18n.defaultLocale].content.cmsEmptyFields ?? ''
          )
            .split(',')
            .filter((field) => !field.startsWith('primaryPurpose:'))
            .join(','),
        },
      ]),
    );
    const count = await window.siteSelection.save({ collection, entries, edits });
    if (count !== ids.size) throw new Error('请刷新目录核对保存结果。');
    window.siteSelection.clear();
    purposeStatus.textContent = '已移组 ' + count + ' 项';
  } catch (error) {
    purposeStatus.textContent = '保存未确认：' + error.message;
  } finally {
    purposeBusy = false;
    expectedPublication = undefined;
    renderPurposeActions();
  }
};
new MutationObserver(renderPurposeActions).observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['aria-selected', 'aria-checked', 'aria-label'],
});
