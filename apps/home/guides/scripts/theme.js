/*
 * Shared theme + font-scale handling for all PoE2 guide pages.
 * Includes:
 *   - Early init: <head> reads from localStorage / prefers-color-scheme and sets
 *     [data-theme] on <html> AND --user-font-scale BEFORE first paint.
 *     This is loaded from theme-init.js in the head. For pages
 *     loading this file deferred, the early init must already have run.
 *   - Button sync: updates the floating .theme-toggle icon/label.
 *   - Theme actions: flip the theme and persist through data-theme-action buttons.
 *   - Font scaler: injects .font-scaler pill; delegated actions adjust its scale.
 */
(function () {
  'use strict';

  /* ── Theme ─────────────────────────────────────────────────── */
  function syncButton() {
    var cur = document.documentElement.getAttribute('data-theme') || 'light';
    var ic = document.getElementById('theme-icon');
    var lb = document.getElementById('theme-label');
    if (ic) ic.textContent = cur === 'light' ? '☀' : '☾';
    if (lb) lb.textContent = cur === 'light' ? 'Light' : 'Dark';
  }

  function toggleTheme() {
    var html = document.documentElement;
    var cur = html.getAttribute('data-theme') || 'light';
    var next = cur === 'light' ? 'dark' : 'light';
    html.setAttribute('data-theme', next);
    try {
      localStorage.setItem('poe2-theme', next);
    } catch (e) {
      /* private mode */
    }
    syncButton();
  }

  /* ── Font scale ────────────────────────────────────────────── */
  var MIN_SCALE = 0.85,
    MAX_SCALE = 1.3,
    STEP = 0.05;

  function getScale() {
    var v = parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--user-font-scale'),
    );
    return v >= MIN_SCALE && v <= MAX_SCALE ? Math.round(v * 100) / 100 : 1.0;
  }

  function applyScale(s) {
    s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(s * 100) / 100));
    document.documentElement.style.setProperty('--user-font-scale', s);
    try {
      localStorage.setItem('poe2-font-scale', s);
    } catch (e) {}
    var lbl = document.getElementById('scale-label');
    var dn = document.getElementById('scale-down');
    var up = document.getElementById('scale-up');
    if (lbl) lbl.textContent = Math.round(s * 100) + '%';
    if (dn) dn.disabled = s <= MIN_SCALE + 0.001;
    if (up) up.disabled = s >= MAX_SCALE - 0.001;
  }

  function bumpFontScale(dir) {
    applyScale(getScale() + dir * STEP);
  }
  function injectScaler() {
    if (document.querySelector('.font-scaler')) return;
    var toggle = document.querySelector('.theme-toggle');
    if (!toggle) return;
    var s = getScale();
    var el = document.createElement('div');
    el.className = 'font-scaler';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Adjust text size');
    el.innerHTML =
      '<button id="scale-down" type="button" aria-label="Decrease text size" data-theme-action="decrease-font">A−</button>' +
      '<span class="scale-label" id="scale-label">' +
      Math.round(s * 100) +
      '%</span>' +
      '<button id="scale-up" type="button" aria-label="Increase text size" data-theme-action="increase-font">A+</button>';
    toggle.parentNode.insertBefore(el, toggle);
    applyScale(s); /* sync disabled states */
  }

  function init() {
    syncButton();
    injectScaler();
    document.addEventListener('click', function (e) {
      if (!e.target.closest) return;
      var action = e.target.closest('[data-theme-action]');
      if (!action || action.disabled) return;
      switch (action.dataset.themeAction) {
        case 'toggle':
          toggleTheme();
          break;
        case 'decrease-font':
          bumpFontScale(-1);
          break;
        case 'increase-font':
          bumpFontScale(1);
          break;
      }
    });
  }

  /* ── Init ──────────────────────────────────────────────────── */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
