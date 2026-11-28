import type { ComponentChildren } from 'preact';

/**
 * The canvas (issue #234): the site in a frame with a visible edge and a soft shadow, centred in the space the bar and
 * the toolbar leave, filling the height of that space and scrolling inside. The frame is as wide as the canvas at
 * "Desktop", 768px at "Tablet" and 390px at "Phone".
 *
 * Its edge is a ring drawn outside the frame (a box-shadow), so the frame is exactly as wide as it is set: a preview of
 * 390px is 390px wide. The children are the preview, and what floats over it (the bars of the sections).
 */
export function Canvas({ width = 'full', children }: { width?: number | 'full'; children?: ComponentChildren }) {
  return (
    <div class="b-canvas">
      <div class="b-frame-edge" style={width === 'full' ? undefined : { width: `${width}px` }}>
        {children}
      </div>
    </div>
  );
}
