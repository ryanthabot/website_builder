import { FAULT_ALERT, designMessage, placeOf, saveFault } from '../state';
import { AddSection } from '../controls/AddSection';
import { ColourPanel } from '../controls/ColourPanel';
import { DeviceToggle } from '../controls/DeviceToggle';
import { ThemeMenu } from '../controls/ThemeMenu';

/**
 * What changes the whole design at once: the theme, the colours, how wide the preview is drawn, and the sections.
 * When a save the server refused named the theme or the colours (Task 3.6), the one line that says so stands above
 * them, and each message stands under them, where its button points at it: the button is marked, and the message is
 * its description. An error that names no one control (the list of sections as a whole, the format) has its message
 * here too, and that line is what the page brings into view.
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
