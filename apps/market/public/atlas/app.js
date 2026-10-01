(() => {
  'use strict';
  const data = window.ATLAS_DATA,
    $ = (id) => document.getElementById(id),
    svg = $('tree'),
    view = $('viewport'),
    ns = 'http://www.w3.org/2000/svg',
    storageKey = 'poe2-atlas-order-v1';
  const byId = new Map(data.nodes.map((n) => [n.id, n])),
    elements = new Map(),
    links = [],
    history = [];
  let selected = [],
    scale = 1,
    fitScale = 1,
    tx = 0,
    ty = 0,
    drag = null,
    query = '';
  const big = (n) => n.kind !== 'normal';
  function el(tag, attrs = {}, parent) {
    const e = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    if (parent) parent.append(e);
    return e;
  }
  function status(text) {
    $('status').textContent = text;
  }
  function validate(value) {
    if (
      !value ||
      value.format !== 'poe2-atlas-order' ||
      value.version !== 1 ||
      !Array.isArray(value.selected) ||
      value.selected.length > data.nodes.length ||
      value.selected.some((id) => typeof id !== 'string' || !byId.has(id)) ||
      new Set(value.selected).size !== value.selected.length
    )
      throw Error('方案格式无效，或包含当前版本不存在的天赋。');
    return [...value.selected];
  }
  function payload() {
    return {
      format: 'poe2-atlas-order',
      version: 1,
      dataVersion: data.version,
      selected: [...selected],
    };
  }
  function decode(value) {
    return validate(
      JSON.parse(decodeURIComponent(escape(atob(value.replace(/-/g, '+').replace(/_/g, '/'))))),
    );
  }
  function encode() {
    return btoa(unescape(encodeURIComponent(JSON.stringify(payload()))))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }
  function remember() {
    history.push([...selected]);
    if (history.length > 100) history.shift();
  }
  function change(next) {
    remember();
    selected = next;
    render();
    persist();
  }
  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(payload()));
      status('已自动保存到当前浏览器');
    } catch {
      status('浏览器无法保存，请导出方案备份。');
    }
    try {
      if (location.hash.startsWith('#plan='))
        window.history.replaceState(null, '', location.pathname + location.search);
    } catch {}
  }
  function toggle(id) {
    change(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  }
  function badgeScale() {
    const unit = 1 / scale;
    document.querySelectorAll('.badge').forEach((g) => {
      const n = byId.get(g.dataset.id),
        r = n.kind === 'keystone' ? 104 : 56;
      g.setAttribute('transform', `translate(${n.x} ${n.y - r - 13 * unit}) scale(${unit})`);
    });
  }
  function transform() {
    view.setAttribute('transform', `translate(${tx} ${ty}) scale(${scale})`);
    badgeScale();
    $('zoom-level').textContent = Math.round((scale / fitScale) * 100) + '%';
  }
  function fit() {
    const box = svg.getBoundingClientRect(),
      xs = data.nodes.map((n) => n.x),
      ys = data.nodes.map((n) => n.y),
      minX = Math.min(...xs) - 220,
      maxX = Math.max(...xs) + 220,
      minY = Math.min(...ys) - 220,
      maxY = Math.max(...ys) + 220;
    scale = fitScale = Math.min(
      (box.width - 35) / (maxX - minX),
      (box.height - 125) / (maxY - minY),
    );
    tx = (box.width - (maxX + minX) * scale) / 2;
    ty = 85 + (box.height - 125 - (maxY + minY) * scale) / 2;
    transform();
  }
  function zoom(factor, x = svg.clientWidth / 2, y = svg.clientHeight / 2) {
    const next = Math.max(fitScale * 0.7, Math.min(fitScale * 14, scale * factor)),
      ratio = next / scale;
    tx = x - (x - tx) * ratio;
    ty = y - (y - ty) * ratio;
    scale = next;
    transform();
  }
  function focusNode(id) {
    const n = byId.get(id);
    scale = Math.max(fitScale * 4, scale);
    tx = svg.clientWidth / 2 - n.x * scale;
    ty = svg.clientHeight / 2 - n.y * scale;
    transform();
    elements.get(id).focus({ preventScroll: true });
  }
  function tip(n, e) {
    const t = $('tooltip');
    t.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = n.name || '天赋';
    t.append(title);
    n.stats.forEach((s) => {
      const p = document.createElement('p');
      p.textContent = s;
      t.append(p);
    });
    const help = document.createElement('small');
    help.textContent = big(n) ? '点击选择并编号 · 再次点击取消' : '小天赋可独立选择，不参与编号';
    t.append(help);
    t.hidden = false;
    const box = svg.getBoundingClientRect(),
      r = elements.get(n.id).getBoundingClientRect(),
      x = e?.clientX ?? r.right,
      y = e?.clientY ?? r.top;
    t.style.left = Math.max(8, Math.min(x - box.left + 18, box.width - t.offsetWidth - 10)) + 'px';
    t.style.top = Math.max(8, Math.min(y - box.top + 15, box.height - t.offsetHeight - 10)) + 'px';
  }
  data.edges.forEach((edge) =>
    links.push({ edge, element: el('path', { d: edge.d }, $('edges')) }),
  );
  data.nodes.forEach((n) => {
    const r = n.kind === 'keystone' ? 104 : n.kind === 'notable' ? 56 : 40,
      g = el(
        'g',
        {
          class: 'node ' + n.kind,
          transform: `translate(${n.x} ${n.y})`,
          tabindex: 0,
          role: 'button',
          'aria-label': n.name || '天赋',
          'aria-pressed': 'false',
          'data-id': n.id,
        },
        $('nodes'),
      );
    el('circle', { r: r + 22, fill: 'transparent' }, g);
    el('circle', { r, class: 'ring' }, g);
    g.addEventListener('click', () => {
      if (drag?.moved) return;
      toggle(n.id);
    });
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle(n.id);
      }
    });
    g.addEventListener('pointerenter', (e) => {
      if (!drag) tip(n, e);
    });
    g.addEventListener('pointerleave', () => {
      $('tooltip').hidden = true;
    });
    g.addEventListener('focus', () => tip(n));
    g.addEventListener('blur', () => {
      $('tooltip').hidden = true;
    });
    elements.set(n.id, g);
  });
  function button(text, label, fn, className = 'move') {
    const b = document.createElement('button');
    b.textContent = text;
    b.setAttribute('aria-label', label);
    b.title = label;
    b.className = className;
    b.onclick = fn;
    return b;
  }
  function reorder(id, delta) {
    const ids = selected.filter((i) => big(byId.get(i))),
      at = ids.indexOf(id),
      other = ids[at + delta];
    if (!other) return;
    const next = [...selected],
      a = next.indexOf(id),
      b = next.indexOf(other);
    [next[a], next[b]] = [next[b], next[a]];
    change(next);
  }
  function render() {
    const set = new Set(selected),
      ordered = selected.filter((id) => big(byId.get(id)));
    for (const [id, g] of elements) {
      g.classList.toggle('selected', set.has(id));
      g.setAttribute('aria-pressed', String(set.has(id)));
    }
    links.forEach(({ edge, element }) =>
      element.classList.toggle('selected', set.has(edge.a) && set.has(edge.b)),
    );
    $('badges').replaceChildren();
    $('selection').replaceChildren();
    ordered.forEach((id, i) => {
      const n = byId.get(id),
        g = el('g', { class: 'badge', 'data-id': id }, $('badges'));
      el('circle', { r: i >= 99 ? 15 : 12 }, g);
      el('text', {}, g).textContent = i + 1;
      const li = document.createElement('li'),
        num = document.createElement('span');
      num.className = 'number';
      num.textContent = i + 1;
      li.append(
        num,
        button(n.name, '定位 ' + n.name, () => focusNode(id), 'name'),
      );
      const up = button('↑', '上移 ' + n.name, () => reorder(id, -1)),
        down = button('↓', '下移 ' + n.name, () => reorder(id, 1));
      up.disabled = i === 0;
      down.disabled = i === ordered.length - 1;
      li.append(
        up,
        down,
        button('×', '取消 ' + n.name, () => toggle(id)),
      );
      $('selection').append(li);
    });
    $('empty').hidden = ordered.length > 0;
    $('count').textContent = ordered.length;
    $('undo').disabled = history.length === 0;
    $('clear').disabled = selected.length === 0;
    badgeScale();
  }
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      $('tooltip').hidden = true;
      const b = svg.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - b.left, e.clientY - b.top);
    },
    { passive: false },
  );
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tx, ty, moved: false };
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
      drag.moved = true;
      svg.setPointerCapture(e.pointerId);
      svg.classList.add('dragging');
      $('tooltip').hidden = true;
    }
    if (drag.moved) {
      tx = drag.tx + e.clientX - drag.x;
      ty = drag.ty + e.clientY - drag.y;
      transform();
    }
  });
  const end = (e) => {
    if (drag?.id !== e.pointerId) return;
    svg.classList.remove('dragging');
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    setTimeout(() => {
      drag = null;
    }, 0);
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  $('zoom-in').onclick = () => zoom(1.3);
  $('zoom-out').onclick = () => zoom(1 / 1.3);
  $('fit').onclick = fit;
  $('undo').onclick = () => {
    if (history.length) {
      selected = history.pop();
      render();
      persist();
    }
  };
  $('clear').onclick = () => change([]);
  $('search').oninput = (e) => {
    query = e.target.value.trim().toLowerCase();
    const matches = data.nodes.filter((n) =>
        (n.name + ' ' + n.stats.join(' ')).toLowerCase().includes(query),
      ),
      ids = new Set(matches.map((n) => n.id));
    for (const [id, g] of elements) {
      g.classList.toggle('matched', !!query && ids.has(id));
      g.classList.toggle('dim', !!query && !ids.has(id));
    }
    $('results').replaceChildren();
    $('results').hidden = !query;
    if (query) {
      matches
        .slice(0, 40)
        .forEach((n) =>
          $('results').append(
            button(
              n.name + (big(n) ? ' · 大天赋' : ''),
              '定位 ' + n.name,
              () => focusNode(n.id),
              '',
            ),
          ),
        );
      if (!matches.length) $('results').textContent = '没有找到匹配的天赋';
    }
  };
  document.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === '/') {
      e.preventDefault();
      $('search').focus();
    }
    if (e.key === 'Escape') {
      $('tooltip').hidden = true;
    }
  });
  $('share').onclick = async () => {
    const url = new URL(location.href);
    url.hash = 'plan=' + encode();
    if (url.protocol === 'file:') {
      status('请先将网页部署到网站，再复制可分享的网址。');
      return;
    }
    try {
      await navigator.clipboard.writeText(url.href);
      status('已复制链接，打开即可恢复当前顺序。');
    } catch {
      window.prompt('复制下面的方案链接', url.href);
    }
  };
  $('export').onclick = () => {
    const url = URL.createObjectURL(
        new Blob([JSON.stringify(payload(), null, 2)], { type: 'application/json' }),
      ),
      a = document.createElement('a');
    a.href = url;
    a.download = 'poe2-atlas-plan.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status('已导出方案文件。');
  };
  $('import').onclick = () => $('file').click();
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 100000) throw Error('文件过大，请选择导出的方案 JSON。');
      const p = JSON.parse(await file.text()),
        next = validate(p);
      change(next);
      status(
        p.dataVersion === data.version
          ? '方案已导入。'
          : '已导入；来源数据版本不同，请核对天赋效果。',
      );
    } catch (err) {
      status('导入失败：' + err.message);
    } finally {
      e.target.value = '';
    }
  };
  let startup = '';
  try {
    if (location.hash.startsWith('#plan=')) {
      selected = decode(location.hash.slice(6));
      startup = '已打开链接中的方案，修改后会自动保存。';
    } else {
      const raw = localStorage.getItem(storageKey);
      if (raw) selected = validate(JSON.parse(raw));
    }
  } catch {
    startup = '无法读取已有方案，原数据未覆盖。可尝试导入备份。';
  }
  render();
  new ResizeObserver(fit).observe(svg);
  if (startup) status(startup);
})();
