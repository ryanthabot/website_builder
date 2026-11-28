import type { Device } from '../state';
import { device } from '../state';

/** The width of the frame for each device: the whole of what holds it, a tablet, or a phone. */
export const DEVICE_WIDTHS: Record<Device, number | 'full'> = { desktop: 'full', tablet: 768, phone: 390 };
const NAMES: Record<Device, string> = { desktop: 'Desktop', tablet: 'Tablet', phone: 'Phone' };

/**
 * How wide the preview is drawn: as on a desk, a tablet or a phone. One of the three at a time, in one segmented
 * control whose label stands inside the group (issue #234). Each radio covers its whole segment, so the segment is the
 * target; the group is named for a reader of the page, and each radio by the label that holds it.
 */
export function DeviceToggle() {
  return (
    <div class="b-seg" role="radiogroup" aria-labelledby="b-width-label">
      <span class="b-seg-label" id="b-width-label">
        Preview width
      </span>
      {(Object.keys(NAMES) as Device[]).map((one) => (
        <label key={one} class="b-seg-option">
          <input type="radio" name="b-device" value={one} checked={device.value === one} onChange={() => (device.value = one)} />
          {NAMES[one]}
        </label>
      ))}
    </div>
  );
}
