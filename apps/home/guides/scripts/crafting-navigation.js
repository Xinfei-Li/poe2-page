/* Mobile sidebar zone collapse */
(function () {
  function isMobile() {
    return window.innerWidth <= 900;
  }
  document.querySelectorAll('.sidebar-section h2').forEach(function (h2) {
    h2.addEventListener('click', function () {
      if (!isMobile()) return;
      this.parentElement.classList.toggle('expanded');
    });
  });
  document.querySelectorAll('.sidebar-link').forEach(function (link) {
    link.addEventListener('click', function () {
      if (!isMobile()) return;
      var section = this.closest('.sidebar-section');
      if (section) section.classList.remove('expanded');
    });
  });
})();
