/** The first image of the first hero is usually the largest thing on the first screen. The browser is told to fetch it first. */
export function prioritiseHero(body: string): { body: string; preloadImage?: string } {
  // The root is written class="s-hero-1 ui-band-page" (D.3, `Section`), so the class is found by its own edges and not by a space before it.
  const hero = /<section\b[^>]*\bs-hero-\d+\b[^>]*>/.exec(body);
  if (!hero) return { body };
  const start = hero.index;
  const image = /<img\b[^>]*>/.exec(body.slice(start))?.[0];
  if (!image || !image.includes(' loading="lazy"')) return { body };
  const eager = image.replace(' loading="lazy"', ' loading="eager" fetchpriority="high"');
  const attr = (name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(image)?.[1];
  const srcset = attr('srcset');
  const sizes = attr('sizes');
  const src = attr('src');
  const preloadImage = srcset
    ? `<link rel="preload" as="image" imagesrcset="${srcset}"${sizes ? ` imagesizes="${sizes}"` : ''} fetchpriority="high" />`
    : src
      ? `<link rel="preload" as="image" href="${src}" fetchpriority="high" />`
      : undefined;
  return { body: body.slice(0, start) + body.slice(start).replace(image, eager), preloadImage };
}

/** An address the kit's way: relative, so the site works at a domain root and in a sub-folder. `from` is "" for the home page and "privacy/" for a page in a folder. */
export function relativeTo(from: string, target: string): string {
  if (target.startsWith('#')) return (from ? '../' : '') + target;
  return from ? `../${target.replace(/^\//, '')}` : target.replace(/^\//, '');
}
