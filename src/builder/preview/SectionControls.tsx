import { useEffect, useRef, useState } from 'preact/hooks';
import { iconSymbols } from '../../site/icons';
import { Icon } from '../../site/parts';
import { getLayout, layoutsOf } from '../../site/contract/catalog';
import { SECTION_NAMES } from '../../site/contract/section';
import type { SectionInstance } from '../../site/spec/design';
import { PreviewFrame, type PreviewFrameProps, type PreviewHandle } from '../../shared/preview/PreviewFrame';
import { design, designMessage, placeOf, saveFault, selectedSectionId } from '../state';
import { moveSection, removeSection, setLayout } from '../state/actions';

/** The icons the bars draw, from the library's own set. The page holds each once, as a symbol. */
const CONTROL_ICONS = ['arrow-left', 'arrow-right', 'chevron-left', 'x'];

/** A bar is one touch target high, and the bars are set a little apart. */
export const BAR_STEP = 48;
/** Below this width a frame is drawn as on a phone, and its bars are always in view. */
const NARROW = 600;
/** A pointer that cannot hover, as on a tablet held across: nothing can show a bar, so the bars are always in view. */
const NO_HOVER = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;

/** Where a section stands in the frame, as `PreviewHandle.sectionRects()` gives it: from the top of what the frame shows. */
export interface SectionRect {
  id: string;
  top: number;
  height: number;
}

/**
 * Where each bar stands, in pixels from the top of the frame's box, one for each section in the order of the page.
 * On a wide preview a bar is over its section; on a narrow one, under it. A bar never leaves the frame: a section out
 * of view above has its bar at the top edge, one out of view below at the bottom edge, each behind the last. And no
 * bar covers the one before it. When there are more bars than the frame is high, the first go above the frame.
 */
export function barTops(rects: SectionRect[], frameHeight: number, narrow: boolean): number[] {
  const last = Math.max(frameHeight - BAR_STEP, 0);
  const clamp = (top: number): number => Math.min(Math.max(top, 0), last);
  const asked = rects.map((rect): number => {
    if (rect.top + rect.height <= 0 || (!narrow && rect.top < 0)) return 0;
    if (rect.top >= frameHeight) return last;
    return clamp(narrow ? rect.top + rect.height : rect.top);
  });
  // From the top: a bar never stands over the one before it.
  const placed: number[] = [];
  asked.forEach((top, at) => placed.push(Math.max(top, at === 0 ? 0 : placed[at - 1]! + BAR_STEP)));
  // From the bottom, when the last bar was pushed out of the frame.
  if ((placed.at(-1) ?? 0) > last) {
    for (let at = placed.length - 1; at >= 0; at--) placed[at] = Math.min(placed[at]!, at === placed.length - 1 ? last : placed[at + 1]! - BAR_STEP);
  }
  return placed;
}

/**
 * One bar over each section of the preview, from where the frame says its sections stand. The bars say which layout
 * is showing and change it, and move or remove their section; the header and the footer can only change their layout.
 * On a wide preview a bar shows when the pointer is over its section or the bar, and when the bar has the focus. On a
 * phone, or when the frame is narrower than 600px, the bars are always in view, under their section.
 */
export function SectionControls(props: PreviewFrameProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const handle = useRef<PreviewHandle | undefined>(undefined);
  const listening = useRef(false);
  const watchers = useRef<{ changes?: MutationObserver; size?: ResizeObserver }>({});
  const [rects, setRects] = useState<SectionRect[]>([]);
  const [frame, setFrame] = useState({ left: 0, width: 0, height: 0 });
  const [narrow, setNarrow] = useState(false);
  const [hovered, setHovered] = useState<string | undefined>(undefined);

  /** Where the frame stands in its wrapper, where each section stands in the frame, and how wide the frame is. */
  const measure = (): void => {
    const wrapper = wrap.current;
    const element = wrapper?.querySelector('iframe');
    if (!wrapper || !element) return;
    const outer = wrapper.getBoundingClientRect();
    const inner = element.getBoundingClientRect();
    setFrame({ left: inner.left - outer.left, width: inner.width, height: inner.height });
    setRects(handle.current?.sectionRects() ?? []);
    setNarrow(inner.width < NARROW || NO_HOVER);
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
  useEffect(() => {
    const element = wrap.current?.querySelector('iframe');
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => requestAnimationFrame(measure));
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
        handle.current?.scrollTo(id);
        measure();
      });
    });
    return () => {
      cancelAnimationFrame(soon);
      cancelAnimationFrame(later);
    };
  }, [selectedSectionId.value]);

  useEffect(() => () => {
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
    const size = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => requestAnimationFrame(measure));
    size?.observe(win.document.documentElement);
    watchers.current = { changes, size };
    measure();
  };

  const sections = props.design.sections;
  const tops = barTops(rects, frame.height, narrow);
  // Until a section has been found in the frame, its bar is kept out of view.
  const topOf = (id: string): number | undefined => {
    const at = rects.findIndex((rect) => rect.id === id);
    return at === -1 ? undefined : tops[at];
  };
  /** The message at the bar of the section at `at`, when a save the server refused named that section (Task 3.6): what the page's own check says of the place, or one sentence. */
  const faultAt = (at: number): string | undefined => {
    const place = `sections.${at}`;
    const error = saveFault.value?.errors.find((one) => placeOf(one.path) === place);
    return error ? designMessage(error.path) : undefined;
  };

  return (
    <div class={`b-preview${narrow ? ' b-preview-narrow' : ''}`} ref={wrap}>
      <svg class="b-sprite" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: iconSymbols(CONTROL_ICONS) }} />
      {sections.map((section, at) => (
        <SectionBar
          key={section.id}
          section={section}
          at={at}
          count={sections.length}
          top={topOf(section.id)}
          frame={frame}
          hovered={hovered === section.id}
          fault={faultAt(at)}
          onHover={setHovered}
        />
      ))}
      <PreviewFrame {...props} onReady={ready} />
    </div>
  );
}

function SectionBar({ section, at, count, top, frame, hovered, fault, onHover }: {
  section: SectionInstance;
  /** Where the section stands in the page. */
  at: number;
  count: number;
  top: number | undefined;
  frame: { left: number; width: number };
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
      class={`b-sec${hovered ? ' is-hover' : ''}${fault ? ' has-fault' : ''}`}
      role="group"
      aria-label={`${name} section`}
      data-section-id={section.id}
      // A message of a refused save stands in the bar: the bar says so to a reader, and can take the focus for the page to bring it there.
      data-fault={fault ? `sections.${at}` : undefined}
      aria-describedby={fault ? faultId : undefined}
      tabIndex={fault ? -1 : undefined}
      // With its unit: Preact writes a style as it is given, and a number is no length but zero.
      style={{ top: `${top ?? -9999}px`, left: `${frame.left}px`, width: `${frame.width}px` }}
      onPointerEnter={() => onHover(section.id)}
      onPointerLeave={() => onHover(undefined)}
    >
      <p class="b-sec-status" role="status">
        Layout {section.layout} of {total}
        {layoutName ? <span class="b-sec-name">: {layoutName}</span> : null}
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
          <button type="button" class="b-sec-btn" aria-label="Remove section" onClick={() => (design.value = removeSection(design.value, section.id))}>
            <Icon name="x" />
          </button>
        </>
      )}
    </div>
  );
}
