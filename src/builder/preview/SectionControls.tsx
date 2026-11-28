import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { getLayout, layoutsOf } from '../../site/contract/catalog';
import { SECTION_NAMES } from '../../site/contract/section';
import type { SectionInstance } from '../../site/spec/design';
import { PreviewFrame, type PreviewFrameProps, type PreviewHandle } from '../../shared/preview/PreviewFrame';
import { design, designMessage, placeOf, saveFault, selectedSectionId } from '../state';
import { moveSection, removeSection, setLayout } from '../state/actions';
import { Icon, Sprite } from '../shell/Icon';

/**
 * The bars of the sections over the preview, and the preview itself in its canvas (issue #234).
 *
 * With a pointer that can hover, in a window that is not a phone's, each section has a bar: it floats inside the frame
 * over the top corner of its section, shows when the pointer is over the section or the bar or when the bar has the
 * focus, and pushes nothing. On a phone there is ONE bar, in the flow above the frame and never over it, for the
 * section nearest the top of the frame: it changes as the frame scrolls, and bars never stack and never cut across
 * text.
 *
 * A bar says which layout is showing and changes it, and moves or removes its section; the header and the footer can
 * only change their layout.
 */

/** The icons the bars draw, from the library's own set. The page holds each once, as a symbol. */
const CONTROL_ICONS = ['arrow-left', 'arrow-right', 'chevron-left', 'x'];

/** A bar is one touch target high, and its edge. */
export const BAR_HEIGHT = 46;
/** How far a floating bar stands inside the frame, from the top of the frame or of its section. */
export const BAR_INSET = 8;
/** Below this width a frame is drawn as on a phone, and a bar over it says the least. */
const NARROW = 600;
/** A phone, for the bars: a pointer that cannot hover, or a window narrower than the bar's short line. */
const ONE_BAR = '(hover: none), (max-width: 47.99rem)';

/** Where a section stands in the frame, as `PreviewHandle.sectionRects()` gives it: from the top of what the frame shows. */
export interface SectionRect {
  id: string;
  top: number;
  height: number;
  /** Whether the section sticks to the top of the frame, as a site's header does. */
  sticky?: boolean;
}

/**
 * Where a floating bar stands, in pixels from the top of the frame: over the top corner of its section, and never
 * outside the frame. Nothing for a section that is wholly out of the frame: its bar is kept out of view.
 */
export function barTop(rect: SectionRect, frameHeight: number): number | undefined {
  if (rect.top >= frameHeight || rect.top + rect.height <= 0) return undefined;
  return Math.min(Math.max(rect.top + BAR_INSET, BAR_INSET), Math.max(frameHeight - BAR_HEIGHT - BAR_INSET, BAR_INSET));
}

/**
 * The section nearest the top of the frame, for the one bar of a phone: the one whose top is nearest to it, whether it
 * stands above it or below it. Of two that are as near, the one that comes later in the page: a section brought to the
 * top of the frame stands as near as a header that sticks there.
 */
export function nearestSection(rects: SectionRect[]): string | undefined {
  // A section that sticks to the top of the frame, as a site's header does, and stands over the one below it is passed
  // over: the bar is for what the frame shows under it.
  // In the flow of a page no two sections overlap. A section that sticks to the top of the frame, as a site's header
  // does, stands over the one it scrolled past: it is passed over then, and the bar is for what the frame shows under it.
  const stuck = (one: SectionRect): boolean => one.sticky === true && rects.some((other) => other !== one && other.top < one.top + one.height - 1 && other.top + other.height > one.top + 1);
  let best: SectionRect | undefined;
  for (const rect of rects) {
    if (rect.height <= 0 || stuck(rect)) continue;
    if (!best || Math.abs(rect.top) <= Math.abs(best.top)) best = rect;
  }
  return best?.id;
}

/** Brings a section to the very top of the frame, at once: on a phone the one bar is the bar of the section that stands there. */
function bringToTop(win: Window | null | undefined, id: string): void {
  const element = win?.document.getElementById(id);
  if (win && element) win.scrollTo({ top: element.getBoundingClientRect().top + win.scrollY, behavior: 'instant' });
}

/** Whether the page shows one bar, as on a phone: a pointer that cannot hover, or a window that is not wider than the bar's short line. */
function useOneBar(): boolean {
  const ask = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(ONE_BAR).matches;
  const [one, setOne] = useState(ask);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(ONE_BAR);
    const changed = (): void => setOne(list.matches);
    changed();
    list.addEventListener('change', changed);
    return () => list.removeEventListener('change', changed);
  }, []);
  return one;
}

