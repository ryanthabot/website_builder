// Reveal: what should rise into place does so as it enters the viewport.
{
  const items = document.querySelectorAll('[data-reveal]');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (items.length && 'IntersectionObserver' in window && !still) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          observer.unobserve(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -8% 0px' });
    for (const item of items) observer.observe(item);
  } else {
    for (const item of items) item.classList.add('is-in');
  }
}
