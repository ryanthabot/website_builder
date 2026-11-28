import { useState } from 'preact/hooks';
import type { ColourChoice } from '../../site/spec/design';
import { contrast } from '../../site/tokens/colour';
import { COLOUR_PRESETS, getPreset, resolveColourSet } from '../../site/tokens/presets';
import type { ColourSetResult } from '../../site/tokens/derive';
import { getTheme } from '../../site/themes';
import { design, placeOf, saveFault } from '../state';
import { setColours } from '../state/actions';
import { faultProps } from '../content/FieldEditor';

/**
 * What the panel says about the text of the page, all of it from `resolveColourSet`: the contrast of the body text on
 * the page background, whether every pair of the colour set passes, and whether a colour could not be made from the
 * visitor's own colour and fell back to a neutral one. A fallback is said, never hidden.
 */
export function contrastLine(result: ColourSetResult): string {
  const passes = result.pairs.every((pair) => pair.pass);
  const ratio = contrast(result.roles.body, result.roles.bg).toFixed(1);
  const fallen = result.fallbacks.length;
  const fallback = fallen === 0 ? '' : fallen === 1
    ? ' One colour could not be made from your colour, and uses a neutral one.'
    : ` ${fallen} colours could not be made from your colour, and use a neutral one.`;
  return `Text contrast ${ratio}:1. ${passes ? 'Passes.' : 'Does not pass.'}${fallback}`;
}

/**
 * The colours of the whole site: the presets, the visitor's own brand colour, an optional highlight colour, and the
 * line about the text. The panel is in the page only while it is open; the button that opens it says "Colours".
 */
export function ColourPanel({ open: startsOpen = false }: { open?: boolean }) {
  const [open, setOpen] = useState(startsOpen);
  const current = design.value;
  const colours = current.colours;
  const custom = 'brand' in colours ? colours : undefined;
  const presetId = 'preset' in colours ? colours.preset : undefined;
  const { roles, pairs, fallbacks } = resolveColourSet(colours, getTheme(current.theme)!.base);
  const brand = custom?.brand ?? getPreset(presetId!)!.brand;
  const highlight = custom?.highlight ?? roles.highlight;

  const choose = (next: ColourChoice): void => {
    design.value = setColours(design.value, next);
  };
  const brandChosen = (value: string): void => choose(custom?.highlight ? { brand: value, highlight: custom.highlight } : { brand: value });
  // A save the server refused for the colours: the button is marked, and the message stands under the toolbar (Task 3.6).
  const refused = saveFault.value?.errors.some((error) => placeOf(error.path) === 'colours');

  return (
    <div class="b-menu">
      <button
        type="button"
        class="ui-btn ui-btn-secondary"
        aria-expanded={open}
        aria-controls={open ? 'b-colours' : undefined}
        data-fault={refused ? 'colours' : undefined}
        {...faultProps(refused ? { id: 'b-fault-colours', text: '' } : undefined, undefined)}
        onClick={() => setOpen(!open)}
      >
        Colours
      </button>
      {open ? (
        <div id="b-colours" class="b-listbox b-panel">
          <div class="b-presets" role="group" aria-label="Colour sets">
            {COLOUR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                class="ui-btn ui-btn-secondary b-preset"
                aria-pressed={preset.id === presetId}
                onClick={() => choose({ preset: preset.id })}
              >
                <span class="b-swatch" style={{ background: preset.brand }} aria-hidden="true" />
                {preset.name}
              </button>
            ))}
          </div>
          <div class="b-colour-inputs">
            <div class="ui-field">
              <label for="b-brand">Brand colour</label>
              <input id="b-brand" type="color" value={brand} onInput={(event) => brandChosen(event.currentTarget.value.toLowerCase())} />
            </div>
            <div class="ui-field">
              <label for="b-highlight">Highlight colour</label>
              <input
                id="b-highlight"
                type="color"
                value={highlight}
                aria-describedby={custom?.highlight ? 'b-highlight-remove' : undefined}
                onInput={(event) => choose({ brand, highlight: event.currentTarget.value.toLowerCase() })}
              />
            </div>
            {custom?.highlight ? (
              <button id="b-highlight-remove" type="button" class="ui-btn ui-btn-ghost" onClick={() => choose({ brand })}>
                Remove the highlight colour
              </button>
            ) : null}
          </div>
          <p class="b-contrast">{contrastLine({ roles, pairs, fallbacks })}</p>
        </div>
      ) : null}
    </div>
  );
}