/** The bars of the sections, and the preview in its frame. The frame is drawn as wide as the device says, and every change reaches it at once. `oneBar` stands in for what the page asks of the pointer and the window, where a test in Node can ask nothing. */
export function SectionControls({ oneBar, ...props }: PreviewFrameProps & { oneBar?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const handle = useRef<PreviewHandle | undefined>(undefined);
  const listening = useRef(false);
  const watchers = useRef<{ changes?: MutationObserver; size?: ResizeObserver }>({});
  const [rects, setRects] = useState<SectionRect[]>([]);
  const [frameHeight, setFrameHeight] = useState(0);
  const [narrow, setNarrow] = useState(false);
  // Whether the frame has its document: until it has, nothing in it can be brought to its top.
  const [loaded, setLoaded] = useState(false);
  const [hovered, setHovered] = useState<string | undefined>(undefined);
  const one = oneBar ?? useOneBar();

  /** How high the frame is, where each section stands in it, and how wide it is. The bars stand in the frame's own box, from its top. */
  const measure = (): void => {
    const wrapper = wrap.current;
    const element = wrapper?.querySelector('iframe');
    if (!wrapper || !element) return;
    const inner = element.getBoundingClientRect();
    setFrameHeight(inner.height);
    const inFrame = handle.current?.sectionRects() ?? [];
    // Whether a section sticks to the top of the frame is read where it is drawn.
    const doc = element.contentDocument;
    setRects(inFrame.map((one) => ({ ...one, sticky: doc?.getElementById(one.id) ? getComputedStyle(doc.getElementById(one.id)!).position === 'sticky' : undefined })));
    setNarrow(inner.width < NARROW);
  };

  // The frame is brought up to date in an effect of its own after a change, so the bars are placed in the frame after that.
  useEffect(() => {
    let later = 0;
    const soon = requestAnimationFrame(() => {
      later = requestAnimationFrame(measure);
    });
    return () => {
      cancelAnimationFrame(soon);
      cancelAnimationFrame(later);
    };
  }, [props.design, props.content, props.examples, props.width]);

  // The frame itself is made wider or narrower, by the device or by the window, and its sections move with it. The
  // measure is made in the next frame: one made inside the observer's own notification moves what it observes, and
  // the browser reports "ResizeObserver loop completed with undelivered notifications" as an error.
  // The observer is let go in a layout effect, whose cleanup runs as the frame leaves the page and before the browser
  // draws again. The cleanup of a plain effect runs after that, and an observer still watching a frame taken out of
  // the page is told of it: one of its notifications can then not be delivered, and the browser reports the same error
  // (issue #226: one line each time the design step was left). The guard below holds that, should the order change.
  useLayoutEffect(() => {
    const element = wrap.current?.querySelector('iframe');
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (!element.isConnected) {
        observer.disconnect();
        return;
      }
      requestAnimationFrame(measure);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // A section the page chose is brought to the top of the frame, as a link to it would.
  useEffect(() => {
    const id = selectedSectionId.value;
    if (!id) return;
    let later = 0;
    const soon = requestAnimationFrame(() => {
      later = requestAnimationFrame(() => {
        bringToTop(wrap.current?.querySelector('iframe')?.contentWindow, id);
        measure();
      });
    });
    return () => {
      cancelAnimationFrame(soon);
      cancelAnimationFrame(later);
    };
  }, [selectedSectionId.value, loaded]);

  // The observers are let go as the frame leaves the page, before the browser draws again (as above).
  useLayoutEffect(() => () => {
    watchers.current.changes?.disconnect();
    watchers.current.size?.disconnect();
  }, []);

  /** Once the frame has its document: listen to it, and place the bars. Called again after the document is written again. */
  const ready = (next: PreviewHandle): void => {
    handle.current = next;
    const win = wrap.current?.querySelector('iframe')?.contentWindow;
    if (!win) return;
    // The listeners are on the window of the frame, which outlives a document written again.
    if (!listening.current) {
      listening.current = true;
      win.addEventListener('scroll', () => measure(), true);
      win.addEventListener('resize', () => measure());
      // A photo that arrives, or a font, moves what stands under it.
      win.addEventListener('load', () => measure(), true);
      const over = (event: Event): void => setHovered((event.target as Element | null)?.closest('[data-section]')?.id);
      const out = (event: PointerEvent): void => {
        if (!event.relatedTarget) setHovered(undefined);
      };
      win.addEventListener('pointerover', over, true);
      win.addEventListener('pointerout', out, true);
    }
    // What the frame's document does to itself, and its content growing or shrinking, moves a section.
    watchers.current.changes?.disconnect();
    watchers.current.size?.disconnect();
    const changes = new MutationObserver(() => measure());
    changes.observe(win.document, { childList: true, subtree: true });
    const frame = wrap.current?.querySelector('iframe');
    const size = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      // The frame has left the page: nothing is watched in it any more (as above).
      if (!frame?.isConnected) {
        size?.disconnect();
        changes.disconnect();
        return;
      }
      requestAnimationFrame(measure);
    });
    size?.observe(win.document.documentElement);
    watchers.current = { changes, size };
    measure();
    setLoaded(true);
    // The fonts of the site change the height of what is written in them, and nothing else says so.
    win.document.fonts?.ready.then(() => measure(), () => undefined);
  };

  const sections = props.design.sections;
  // Until a section has been found in the frame, a floating bar is kept out of view.
  const placeOfSection = (id: string): number | undefined => {
    const rect = rects.find((one) => one.id === id);
    return rect ? barTop(rect, frameHeight) : undefined;
  };
  /** The message at the bar of the section at `at`, when a save the server refused named that section (Task 3.6): what the page's own check says of the place, or one sentence. */
  const faultAt = (at: number): string | undefined => {
    const place = `sections.${at}`;
    const error = saveFault.value?.errors.find((one) => placeOf(one.path) === place);
    return error ? designMessage(error.path) : undefined;
  };
  /** The bar of the section at `at` of the page. */
  const barOf = (at: number, floating: boolean) => {
    const section = sections[at]!;
    return (
      <SectionBar
        key={section.id}
        section={section}
        at={at}
        count={sections.length}
        floating={floating}
        top={floating ? placeOfSection(section.id) : undefined}
        hovered={hovered === section.id}
        fault={faultAt(at)}
        onHover={setHovered}
      />
    );
  };
  // The one bar of a phone: the section nearest the top of the frame.
  const nearest = nearestSection(rects);
  const nearestAt = nearest ? sections.findIndex((section) => section.id === nearest) : -1;

  return (
    <div class={`b-preview b-canvas${narrow ? ' b-preview-narrow' : ''}`} ref={wrap}>
      <Sprite names={CONTROL_ICONS} />
      <div class="b-preview-stack" style={{ width: props.width === 'full' ? '100%' : `${props.width}px` }}>
        {one ? (nearestAt >= 0 ? barOf(nearestAt, false) : null) : null}
        <div class="b-frame-edge">
          <PreviewFrame {...props} onReady={ready} />
          {one ? null : sections.map((_section, at) => barOf(at, true))}
        </div>
      </div>
    </div>
  );
}

function SectionBar({ section, at, count, floating, top, hovered, fault, onHover }: {
  section: SectionInstance;
  /** Where the section stands in the page. */
  at: number;
  count: number;
  /** A bar that floats over the frame, or the one bar of a phone, which stands above the frame. */
  floating: boolean;
  /** Where a floating bar stands, from the top of the frame: nothing until the section is found in the frame. */
  top: number | undefined;
  hovered: boolean;
  /** The message of a refused save at this section, when its error named the section (Task 3.6). */
  fault: string | undefined;
  onHover(id: string | undefined): void;
}) {
  const layouts = layoutsOf(section.type);
  const total = layouts.length;
  const name = SECTION_NAMES[section.type];
  const layoutName = getLayout(section.type, section.layout)?.meta.name;
  const fixed = section.type === 'header' || section.type === 'footer';
  const faultId = `b-fault-sections-${at}`;
  /** One step through the layouts of the type, going round at each end. */
  const cycle = (step: number): void => {
    if (total === 0) return;
    const next = layouts[(layouts.indexOf(section.layout) + step + total) % total];
    if (next !== undefined) design.value = setLayout(design.value, section.id, next);
  };

  return (
    <div
      class={`b-sec${floating ? ' b-sec-float' : ' b-sec-one'}${hovered ? ' is-hover' : ''}${fault ? ' has-fault' : ''}`}
      role="group"
      aria-label={`${name} section`}
      data-section-id={section.id}
      // A message of a refused save stands in the bar: the bar says so to a reader, and can take the focus for the page to bring it there.
      data-fault={fault ? `sections.${at}` : undefined}
      aria-describedby={fault ? faultId : undefined}
      tabIndex={fault ? -1 : undefined}
      // With its unit: Preact writes a style as it is given, and a number is no length but zero.
      style={floating ? { top: `${top ?? -9999}px` } : undefined}
      onPointerEnter={floating ? () => onHover(section.id) : undefined}
      onPointerLeave={floating ? () => onHover(undefined) : undefined}
    >
      {/* The group is named after the section already, so the name is shown and not said twice. */}
      <span class="b-sec-title" aria-hidden="true">
        {name}
      </span>
      <p class="b-sec-status" role="status">
        Layout {section.layout} of {total}
        {layoutName ? <span class="b-sec-layout">: {layoutName}</span> : null}
      </p>
      {fault ? (
        <span class="b-sec-fault" id={faultId}>
          {fault}
        </span>
      ) : null}
      <button type="button" class="b-sec-btn" aria-label="Previous layout" disabled={total < 2} onClick={() => cycle(-1)}>
        <Icon name="arrow-left" />
      </button>
      <button type="button" class="b-sec-btn" aria-label="Next layout" disabled={total < 2} onClick={() => cycle(1)}>
        <Icon name="arrow-right" />
      </button>
      {fixed ? null : (
        <>
          <span class="b-sec-gap" aria-hidden="true" />
          <button type="button" class="b-sec-btn" aria-label="Move up" disabled={at === 1} onClick={() => (design.value = moveSection(design.value, section.id, 'up'))}>
            <Icon name="chevron-left" class="b-turn-up" />
          </button>
          <button
            type="button"
            class="b-sec-btn"
            aria-label="Move down"
            disabled={at === count - 2}
            onClick={() => (design.value = moveSection(design.value, section.id, 'down'))}
          >
            <Icon name="chevron-left" class="b-turn-down" />
          </button>
          <button type="button" class="b-sec-btn is-remove" aria-label="Remove section" onClick={() => (design.value = removeSection(design.value, section.id))}>
            <Icon name="x" />
          </button>
        </>
      )}
    </div>
  );
}
