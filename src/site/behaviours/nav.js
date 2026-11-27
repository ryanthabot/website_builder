// The header: a menu that opens and closes, a line after scrolling, and the current link.
{
  const header = document.querySelector('[data-nav]');
  if (header) {
    const setScrolled = () => header.setAttribute('data-scrolled', window.scrollY > 8 ? 'true' : 'false');
    setScrolled();
    window.addEventListener('scroll', setScrolled, { passive: true });

    const toggle = header.querySelector('[data-nav-toggle]');
    const panel = header.querySelector('[data-nav-panel]');
    if (toggle && panel) {
      const close = () => {
        header.classList.remove('ui-nav-open');
        panel.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        document.documentElement.style.overflow = '';
      };
      panel.hidden = true;
      toggle.addEventListener('click', () => {
        const open = panel.hidden;
        header.classList.toggle('ui-nav-open', open);
        panel.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        document.documentElement.style.overflow = open ? 'hidden' : '';
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !panel.hidden) {
          close();
          toggle.focus();
        }
      });
      document.addEventListener('click', (event) => {
        if (!panel.hidden && !header.contains(event.target)) close();
      });
    }

    const links = [...header.querySelectorAll('.ui-nav a[href^="#"]')];
    const targets = links.map((link) => document.getElementById(link.getAttribute('href').slice(1))).filter(Boolean);
    if (targets.length && 'IntersectionObserver' in window) {
      const mark = () => {
        let current = targets[0];
        for (const target of targets) {
          if (target.getBoundingClientRect().top <= window.innerHeight * 0.4) current = target;
        }
        for (const link of links) {
          if (link.getAttribute('href') === '#' + current.id) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        }
      };
      const observer = new IntersectionObserver(mark, { rootMargin: '-20% 0px -60% 0px' });
      for (const target of targets) observer.observe(target);
      window.addEventListener('scroll', mark, { passive: true });
      mark();
    }
  }
}
