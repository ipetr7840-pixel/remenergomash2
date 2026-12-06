(() => {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (preference.matches || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (!preference.matches) entry.target.classList.add('photo-arrived');
    }
  }, { threshold: 0.13 });

  for (const frame of document.querySelectorAll('[data-photo]')) {
    // Keep artwork already on screen steady on reload and fragment navigation.
    if (frame.getBoundingClientRect().top > window.innerHeight) observer.observe(frame);
  }
})();
