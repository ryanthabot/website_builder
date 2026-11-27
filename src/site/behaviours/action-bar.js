// The bar for phones: shown once the main button has left the screen, until the form arrives.
{
  const bar = document.querySelector('[data-action-bar]');
  if (bar && 'IntersectionObserver' in window) {
    let button = true;
    let form = false;
    const update = () => { bar.hidden = button || form; };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target.hasAttribute('data-action-watch')) {
          if (entry.target.getAttribute('data-action-watch') === 'form') form = entry.isIntersecting;
          else button = entry.isIntersecting;
        }
      }
      update();
    });
    for (const watched of document.querySelectorAll('[data-action-watch]')) observer.observe(watched);
    update();
  }
}
