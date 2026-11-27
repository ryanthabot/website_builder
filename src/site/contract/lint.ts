import postcss, { type AtRule, type Declaration } from 'postcss';
import type { SectionType } from '../spec/design';
import { ALPHA_STEPS, COLOUR_ROLES } from '../tokens/roles';
import { STYLE_TOKENS } from '../themes/tokens';

export interface LintError {
  line: number | undefined;
  message: string;
}

/** The one token of the base stylesheet that is not a style token: the smallest touch target. */
const LAYOUT_TOKENS = ['tap-min'];

/** The tokens that hold a font. A layout takes its fonts from these, and from nowhere else. */
const FONT_TOKENS = new Set(['font-display', 'font-body']);

/**
 * Every colour CSS can name with a word. `transparent` and `currentColor` are not here, because neither names a
 * colour of its own: the first lets what is behind show through, and the second is the colour of the text around it.
 *
 * After the colours that CSS Color 4 names come the system colours, which a browser names with a word and draws from
 * the desktop. None of them comes from the theme. The first 19 are the system colours of CSS Color 4, section 2.3.
 * The next 23 are the older ones that section keeps, which browsers still read. The last three are keywords of Blink
 * and WebKit: a browser reads each as a colour, although it starts with a hyphen. Every word is written in lower case,
 * because CSS reads a keyword without its case, and so does this check.
 */
export const NAMED_COLOURS = [
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black', 'blanchedalmond', 'blue',
  'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse', 'chocolate', 'coral', 'cornflowerblue', 'cornsilk',
  'crimson', 'cyan', 'darkblue', 'darkcyan', 'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki',
  'darkmagenta', 'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen',
  'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink', 'deepskyblue',
  'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen', 'fuchsia', 'gainsboro', 'ghostwhite',
  'gold', 'goldenrod', 'gray', 'green', 'greenyellow', 'grey', 'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory',
  'khaki', 'lavender', 'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral', 'lightcyan',
  'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey', 'lightpink', 'lightsalmon', 'lightseagreen',
  'lightskyblue', 'lightslategray', 'lightslategrey', 'lightsteelblue', 'lightyellow', 'lime', 'limegreen', 'linen',
  'magenta', 'maroon', 'mediumaquamarine', 'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen',
  'mediumslateblue', 'mediumspringgreen', 'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream',
  'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange', 'orangered', 'orchid',
  'palegoldenrod', 'palegreen', 'paleturquoise', 'palevioletred', 'papayawhip', 'peachpuff', 'peru', 'pink', 'plum',
  'powderblue', 'purple', 'rebeccapurple', 'red', 'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown',
  'seagreen', 'seashell', 'sienna', 'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow',
  'springgreen', 'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet', 'wheat', 'white',
  'whitesmoke', 'yellow', 'yellowgreen',
  // The system colours of CSS Color 4, section 2.3.
  'accentcolor', 'accentcolortext', 'activetext', 'buttonborder', 'buttonface', 'buttontext', 'canvas', 'canvastext',
  'field', 'fieldtext', 'graytext', 'highlight', 'highlighttext', 'linktext', 'mark', 'marktext', 'selecteditem',
  'selecteditemtext', 'visitedtext',
  // The older system colours, which browsers still read.
  'activeborder', 'activecaption', 'appworkspace', 'background', 'buttonhighlight', 'buttonshadow', 'captiontext',
  'inactiveborder', 'inactivecaption', 'inactivecaptiontext', 'infobackground', 'infotext', 'menu', 'menutext',
  'scrollbar', 'threeddarkshadow', 'threedface', 'threedhighlight', 'threedlightshadow', 'threedshadow', 'window',
  'windowframe', 'windowtext',
  // The keywords of Blink and WebKit.
  '-webkit-activelink', '-webkit-focus-ring-color', '-webkit-link',
] as const;
const NAMED = new Set<string>(NAMED_COLOURS);

