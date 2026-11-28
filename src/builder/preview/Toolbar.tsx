import { AddSection } from '../controls/AddSection';
import { ColourPanel } from '../controls/ColourPanel';
import { DeviceToggle } from '../controls/DeviceToggle';
import { ThemeMenu } from '../controls/ThemeMenu';

/** What changes the whole design at once: the theme, the colours, how wide the preview is drawn, and the sections. */
export function Toolbar() {
  return (
    <div class="b-toolbar">
      <ThemeMenu />
      <ColourPanel />
      <DeviceToggle />
      <AddSection />
    </div>
  );
}
