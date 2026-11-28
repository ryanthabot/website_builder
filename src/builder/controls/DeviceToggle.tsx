import type { Device } from '../state';
import { device } from '../state';

/** The width of the frame for each device: the whole of what holds it, a tablet, or a phone. */
export const DEVICE_WIDTHS: Record<Device, number | 'full'> = { desktop: 'full', tablet: 768, phone: 390 };
const NAMES: Record<Device, string> = { desktop: 'Desktop', tablet: 'Tablet', phone: 'Phone' };

/** How wide the preview is drawn: as on a desk, a tablet or a phone. One of the three at a time. */
export function DeviceToggle() {
  return (
    <fieldset class="b-device">
      <legend>Preview width</legend>
      <div class="b-device-options">
        {(Object.keys(NAMES) as Device[]).map((one) => (
          <label key={one} class="b-device-option">
            <input type="radio" name="b-device" value={one} checked={device.value === one} onChange={() => (device.value = one)} />
            {NAMES[one]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
