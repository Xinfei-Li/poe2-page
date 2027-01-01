// Sveltia 5.6.2 exposes reordering only in a separate view. This adapter keeps
// its ordinary rows, selection and Git transaction, adding handles to titles.
function orderSiteGroups(groups, ids) {
  if (!ids) return groups;
  const ranks = new Map(ids.map((id, index) => [id, index]));
  return groups.map((group) => ({
    ...group,
    entries: [...group.entries].sort(
      (a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity),
    ),
  }));
}
const orderActions = document.createElement('div');
orderActions.className = 'site-order-actions';
const orderSave = document.createElement('button');
orderSave.textContent = '保存排序';
const orderCancel = document.createElement('button');
orderCancel.textContent = '取消排序';
const orderManual = document.createElement('button');
orderManual.textContent = '目录顺序';
const orderStatus = document.createElement('span');
orderStatus.setAttribute('role', 'status');
orderStatus.textContent = '在「目录顺序」下，拖动标题旁可用的手柄排序。点击标题编辑。';
orderActions.append(orderManual, orderSave, orderCancel, orderStatus);
let orderDraft;
let orderSaving = false;
let orderDrag;
let orderFrame;
const orderRows = () => [...document.querySelectorAll('[data-site-entry]')];
const manualOrder = () =>
  !window.siteSelection.view.sort ||
  (window.siteSelection.view.sort.key === '_manual' &&
    window.siteSelection.view.sort.order === 'ascending');
const orderGroups = () => window.siteSelection.groups;
const orderEntry = (id) =>
  orderGroups()
    .flatMap((group) => group.entries)
    .find((e) => e.id === id);