/** The functions that make a colour out of numbers. `color-mix` is not one of them: it only mixes what it is given. */
const COLOUR_FUNCTIONS = new Set([
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'light-dark', 'device-cmyk',
]);

/** A keyword that sets no value of its own. */
const CSS_WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);

/**
 * The words that name the style of a line, as a border and an outline take them. `--border-style` holds one of them,
 * so a second one written beside it makes a value that no browser draws.
 */
const LINE_STYLES = new Set(['none', 'hidden', 'dotted', 'dashed', 'solid', 'double', 'groove', 'ridge', 'inset', 'outset']);

/** A value that takes the style of its line from the token. */
const TAKES_STYLE = /var\(\s*--border-style\b/i;

/**
 * What the `font` shorthand may hold besides a family: its style, its weight, its stretch and its size.
 * The system fonts are not here. Each of them sets the family to one of the system's own.
 */
const FONT_WORDS = new Set([
  'normal', 'italic', 'oblique', 'small-caps', 'bold', 'bolder', 'lighter',
  'ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'semi-expanded', 'expanded', 'extra-expanded', 'ultra-expanded',
  'xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large', 'smaller', 'larger',
]);

/**
 * The system fonts of the `font` shorthand. Each sets the size, the weight and the family to those of the system, so
 * each is refused as what it is and not as a family. The first six are of CSS itself. The seventh is of Blink and
 * WebKit, and it sets the three to those of a form control.
 */
const SYSTEM_FONTS = new Set(['caption', 'icon', 'menu', 'message-box', 'small-caption', 'status-bar', '-webkit-control']);

/** The maths that holds a size or a line height in `font`. Each of these names no family. */
const MATH = new Set(['calc', 'min', 'max', 'clamp']);

/**
 * The at-rules a layout writes, each read without its case: conditions on the width and on what a browser supports, and
 * an animation, with or without a prefix. Every other at-rule is refused by its name. `@media`, `@supports` and
 * `@container` pass without a prefix only: no browser ever wrote one with a prefix.
 */
const AT_RULES_ALLOWED = new Set(['media', 'supports', 'container', 'keyframes']);

/**
 * What the at-rules do that a stylesheet is most tempted to write. `stylesheet` is "a layout's stylesheet" for a
 * layout and "this stylesheet" for any other. Every other at-rule is refused without a reason of its own.
 */
const WHAT_IT_DOES: Record<string, (stylesheet: string) => string> = {
  import: () => 'brings in a stylesheet from another file, which may be on another server',
  'font-face': () => 'loads a font, and fonts belong to themes',
  namespace: (stylesheet) => `names an address, and ${stylesheet} holds none`,
};

/**
 * The properties whose value CSS reads as text. A quoted string is refused in every other property: this check takes
 * one out of a value before it reads the words, and CSS reads it as a file in `image()`, `image-set()` and `cross-fade()`.
 */
const TEXT_PROPERTIES = new Set(['content', 'grid', 'grid-area', 'grid-template', 'grid-template-areas']);

/** The property of a declaration as CSS reads a property, without its case: `FONT` is `font`. A variable is not read this way: its name keeps its case. */
const propertyOf = (decl: Declaration): string => decl.prop.toLowerCase();

/** Whether a declaration sets one of the two font tokens. A variable keeps its case, so `--Font-Display` is not one. */
const setsAFont = (decl: Declaration): boolean => decl.prop.startsWith('--') && FONT_TOKENS.has(decl.prop.slice(2));

/** Functions whose words are names, such as a counter, and not values. `url` is not here: a layout's stylesheet holds no address. */
const NAME_FUNCTIONS = new Set(['attr', 'counter', 'counters', 'string', 'env']);

/** One word of a value: a name or a number written as CSS writes it, and the function it sits in. */
type Word = { name: string; inside: string; isFunction: boolean };

const WITHOUT_COMMENT = /\/\*[\s\S]*?\*\//g;
const WITHOUT_TEXT = /"[^"]*"|'[^']*'/g;
const QUOTED = /"[^"]*"|'[^']*'/;
const WORDS = /[+-]?(?:\d+\.?\d*|\.\d+)[\w%.-]*|[a-z_-][\w-]*|#[0-9a-f]{3,8}|[(),/]|\S/gi;

