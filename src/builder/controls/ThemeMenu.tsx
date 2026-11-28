import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { FONTS } from '../../site/fonts';
import { THEMES, getTheme } from '../../site/themes';
import type { Theme } from '../../site/themes/types';
import { resolveColourSet } from '../../site/tokens/presets';
import { design, placeOf, saveFault } from '../state';
import { setTheme } from '../state/actions';
import { faultProps, type FieldFault } from '../content/FieldEditor';
import { Icon } from '../shell/Icon';

/** What one key does in an open listbox. */
export interface ListboxKey {
  /** The option the pointer of the listbox is on afterwards. */
  active: number;
  /** Whether the option is chosen. */
  choose: boolean;
  /** Whether the listbox closes. */
  close: boolean;
}

/**
 * The keys of a listbox, as WAI-ARIA's pattern gives them: the arrows move, and go round at each end; Home and End go
 * to the first and the last option; Enter and Space choose; Escape closes. Any other key does nothing. `active` is
 * where the pointer is, of `count` options.
 */
export function listboxKey(key: string, active: number, count: number): ListboxKey {
  const round = (at: number): number => (count === 0 ? 0 : ((at % count) + count) % count);
  const move = (to: number): ListboxKey => ({ active: round(to), choose: false, close: false });
  switch (key) {
    case 'ArrowDown':
    case 'ArrowRight':
      return move(active + 1);
    case 'ArrowUp':
    case 'ArrowLeft':
      return move(active - 1);
    case 'Home':
      return move(0);
    case 'End':
      return move(count - 1);
    case 'Enter':
    case ' ':
      return { active, choose: true, close: true };
    case 'Escape':
      return { active, choose: false, close: true };
    default:
      return { active, choose: false, close: false };
  }
}

export interface ListboxOption {
  value: string;
  /** What a reader of the page calls the option, whatever it shows. */
  name: string;
  content?: ComponentChildren;
}

let made = 0;

/**
 * A button that opens a list of options, as WAI-ARIA's listbox gives it. The button says `label` and has
 * `aria-haspopup="listbox"`. The listbox is in the page only while it is open. Its pointer starts on the chosen
 * option, and that option has the focus; the keys are those of `listboxKey`. When an option is chosen, or the listbox
 * is closed, the focus goes back to the button. When the focus leaves the listbox by Tab, it closes.
 */
export function Listbox({ label, name, options, value, fault, faultAt, onChoose }: {
  /** What the button says, and how it is named. */
  label: ComponentChildren;
  /** How the listbox is named, for a reader of the page. */
  name: string;
  options: ListboxOption[];
  /** The option chosen now, when one is. */
  value?: string;
  /** A message at the button, from a save the server refused (Task 3.6), and the place it names: the button is marked, and carries the message as its description. */
  fault?: FieldFault;
  faultAt?: string;
  onChoose(value: string): void;
}) {
  const [open, setOpen] = useState(false);
  const [id] = useState(() => `b-listbox-${++made}`);
  const active = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const chosen = options.findIndex((option) => option.value === value);

  const close = (): void => {
    setOpen(false);
    button.current?.focus();
  };
  const choose = (option: ListboxOption | undefined): void => {
    if (option) onChoose(option.value);
    close();
  };

  // As the listbox opens, in the same step as the render that puts it in the page, and before any later key can
  // arrive: `useEffect` runs after a paint, and under a load a key pressed at once after the one that opened the
  // listbox reached the button first (PR #208, one local run under 8 workers).
  useLayoutEffect(() => {
    const element = list.current;
    if (!open || !element) return;
    // The pointer starts on the chosen option, or on the first when none is.
    active.current = Math.max(chosen, 0);
    element.querySelectorAll<HTMLElement>('[role="option"]')[active.current]?.focus();
    // A focus that leaves the listbox closes it, and stays where it went.
    const left = (event: FocusEvent): void => {
      if (!element.contains(event.relatedTarget as Node | null)) setOpen(false);
    };
    element.addEventListener('focusout', left);
    return () => element.removeEventListener('focusout', left);
  }, [open]);

  const onKeyDown = (event: KeyboardEvent): void => {
    const key = listboxKey(event.key, active.current, options.length);
    if (key.choose) {
      event.preventDefault();
      choose(options[active.current]);
      return;
    }
    if (key.close) {
      event.preventDefault();
      close();
      return;
    }
    if (key.active !== active.current) {
      event.preventDefault();
      list.current?.querySelectorAll<HTMLElement>('[role="option"]')[key.active]?.focus();
    }
  };

  return (
    <div class="b-menu">
      <button
        type="button"
        class="b-btn"
        ref={button}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-fault={fault ? faultAt : undefined}
        {...faultProps(fault, undefined)}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {label}
        <Icon name="chevron-right" class="b-caret" />
      </button>
      {open ? (
        <div id={id} class="b-listbox" role="listbox" aria-label={name} ref={list} onKeyDown={onKeyDown}>
          {options.map((option, at) => (
            <div
              key={option.value}
              role="option"
              class="b-option"
              aria-selected={at === chosen}
              aria-label={option.name}
              tabIndex={-1}
              onClick={() => choose(option)}
              onFocus={() => (active.current = at)}
            >
              {option.content ?? option.name}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** One theme in the list: its name, "Aa" in its heading font, and three of the dots of its colour set. */
function ThemeOption({ theme }: { theme: Theme }) {
  const { roles } = resolveColourSet({ preset: theme.colours.preset }, theme.base);
  const font = FONTS[theme.fonts.display];
  return (
    <span class="b-theme-option" aria-hidden="true">
      <span class="b-theme-name">{theme.name}</span>
      <span class="b-theme-aa" style={font ? { fontFamily: `"${font.family}", serif` } : undefined}>Aa</span>
      <span class="b-dots">
        {(['action', 'highlight', 'dark'] as const).map((role) => (
          <span key={role} class="b-dot" style={{ background: roles[role] }} />
        ))}
      </span>
    </span>
  );
}

/** The theme of the whole site, chosen from one listbox. The button says which theme is showing, and carries the message of a refused save when the error names the theme (Task 3.6). */
export function ThemeMenu() {
  const chosen = design.value.theme;
  const theme = getTheme(chosen) ?? THEMES[0];
  const refused = saveFault.value?.errors.some((error) => placeOf(error.path) === 'theme');
  return (
    <Listbox
      // The name the tests look the button up by, "Theme: Sunlit": the label of the control, then the theme that is showing.
      label={(
        <>
          <span class="b-theme-label">Theme: </span>
          <span class="b-theme-value">{theme?.name ?? chosen}</span>
        </>
      )}
      name="Theme"
      value={chosen}
      options={THEMES.map((one) => ({ value: one.id, name: one.name, content: <ThemeOption theme={one} /> }))}
      fault={refused ? { id: 'b-fault-theme', text: '' } : undefined}
      faultAt="theme"
      onChoose={(id) => (design.value = setTheme(design.value, id))}
    />
  );
}