function previewSiteOrder() {
  window.siteSelection.view = {
    ...window.siteSelection.view,
    siteInlineOrder: orderDraft?.groups.flatMap((group) => group.entries.map((entry) => entry.id)),
  };
}
function moveSiteEntry(id, targetId, after) {
  if (orderSaving || expectedPublication || !window.siteSelection.canReorder || !manualOrder())
    return;
  const groups = orderDraft?.groups ?? orderGroups();
  const group = groups.find((group) => group.entries.some((entry) => entry.id === id));
  if (!group || !group.entries.some((entry) => entry.id === targetId) || id === targetId) return;
  if (!orderDraft) {
    orderDraft = {
      collection: window.siteSelection.collection,
      items: window.siteSelection.items,
      groups: groups.map((group) => ({ ...group, entries: [...group.entries] })),
    };
    window.siteSelection.clear();
  }
  const draftGroup = orderDraft.groups.find((candidate) => candidate.name === group.name);
  const index = draftGroup.entries.findIndex((entry) => entry.id === id);
  const [entry] = draftGroup.entries.splice(index, 1);
  const target = draftGroup.entries.findIndex((entry) => entry.id === targetId);
  draftGroup.entries.splice(target + Number(after), 0, entry);
  previewSiteOrder();
  orderStatus.textContent = '排序尚未保存；保存后更新当前列表条目的目录位置。';
  renderSiteOrder();
}
function cancelSiteOrder() {
  if (orderSaving) return;
  orderDraft = undefined;
  previewSiteOrder();
  orderStatus.textContent = '已取消排序';
  renderSiteOrder();
}
orderCancel.onclick = cancelSiteOrder;
orderManual.onclick = () => {
  window.siteSelection.view = {
    ...window.siteSelection.view,
    sort: { key: '_manual', order: 'ascending' },
  };
  renderSiteOrder();
};
orderSave.onclick = async () => {
  if (!orderDraft || orderSaving || expectedPublication) return;
  const { collection, items, groups } = orderDraft;
  try {
    if (items !== window.siteSelection.items || collection !== window.siteSelection.collection)
      throw new Error('目录已变化，请取消排序并刷新。');
    const original = items.map(writeSite);
    const next = structuredClone(original);
    const changes = [];
    const savingEntries = [];
    const seen = new Set();
    for (const { entries } of groups) {
      const slots = entries.map((entry) => entry.arrayIndex).sort((a, b) => a - b);
      const moved = entries.filter((entry, index) => entry.arrayIndex !== slots[index]);
      if (!moved.length) continue;
      changes.push({
        action: 'update',
        path: collection._file.fullPath,
        arrayOrder: entries.map(({ arrayIndex, locales }) => ({ index: arrayIndex, locales })),
      });
      entries.forEach((entry, index) => {
        const source = entry.arrayIndex;
        const target = slots[index];
        if (!Number.isInteger(source) || !original[source] || seen.has(source))
          throw new Error('条目位置无效，请刷新目录。');
        seen.add(source);
        next[target] = { ...original[source] };
        if (source === target) return;
        next[target].position = target;
        changes.push({
          action: 'update',
          path: collection._file.fullPath,
          arrayItem: { index: source, locales: entry.locales },
          // Retain formatter metadata until the native full-array boundary.
          data: JSON.stringify({ ...items[source], position: target }),
        });
        savingEntries.push(entry);
      });
    }
    if (!savingEntries.length) {
      cancelSiteOrder();
      return;
    }
    expectedPublication = canonicalSites(next);
    orderSaving = true;
    renderSiteOrder();
    orderStatus.textContent = '正在保存排序…';
    const count = await window.siteSelection.saveOrder({ collection, changes, savingEntries });
    if (count !== savingEntries.length) throw new Error('请刷新目录核对保存结果。');
    orderDraft = undefined;
    previewSiteOrder();
    orderStatus.textContent = '排序已保存';
  } catch (error) {
    orderStatus.textContent = '保存未确认：' + error.message;
  } finally {
    expectedPublication = undefined;
    orderSaving = false;
    renderSiteOrder();
  }
};
function finishSiteDrag(commit) {
  const drag = orderDrag;
  orderDrag = undefined;
  cancelAnimationFrame(orderFrame);
  for (const row of orderRows()) row.removeAttribute('data-order-drop');
  document.body.classList.remove('site-order-dragging');
  if (commit && drag?.target) moveSiteEntry(drag.id, drag.target, drag.after);
}
function trackSiteDrag() {
  if (!orderDrag) return;
  const { x, y, id } = orderDrag;
  const target = document.elementFromPoint(x, y)?.closest('[data-site-entry]');
  const group = orderGroups().find((group) => group.entries.some((entry) => entry.id === id));
  const targetId = target?.dataset.siteEntry;
  for (const row of orderRows()) row.removeAttribute('data-order-drop');
  orderDrag.target = undefined;
  if (target && targetId !== id && group?.entries.some((entry) => entry.id === targetId)) {
    const box = target.getBoundingClientRect();
    orderDrag.target = targetId;
    orderDrag.after = y > box.y + box.height / 2;
    target.setAttribute('data-order-drop', orderDrag.after ? 'after' : 'before');
  }
  let scroller = target?.parentElement;
  while (
    scroller &&
    !(
      scroller.scrollHeight > scroller.clientHeight &&
      /auto|scroll/.test(getComputedStyle(scroller).overflowY)
    )
  )
    scroller = scroller.parentElement;
  if (scroller) {
    const box = scroller.getBoundingClientRect();
    const edge = 45;
    if (y < box.top + edge) scroller.scrollTop -= 12;
    else if (y > box.bottom - edge) scroller.scrollTop += 12;
  }
  orderFrame = requestAnimationFrame(trackSiteDrag);
}
function renderSiteOrder() {
  const api = window.siteSelection;
  const heading = document.querySelector('[role="toolbar"] h2');
  for (const controls of document.querySelectorAll(
    '#collection-container [role="toolbar"], .purpose-actions, .secondary-sidebar',
  ))
    controls.inert = !!orderDraft;
  if (!api || api.collection?.name !== 'sites' || !heading) {
    orderActions.remove();
    return;
  }
  const toolbar = heading.closest('[role="toolbar"]');
  if (!orderActions.isConnected) toolbar.after(orderActions);
  orderActions.hidden = !api.canReorder && !orderDraft;
  orderSave.hidden = orderCancel.hidden = !orderDraft;
  orderCancel.disabled = orderSaving;
  orderSave.disabled = orderSaving || !api.canReorder;
  orderManual.hidden = manualOrder();
  orderManual.disabled = !!orderDraft;
  if (!orderDraft && api.view.siteInlineOrder) previewSiteOrder();
  for (const row of orderRows()) {
    const entry = orderEntry(row.dataset.siteEntry);
    if (!entry) continue;
    const cell = row.querySelector('[data-key="title"], [role="gridcell"].title');
    const label = cell?.querySelector('.label');
    if (!label) continue;
    let link = label.querySelector('.site-entry-title');
    if (!link) {
      link = document.createElement('a');
      link.className = 'site-entry-title';
      // Keep Sveltia's own title nodes, so field updates remain reactive.
      link.append(...label.childNodes);
      label.append(link);
    }
    link.href = api.entryPath(entry);
    let handle = cell.querySelector('.site-order-handle');
    if (!handle) {
      handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'site-order-handle';
      handle.textContent = '⠿';
      label.prepend(handle);
      handle.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || handle.disabled || orderSaving || expectedPublication) return;
        event.preventDefault();
        handle.focus();
        handle.setPointerCapture(event.pointerId);
        orderDrag = { id: row.dataset.siteEntry, x: event.clientX, y: event.clientY };
        document.body.classList.add('site-order-dragging');
        trackSiteDrag();
      });
      handle.addEventListener('pointermove', (event) => {
        if (orderDrag) Object.assign(orderDrag, { x: event.clientX, y: event.clientY });
      });
      handle.addEventListener('pointerup', (event) => {
        if (orderDrag) {
          Object.assign(orderDrag, { x: event.clientX, y: event.clientY });
          cancelAnimationFrame(orderFrame);
          trackSiteDrag();
        }
        finishSiteDrag(true);
      });
      handle.addEventListener('pointercancel', () => finishSiteDrag(false));
      handle.addEventListener('lostpointercapture', () => finishSiteDrag(false));
      handle.addEventListener('keydown', (event) => {
        if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        const id = row.dataset.siteEntry;
        const group = orderGroups().find((group) => group.entries.some((entry) => entry.id === id));
        const index = group?.entries.findIndex((entry) => entry.id === id);
        const down = event.key === 'ArrowDown';
        const target = group?.entries[index + (down ? 1 : -1)];
        if (target) moveSiteEntry(id, target.id, down);
      });
    }
    handle.setAttribute(
      'aria-label',
      '排序：' + entry.locales[api.collection._i18n.defaultLocale].content.title,
    );
    handle.hidden = !api.canReorder;
    const group = orderGroups().find((group) => group.entries.some((item) => item.id === entry.id));
    handle.disabled =
      orderSaving || !!expectedPublication || !manualOrder() || group.entries.length < 2;
    handle.title = handle.disabled
      ? '切到「目录顺序」，同组至少有两个匹配项且没有保存操作时可排序'
      : '按住拖动排序，也可聚焦后按上下方向键';
  }
}
// Freeze the current subset while a draft is pending, including native toolbar
// and sidebar navigation. Saving/cancelling and moving handles remain available.
for (const type of ['click', 'keydown']) {
  document.addEventListener(
    type,
    (event) => {
      if (
        !orderDraft ||
        orderActions.contains(event.target) ||
        event.target.closest('.site-order-handle')
      )
        return;
      if (type === 'keydown' && !['Enter', ' ', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      orderStatus.textContent = '先保存或取消排序，再编辑、筛选或切换页面。';
    },
    true,
  );
}
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && orderDrag) finishSiteDrag(false);
});
window.addEventListener('beforeunload', (event) => {
  if (orderDraft) {
    event.preventDefault();
    event.returnValue = '';
  }
});
// Browser history navigation bypasses the click guard. Discard its unsaved
// preview instead of leaving an invisible draft that locks the next page.
window.addEventListener('hashchange', () => {
  if (orderDraft && !orderSaving) cancelSiteOrder();
});
new MutationObserver(renderSiteOrder).observe(document.body, { childList: true, subtree: true });
