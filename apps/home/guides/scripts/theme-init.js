(function () {
  try {
    var saved = localStorage.getItem('poe2-theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    } else {
      var prefersLight =
        window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
      document.documentElement.setAttribute('data-theme', prefersLight ? 'light' : 'dark');
    }
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
  try {
    var fs = parseFloat(localStorage.getItem('poe2-font-scale'));
    if (fs >= 0.85 && fs <= 1.3)
      document.documentElement.style.setProperty('--user-font-scale', fs);
  } catch (e) {}
})();
