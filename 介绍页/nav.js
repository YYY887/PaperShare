// Shared navigation: wheel, keyboard, touch
(function() {
  var currentPage = parseInt(document.body.getAttribute('data-page'));
  var totalPages = parseInt(document.body.getAttribute('data-total'));
  var prevPage = currentPage > 1 ? (currentPage === 2 ? 'index.html' : (currentPage - 1) + '.html') : null;
  var nextPage = currentPage < totalPages ? (currentPage + 1) + '.html' : null;

  // Debounce to prevent rapid fire
  var navigating = false;
  function navigate(url, direction) {
    if (!url || navigating) return;
    navigating = true;

    // Exit transition
    var slide = document.querySelector('.slide');
    if (slide) {
      var translateY = direction === 'next' ? '-40px' : '40px';
      slide.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
      slide.style.opacity = '0';
      slide.style.transform = 'translateY(' + translateY + ')';
    }

    setTimeout(function() {
      location.href = url;
    }, 300);
  }

  // Mouse wheel
  var wheelAccum = 0;
  var wheelTimeout;
  document.addEventListener('wheel', function(e) {
    // Skip if lightbox is open
    if (document.getElementById('lightbox') && document.getElementById('lightbox').classList.contains('active')) return;
    
    wheelAccum += e.deltaY;
    clearTimeout(wheelTimeout);
    wheelTimeout = setTimeout(function() { wheelAccum = 0; }, 300);

    if (wheelAccum > 80) {
      wheelAccum = 0;
      navigate(nextPage, 'next');
    } else if (wheelAccum < -80) {
      wheelAccum = 0;
      navigate(prevPage, 'prev');
    }
  }, { passive: true });

  // Keyboard
  document.addEventListener('keydown', function(e) {
    if (document.getElementById('lightbox') && document.getElementById('lightbox').classList.contains('active')) {
      if (e.key === 'Escape') { closeLightbox && closeLightbox(); }
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ') navigate(nextPage, 'next');
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') navigate(prevPage, 'prev');
  });

  // Touch swipe (vertical)
  var startY = 0;
  document.addEventListener('touchstart', function(e) { startY = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', function(e) {
    var diff = e.changedTouches[0].clientY - startY;
    if (diff < -60) navigate(nextPage, 'next');
    if (diff > 60) navigate(prevPage, 'prev');
  }, { passive: true });
})();
