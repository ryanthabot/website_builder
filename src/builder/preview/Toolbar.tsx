import { FAULT_ALERT, designMessage, placeOf, saveFault } from '../state';
import { AddSection } from '../controls/AddSection';
import { ColourPanel } from '../controls/ColourPanel';
import { DeviceToggle } from '../controls/DeviceToggle';
import { ThemeMenu } from '../controls/ThemeMenu';
import { Sprite } from '../shell/Icon';

/** The drawings the controls of the row point at and no other part of the step holds: the caret of a list that opens. */
const ROW_ICONS = ['chevron-right'];

/**
 * The toolbar row of the design step, under the bar: the theme, the colours, the width of the preview and the sections,
 * each a control with an edge (issue #234). At 1280px they stand in one row; on a phone the row wraps, evenly.
 *
 * When a save the server refused named the theme or the colours (Task 3.6), the one line that says so stands above the
 * row, and each message stands under it, where its button points at it: the button is marked, and the message is its
 * description. An error that names no one control (the list of sections as a whole, the format) has its message here
 * too, and that line is what the page brings into view.
 */
export function Toolbar() {
  const fault = saveFault.value;
  const errors = fault?.errors ?? [];
  const messageOf = (place: string): string | undefined => {
    const error = errors.find((one) => placeOf(one.path) === place);
    return error ? designMessage(error.path) : undefined;
  };
  const theme = messageOf('theme');
  const colours = messageOf('colours');
  const loose = errors.filter((error) => error.path === 'sections' || error.path === 'v');
  return (
    <>
      <Sprite names={ROW_ICONS} />
      {fault && errors.length ? (
        <p class="b-alert" role="alert">
          {FAULT_ALERT[fault.doing]}
        </p>
      ) : null}
      <div class="b-toolbar">
        <ThemeMenu />
        <ColourPanel />
        <DeviceToggle />
        <AddSection />
      </div>
      {theme ? (
        <p class="b-fault" id="b-fault-theme">
          {theme}
        </p>
      ) : null}
      {colours ? (
        <p class="b-fault" id="b-fault-colours">
          {colours}
        </p>
      ) : null}
      {loose.map((error) => (
        <p class="b-fault" key={error.path} id={`b-fault-${error.path.replaceAll('.', '-')}`} data-fault={error.path} tabIndex={-1}>
          {designMessage(error.path)}
        </p>
      ))}
    </>
  );
}