/** Reads a value as its words. Comments, quoted text, numbers and punctuation are left out. */
function words(value: string): Word[] {
  const out: Word[] = [];
  const stack: string[] = [];
  const tokens = value.replace(WITHOUT_COMMENT, ' ').replace(WITHOUT_TEXT, ' ').match(WORDS) ?? [];
  let namesFunction = false;
  for (const [at, token] of tokens.entries()) {
    if (token === '(' && !namesFunction) stack.push('');
    if (token === ')') stack.pop();
    // A word starts with a letter, an underscore or "#", or with a hyphen and a letter: "-webkit-link" is a word. A
    // hyphen on its own is not one, as the minus of "calc(1rem - 2px)".
    if (/^[a-z_#]|^-?[a-z_]/i.test(token)) {
      const name = token.toLowerCase();
      const isFunction = tokens[at + 1] === '(';
      // A function is found by its own name. A word is found by the function it sits in.
      if (isFunction) stack.push(name);
      out.push({ name, inside: stack.at(isFunction ? -2 : -1) ?? '', isFunction });
    }
    namesFunction = tokens[at + 1] === '(' && /^[a-z_]/i.test(token);
  }
  return out;
}

/**
 * What a stylesheet is to the check. A layout's is read with the class its rules are written under, "s-faq-1". One
 * that is no layout's is read without a class, and `theme` says whether it is a theme's: only there may a font be set.
 */
type Sheet = { layout: true; root: string } | { layout: false; theme: boolean };

/**
 * Reads a stylesheet and refuses anything that is not a token. Two rules belong to a layout alone: every rule of its
 * stylesheet is written under its own root class, and it sets no variable but its own. A stylesheet that is no layout's
 * is held to every other rule here. `theme` says whether it is a theme's stylesheet, which alone may set a font.
 */
function lintSheet(css: string, whose: Sheet): LintError[] {
  const errors: LintError[] = [];
  const layout = whose.layout;
  // The class a layout's rules are written under: "s-faq-1". A stylesheet that is no layout's has none.
  const root = whose.layout ? whose.root : undefined;
  // Whether a theme's stylesheet is read: only there may a font family be named.
  const theme = !whose.layout && whose.theme;
  let sheet: postcss.Root;
  try {
    sheet = postcss.parse(css);
  } catch (error) {
    return [{ line: undefined, message: `The stylesheet cannot be read: ${(error as Error).message}` }];
  }

  // The variables the stylesheet sets itself, by name without the dashes: "--s-faq-1-gap: 4px" is kept as
  // "s-faq-1-gap". A layout sets its own only, whose name starts with "--s-faq-1-"; any other stylesheet sets what it
  // needs. Every value of a name is kept, because a stylesheet may set one in more than one rule, and a browser draws
  // the first.
  const own = new Map<string, string[]>();
  sheet.walkDecls(/^--/, (decl) => {
    if (layout && !decl.prop.startsWith(`--${root}-`)) return;
    own.set(decl.prop.slice(2), [...(own.get(decl.prop.slice(2)) ?? []), decl.value]);
  });
  const STYLE = new Set<string>(STYLE_TOKENS);
  const known = new Set<string>([...COLOUR_ROLES, ...STYLE, ...LAYOUT_TOKENS, ...own.keys()]);
  /**
   * The see-through steps of the roles, without their dashes: "ink-05" and "ink-15". A step is one of ALPHA_STEPS,
   * written with two digits as `alphaSteps()` names it. Any other name that starts like a role is an unknown token.
   */
  const STEPS = new Set(COLOUR_ROLES.flatMap((role) => ALPHA_STEPS.map((step) => `${role}-${String(step).padStart(2, '0')}`)));
  const lineOf = (node: { source?: { start?: { line: number } } }): number | undefined => node.source?.start?.line;

  // An at-rule is read without its case, as CSS reads it: "@IMPORT" is "@import". What an allowed one holds is read
  // below, like the rest: every declaration is read wherever it stands.
  sheet.walkAtRules((rule) => {
    const name = rule.name.toLowerCase();
    // A backslash spells what follows the name another way, such as "@media (min-width: \360 0px)". This check reads
    // none of it. The name itself is read by postcss, which reads no at-rule whose name holds a backslash.
    if (rule.params.includes('\\')) {
      errors.push({
        line: lineOf(rule),
        message: `The at-rule @${rule.name} is written with a backslash in what follows its name, which this check does not read. Write it as CSS names it.`,
      });
    }
    // A name of @keyframes is one for the whole page, whatever file writes it: the last rule of a name wins. So a
    // layout names each of its animations with its own prefix, as it names its variables, and no two share a name.
    // A stylesheet that is no layout's has no prefix of its own, and is not held for the name of its animations.
    if (layout && name.endsWith('keyframes') && !rule.params.trim().startsWith(`${root}-`)) {
      errors.push({
        line: lineOf(rule),
        message: `The animation "${rule.params.trim()}" is not named after the layout. A name of @keyframes is one for the whole page, whatever file writes it: start it with "${root}-", as "${root}-spin" does.`,
      });
    }
    if (AT_RULES_ALLOWED.has(name) || name.endsWith('-keyframes')) return;
    // The reason names the stylesheet it is about: "a layout's stylesheet" for a layout, and "this stylesheet" for any other.
    const does = WHAT_IT_DOES[name]?.(layout ? "a layout's stylesheet" : 'this stylesheet');
    const why = does
      ? `: @${name} ${does}`
      : '. This check knows what @media, @supports, @container and @keyframes do with the rules they hold, and of no other at-rule';
    errors.push({
      line: lineOf(rule),
      message: layout ? `A layout does not write @${name} in its stylesheet${why}.` : `This stylesheet does not write @${name}${why}.`,
    });
  });

  /**
   * Takes every `var()`, every `attr()` or every `env()` out of a value, from the outside in, and hands each one to
   * `found` with its first argument and, when it has one, what it falls back to. A call that is never closed is left
   * alone, as a browser leaves it. The first argument of `attr()` and of `env()` is a name and not a value, so it is
   * handed over as nothing.
   */
  const without = (name: 'var' | 'attr' | 'env', value: string, found: (first: string, fallback: string | undefined) => void): string => {
    const open = new RegExp(`\\b${name}\\(`, 'i').exec(value);
    if (!open) return value;
    const from = open.index;
    let depth = 0;
    let comma = -1;
    let end = -1;
    for (let at = from + open[0].length - 1; at < value.length; at++) {
      const char = value[at];
      if (char === '(') depth++;
      else if (char === ')') {
        depth--;
        if (depth === 0) {
          end = at;
          break;
        }
      } else if (char === ',' && depth === 1) comma = at;
    }
    if (end === -1) return value;
    const inside = value.slice(from + open[0].length, end);
    const cut = comma === -1 ? inside.length : comma - from - open[0].length;
    // A token is named without its dashes, as everywhere in this file: "--ink" is looked up as "ink".
    found(name === 'var' ? inside.slice(0, cut).trim().replace(/^--/, '') : '', comma === -1 ? undefined : inside.slice(cut + 1).trim());
    return without(name, `${value.slice(0, from)} ${value.slice(end + 1)}`, found);
  };

  /**
   * The first raw colour in a value whose `var()`, `attr()` and `env()` are taken out: a colour written as a number, or
   * one named with a word. In `font` and in `font-family` a word is not read as a colour: "menu" is a system font
   * there, which `readFont` refuses as one, and a system colour in any other property.
   */
  const rawColour = (value: string, aWordIsAColour = true): string | undefined => {
    for (const { name, inside, isFunction } of words(value)) {
      if (name.startsWith('#')) return name;
      if (isFunction && COLOUR_FUNCTIONS.has(name)) return `${name}()`;
      if (aWordIsAColour && !isFunction && !NAME_FUNCTIONS.has(inside) && NAMED.has(name)) return name;
    }
    return undefined;
  };

  /** Reads what a `var()`, an `attr()` or an `env()` falls back to, when it falls back to anything. */
  const readFallback = (decl: Declaration, fallback: string | undefined): void => {
    if (fallback !== undefined) readValue(decl, fallback);
  };

  /**
   * Reads a value for what this check cannot read, for a token that does not exist and for a raw colour: in the value,
   * in the value of a variable the stylesheet sets and in what each `var()`, each `attr()` and each `env()` falls back to.
   */
  const readValue = (decl: Declaration, value: string): void => {
    // A backslash spells a word another way, such as `\72 ed` for "red". Nothing after it is read.
    if (value.replace(WITHOUT_COMMENT, ' ').includes('\\')) {
      errors.push({
        line: lineOf(decl),
        message: `A backslash is not allowed in "${decl.prop}". This check reads a value word by word, and a backslash spells a word another way.`,
      });
      return;
    }
    // Where CSS reads a quoted string as text, this check reads it as text too: nothing inside it is read.
    const text = TEXT_PROPERTIES.has(propertyOf(decl)) ? value.replace(WITHOUT_TEXT, ' ') : value;
    // What `attr()` falls back to is read as what `var()` falls back to: "attr(data-tone type(<color>), red)" holds a raw colour.
    const noAttr = without('attr', text, (_name, fallback) => readFallback(decl, fallback));
    // What `env()` falls back to is read the same way: "env(x, red)" holds a raw colour.
    const noEnv = without('env', noAttr, (_name, fallback) => readFallback(decl, fallback));
    const rest = without('var', noEnv, (token, fallback) => {
      if (!known.has(token) && !STEPS.has(token)) {
        errors.push({ line: lineOf(decl), message: `An unknown token (--${token}) in "${decl.prop}".` });
      }
      readFallback(decl, fallback);
    });
    // --border-style is the style of the line itself. A line-style word written beside it makes "1px solid solid",
    // which no browser draws, and every word of that value is still a token or a word this check reads, so nothing
    // else here could see it (issue #71).
    const twice = TAKES_STYLE.test(decl.value) ? words(rest).find((word) => !word.isFunction && LINE_STYLES.has(word.name)) : undefined;
    if (twice) {
      errors.push({
        line: lineOf(decl),
        message: `"${decl.prop}" names the style of the line twice: var(--border-style) is that style, and "${twice.name}" is written beside it. A browser reads "1px solid solid" and draws no border. Write var(--border-w) var(--border-style) var(--line).`,
      });
    }
    // Inside an address this check would read nothing, so a colour could hide there.
    if (words(rest).some((word) => word.isFunction && word.name === 'url')) {
      errors.push({
        line: lineOf(decl),
        message: `A url() is not allowed in "${decl.prop}". ${layout ? "A layout's stylesheet" : 'This stylesheet'} holds no address: a file it linked would have no address that moves with a generated site.`,
      });
    }
    // In `font` and in `font-family` a word is a family or a word of the shorthand, and never a colour.
    const property = propertyOf(decl);
    const colour = rawColour(rest, property !== 'font' && property !== 'font-family');
    if (colour) {
      errors.push({ line: lineOf(decl), message: `A raw colour ("${colour}") is not allowed in "${decl.prop}". Use a token.` });
    }
  };

  /**
   * Reads `font` and `font-family`, whatever their case. A family is one of the two font tokens, or a variable the
   * stylesheet sets that holds one. In `font`, a style token, a number and the words of style, weight and size go
   * beside it.
   */
  const readFont = (decl: Declaration, value: string, depth: number): void => {
    // The shorthand is read without its case, as CSS reads a property: "FONT" is "font".
    const shorthand = propertyOf(decl) === 'font';
    const say = (what: string, kind = 'A hard-coded font'): void => {
      errors.push({
        line: lineOf(decl),
        message: `${kind} (${what}) is not allowed in "${decl.prop}". Use var(--font-display) or var(--font-body).`,
      });
    };
    const quoted = QUOTED.exec(value.replace(WITHOUT_COMMENT, ' '))?.[0];
    if (quoted) say(quoted);
    // What `env()` falls back to is read as a font, as what `var()` falls back to is.
    const noEnv = without('env', value, (_name, fallback) => {
      if (fallback !== undefined && depth < 8) readFont(decl, fallback, depth + 1);
    });
    const rest = without('var', noEnv, (token, fallback) => {
      if (fallback !== undefined && depth < 8) readFont(decl, fallback, depth + 1);
      if (FONT_TOKENS.has(token) || CSS_WIDE.has(token) || !known.has(token)) return;
      // In `font` a style token is the weight, the size or the line height. It names no family.
      if (shorthand && STYLE.has(token)) return;
      // Every value of the variable is read: it may be set in more than one rule, and a browser draws the first.
      const mine = own.get(token);
      if (mine === undefined || depth >= 8) say(`--${token}, which does not hold a font`);
      else for (const each of mine) readFont(decl, each, depth + 1);
    });
    for (const { name, isFunction } of words(rest)) {
      if (CSS_WIDE.has(name) || (shorthand && FONT_WORDS.has(name))) continue;
      // The maths holds the size or the line height, as "clamp(1rem, 2vw, 1.5rem)" does: it names no family.
      if (shorthand && isFunction && MATH.has(name)) continue;
      // A system font is refused as what it is: each of them sets the family to one of the system's own.
      const system = shorthand && SYSTEM_FONTS.has(name);
      say(system ? name : `"${name}"`, system ? 'A font of the system' : undefined);
    }
  };

  // Every declaration is read for a variable it may not set and for a quoted string, and every value is read, with the
  // value of a variable the stylesheet sets: a raw colour is one wherever it is written. A property is read without its
  // case, as CSS reads it, so under FONT a font is read as under font.
  sheet.walkDecls((decl) => {
    const property = propertyOf(decl);
    // A backslash spells a property another way, such as "\66 ont" for "font". This check reads none of it.
    if (decl.prop.includes('\\')) {
      errors.push({
        line: lineOf(decl),
        message: `The property "${decl.prop}" is written with a backslash, which this check does not read. Write the property as CSS names it.`,
      });
    }
    if (layout) {
      // A layout sets no variable but its own, whose name starts with "--s-faq-1-". A font of the theme, a colour role
      // or a style token set in a rule of the layout would be drawn inside that rule, and nowhere else.
      if (decl.prop.startsWith('--') && !decl.prop.startsWith(`--${root}-`)) {
        const font = FONT_TOKENS.has(decl.prop.slice(2));
        errors.push({
          line: lineOf(decl),
          message: font
            ? `A layout does not set ${decl.prop}: it is a font of the theme. Use var(${decl.prop}) where the layout needs it.`
            : `A layout does not set ${decl.prop}: a layout sets no variable but its own, and the ones it sets start with "--${root}-", as "--${root}-gap" does.`,
        });
      }
    } else if (!theme && setsAFont(decl)) {
      // A stylesheet that is no theme's does not set a font: a font is a theme's to choose.
      errors.push({
        line: lineOf(decl),
        message: `This stylesheet does not set ${decl.prop}: a font belongs to a theme. Set it in a theme's stylesheet, where a family may be named.`,
      });
    }
    // A quoted string is taken out of a value before its words are read, so nothing in it is read, and CSS reads one as
    // a file in image(), image-set() and cross-fade(). Where CSS reads it as text, it is allowed. A theme names its two
    // fonts in their definitions, and nowhere else: there, and only there, no quoted string is looked for.
    const quoted = theme && setsAFont(decl) ? undefined : QUOTED.exec(decl.value.replace(WITHOUT_COMMENT, ' '))?.[0];
    if (quoted && !TEXT_PROPERTIES.has(property)) {
      errors.push({
        line: lineOf(decl),
        message: `A quoted string (${quoted}) is not allowed in "${decl.prop}". This check takes a quoted string out of a value before it reads its words, and CSS reads one as a file in image(), image-set() and cross-fade(). It is allowed in content, in grid, in grid-area, in grid-template and in grid-template-areas, where CSS reads it as text.`,
      });
    }
    readValue(decl, decl.value);
    if (property === 'font' || property === 'font-family') readFont(decl, decl.value, 0);
  });

  /**
   * The layout's own class, and each class that starts with it, a hyphen and a letter: ".s-faq-1" and ".s-faq-1-inner".
   * After the number comes a letter and never a digit, so no class of layout 1 reads like a class of layout 11.
   * A stylesheet that is no layout's has no class of its own, and every class is allowed in it.
   */
  const ownClass = new RegExp(`^${root}(?:-[a-z][a-z0-9-]*)?$`);
  const otherLayout = /^s-[a-z]+-\d+/;

  sheet.walkRules((rule) => {
    const parent = rule.parent as AtRule | undefined;
    if (parent?.type === 'atrule' && parent.name.toLowerCase().endsWith('keyframes')) return;
    // A backslash spells a class another way, such as ".s-faq-\32 -x" for the class of another layout. This check reads none of it.
    if (rule.selector.includes('\\')) {
      errors.push({
        line: lineOf(rule),
        message: `The selector "${rule.selector}" is written with a backslash, which this check does not read. Write each class as it is named.`,
      });
      return;
    }
    if (!layout) return;
    for (const selector of rule.selectors) {
      const classes = [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!);
      // A class of another layout is refused even when the rule holds this layout's class too: a layout never styles another.
      const stranger = classes.find(
        (name) => !ownClass.test(name) && (otherLayout.test(name) || name.startsWith(`${root}-`)),
      );
      if (stranger) {
        const why = stranger.startsWith(`${root}`)
          ? 'does not follow the naming: after the number comes a hyphen and a letter'
          : 'belongs to another layout';
        errors.push({
          line: lineOf(rule),
          message: `The selector "${selector}" is outside its own root class .${root}: the class ".${stranger}" ${why}.`,
        });
      } else if (!classes.some((name) => ownClass.test(name))) {
        errors.push({ line: lineOf(rule), message: `The selector "${selector}" is outside its own root class .${root}.` });
      }
    }
  });

  return errors;
}

/** Reads a layout's stylesheet and refuses anything that is not a token under the layout's own root class. */
export function lintLayoutCss(css: string, type: SectionType, layout: number): LintError[] {
  return lintSheet(css, { layout: true, root: `s-${type}-${layout}` });
}

/**
 * Reads a stylesheet that is no layout's: the base, the shared parts, or a theme's. It is held to every rule a layout's
 * is held to but two, its own root class and its own variables. A stylesheet that is no theme's does not set the two
 * font tokens. In a theme's stylesheet, where `theme` is `true`, a font family may be named in their definitions and
 * nowhere else. The name of an animation is not held: a stylesheet that is no layout's has no prefix of its own.
 */
export function lintSheetCss(css: string, theme = false): LintError[] {
  return lintSheet(css, { layout: false, theme });
}
