import { iconSymbols } from '../../site/icons';

/**
 * An icon of the library's set, drawn by the tool: the drawing is the library's, and it has no colour and no font of
 * its own. It takes the colour of its control.
 */
export function Icon({ name, class: extra }: { name: string; class?: string }) {
  return (
    <svg class={`b-icon${extra ? ` ${extra}` : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={`#i-${name}`} />
    </svg>
  );
}

/** The drawings of the icons a page uses, each once, as symbols the icons point at. */
export function Sprite({ names }: { names: readonly string[] }) {
  return <svg class="b-sprite" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: iconSymbols(names) }} />;
}
