// A carousel: one step at a time, and nothing off screen can be tabbed into.
{
  for (const root of document.querySelectorAll('[data-carousel]')) {
    const track = root.querySelector('[data-carousel-track]');
    const items = [...root.querySelectorAll('[data-carousel-item]')];
    const previous = root.querySelector('[data-carousel-prev]');
    const next = root.querySelector('[data-carousel-next]');
    if (!track || items.length < 2) continue;

    let index = 0;
    const step = () => items[0].getBoundingClientRect().width + (parseFloat(getComputedStyle(track).columnGap) || 0);
    const visible = () => Math.max(1, Math.round(root.getBoundingClientRect().width / step()));
    const show = () => {
      root.setAttribute('data-index', String(index));
      track.scrollTo({ left: step() * index });
      const count = visible();
      items.forEach((item, i) => {
        const off = i < index || i >= index + count;
        item.toggleAttribute('inert', off);
        if (off) item.setAttribute('aria-hidden', 'true');
        else item.removeAttribute('aria-hidden');
      });
      if (previous) previous.disabled = index === 0;
      if (next) next.disabled = index + count >= items.length;
    };
    if (previous) previous.addEventListener('click', () => { index = Math.max(0, index - 1); show(); });
    if (next) next.addEventListener('click', () => { index = Math.min(items.length - visible(), index + 1); show(); });
    show();
  }
}
