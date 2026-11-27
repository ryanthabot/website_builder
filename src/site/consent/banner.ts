import { CONSENT_TOOLS, type ConsentTool } from './tools';

/** A tool that is switched on, with the owner's account or site ID. */
export interface ActiveTool extends ConsentTool {
  account: string;
}

export interface BannerOptions {
  /** The address of the Cookie policy page, relative to this page. Left out on that page itself. */
  policyUrl?: string;
  /** True on the Cookie policy page, where the banner stays open so the choice can be changed. */
  open?: boolean;
}

/** What the banner says. It is interface text. */
export const BANNER_TEXT = {
  title: 'Cookies on this website',
  sentence: (names: string[]): string => `This website would like to use ${list(names)} to count visits. Nothing is loaded until you say yes.`,
  accept: 'Accept',
  reject: 'Reject',
  policy: 'Cookie policy',
  accepted: 'You have accepted cookies.',
  rejected: 'You have rejected cookies. Nothing that counts visits is loaded.',
};

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
function list(names: string[]): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The cookie banner. It is hidden until the consent script opens it, unless `open` is set.
 * It has no heading, so it never disturbs the page's order of headings.
 * "Accept" and "Reject" differ in name only. The unit test of Task 1.16 fails if anything else differs.
 */
export function consentBanner(tools: ActiveTool[], { policyUrl, open = false }: BannerOptions = {}): string {
  const link = policyUrl ? ` <a href="${esc(policyUrl)}">${BANNER_TEXT.policy}</a>` : '';
  return [
    // When it is closed, "hidden" is the last attribute, so the unit test of Task 1.16 reads the closed banner by it.
    `<div class="ui-consent" data-consent${open ? ' data-consent-always' : ''} role="region" aria-label="${BANNER_TEXT.title}" data-accepted="${BANNER_TEXT.accepted}" data-rejected="${BANNER_TEXT.rejected}"${open ? '' : ' tabindex="-1" hidden'}>`,
    `  <p class="ui-consent-text">${BANNER_TEXT.sentence(tools.map((tool) => tool.name))}${link}</p>`,
    '  <p class="ui-consent-state" data-consent-state hidden></p>',
    '  <div class="ui-consent-actions">',
    `    <button type="button" class="ui-consent-accept" data-consent-accept>${BANNER_TEXT.accept}</button>`,
    `    <button type="button" class="ui-consent-reject" data-consent-reject>${BANNER_TEXT.reject}</button>`,
    '  </div>',
    '</div>',
  ].join('\n');
}

/** Each tool as a script the browser will not run. The consent script turns it into a real one after "Accept". */
export function heldScripts(tools: ActiveTool[]): string {
  return tools
    .map((tool) => {
      const known = CONSENT_TOOLS[tool.id];
      if (!known) throw new Error(`"${tool.id}" is not a tool this site can switch on.`);
      const attrs = Object.entries(known.script.attrs ?? {}).map(([name, value]) => ` ${name}="${esc(value.replace('{{id}}', tool.account))}"`).join('');
      return `<script type="text/plain" data-consent-tool="${tool.id}" src="${known.script.src}"${attrs}></script>`;
    })
    .join('\n');
}
