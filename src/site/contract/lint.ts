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
] as const;
const NAMED = new Set<string>(NAMED_COLOURS);

/** The functions that make a colour out of numbers. `color-mix` is not one of them: it only mixes what it is given. */
const COLOUR_FUNCTIONS = new Set([
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'light-dark', 'device-cmyk',
]);

/** A keyword that sets no value of its own. */
const CSS_WIDE = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);

/**
 * What the `font` shorthand may hold besides a family: its style, its weight, its stretch and its size.
 * The system fonts are not here. Each of them sets the family to one of the system's own.
 */
const FONT_WORDS = new Set([
  'normal', 'italic', 'oblique', 'small-caps', 'bold', 'bolder', 'lighter',
  'ultra-condensed', 'extra-condensed', 'condensed', 'semi-condensed', 'semi-expanded', 'expanded', 'extra-expanded', 'ultra-expanded',
  'xx-small', 'x-small', 'small', 'medium', 'large', 'x-large', 'xx-large', 'xxx-large', 'smaller', 'larger',
]);

/** The six system fonts of the `font` shorthand. Each sets the size, the weight and the family to those of the system. */
const SYSTEM_FONTS = new Set(['caption', 'icon', 'menu', 'message-box', 'small-caption', 'status-bar']);

/**
 * The at-rules a layout writes, each read without its case: conditions on the width and on what a browser supports, and
 * an animation, with or without a prefix. Every other at-rule is refused by its name.
 */
const AT_RULES_ALLOWED = new Set(['media', 'supports', 'container', 'keyframes']);

/** What the at-rules do that a layout is most tempted to write. Every other at-rule is refused without a reason of its own. */
const WHAT_IT_DOES: Record<string, string> = {
  import: 'brings in a stylesheet from another file, which may be on another server',
  'font-face': 'loads a font, and fonts belong to themes',
  namespace: "names an address, and a layout's stylesheet holds none",
};

/**
 * The properties whose value CSS reads as text. A quoted string is refused in every other property: this check takes
 * one out of a value before it reads the words, and CSS reads it as a file in `image()`, `image-set()` and `cross-fade()`.
 */
const TEXT_PROPERTIES = new Set(['content', 'grid', 'grid-area', 'grid-template', 'grid-template-areas']);

/** The property of a declaration as CSS reads a property, without its case: `FONT` is `font`. A variable is not read this way: its name keeps its case. */
const propertyOf = (decl: Declaration): string => decl.prop.toLowerCase();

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
    if (/^[a-z_#]/i.test(token)) {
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

/** Reads a layout's stylesheet and refuses anything that is not a token under the layout's own root class. */
export function lintLayoutCss(css: string, type: SectionType, layout: number): LintError[] {
  const errors: LintError[] = [];
  const root = `s-${type}-${layout}`;
  let sheet: postcss.Root;
  try {
    sheet = postcss.parse(css);
  } catch (error) {
    return [{ line: undefined, message: `The stylesheet cannot be read: ${(error as Error).message}` }];
  }

  // The layout's own variables, by name without the dashes: "--s-faq-1-gap: 4px" is kept as "s-faq-1-gap".
  const own = new Map<string, string>();
  sheet.walkDecls(/^--/, (decl) => {
    if (decl.prop.startsWith(`--${root}-`)) own.set(decl.prop.slice(2), decl.value);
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
    if (AT_RULES_ALLOWED.has(name) || name.endsWith('-keyframes')) return;
    const does = WHAT_IT_DOES[name];
    errors.push({
      line: lineOf(rule),
      message: does
        ? `A layout does not write @${name} in its stylesheet: @${name} ${does}.`
        : `A layout does not write @${name} in its stylesheet. This check knows what @media, @supports, @container and @keyframes do with the rules they hold, and of no other at-rule.`,
    });
  });

  /**
   * Takes every `var()`, or every `attr()`, out of a value, from the outside in, and hands each one to `found` with its
   * first argument and, when it has one, what it falls back to. A call that is never closed is left alone, as a browser
   * leaves it. The first argument of `attr()` is a name and not a value, so it is handed over as nothing.
   */
  const without = (name: 'var' | 'attr', value: string, found: (first: string, fallback: string | undefined) => void): string => {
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

  /** The first raw colour in a value whose `var()` and `attr()` are taken out: a colour written as a number, or one named with a word. */
  const rawColour = (value: string): string | undefined => {
    for (const { name, inside, isFunction } of words(value)) {
      if (name.startsWith('#')) return name;
      if (isFunction && COLOUR_FUNCTIONS.has(name)) return `${name}()`;
      if (!isFunction && !NAME_FUNCTIONS.has(inside) && NAMED.has(name)) return name;
    }
    return undefined;
  };

  /** Reads what a `var()` or an `attr()` falls back to, when it falls back to anything. */
  const readFallback = (decl: Declaration, fallback: string | undefined): void => {
    if (fallback !== undefined) readValue(decl, fallback);
  };

  /**
   * Reads a value for what this check cannot read, for a token that does not exist and for a raw colour: in the value,
   * in the value of a variable the layout sets and in what each `var()` and each `attr()` falls back to.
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
    const rest = without('var', noAttr, (token, fallback) => {
      if (!known.has(token) && !STEPS.has(token)) {
        errors.push({ line: lineOf(decl), message: `An unknown token (--${token}) in "${decl.prop}".` });
      }
      readFallback(decl, fallback);
    });
    // Inside an address this check would read nothing, so a colour could hide there.
    if (words(rest).some((word) => word.isFunction && word.name === 'url')) {
      errors.push({
        line: lineOf(decl),
        message: `A url() is not allowed in "${decl.prop}". A layout's stylesheet holds no address: a file it linked would have no address that moves with a generated site.`,
      });
    }
    const colour = rawColour(rest);
    if (colour) {
      errors.push({ line: lineOf(decl), message: `A raw colour ("${colour}") is not allowed in "${decl.prop}". Use a token.` });
    }
  };

  /**
   * Reads `font` and `font-family`, whatever their case. A family is one of the two font tokens, or a variable of the
   * layout that holds one. In `font`, a style token, a number and the words of style, weight and size go beside it.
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
    const rest = without('var', value, (token, fallback) => {
      if (fallback !== undefined && depth < 8) readFont(decl, fallback, depth + 1);
      if (FONT_TOKENS.has(token) || CSS_WIDE.has(token) || !known.has(token)) return;
      // In `font` a style token is the weight, the size or the line height. It names no family.
      if (shorthand && STYLE.has(token)) return;
      const mine = own.get(token);
      if (mine !== undefined && depth < 8) readFont(decl, mine, depth + 1);
      else say(`--${token}, which does not hold a font`);
    });
    for (const { name } of words(rest)) {
      if (CSS_WIDE.has(name) || (shorthand && FONT_WORDS.has(name))) continue;
      // A system font is refused as what it is: each of them sets the family to one of the system's own.
      const system = shorthand && SYSTEM_FONTS.has(name);
      say(system ? name : `"${name}"`, system ? 'A font of the system' : undefined);
    }
  };

  // Every declaration is read for a variable that is not the layout's own and for a quoted string, and every value is
  // read, with the value of a variable the layout sets: a raw colour is one wherever it is written. A property is read
  // without its case, as CSS reads it, so under FONT a font is read as under font.
  sheet.walkDecls((decl) => {
    const property = propertyOf(decl);
    // A layout sets no variable but its own, whose name starts with "--s-faq-1-". A font of the theme, a colour role or
    // a style token set in a rule of the layout would be drawn inside that rule, and nowhere else.
    if (decl.prop.startsWith('--') && !decl.prop.startsWith(`--${root}-`)) {
      const font = FONT_TOKENS.has(decl.prop.slice(2));
      errors.push({
        line: lineOf(decl),
        message: font
          ? `A layout does not set ${decl.prop}: it is a font of the theme. Use var(${decl.prop}) where the layout needs it.`
          : `A layout does not set ${decl.prop}: a layout sets no variable but its own, and the ones it sets start with "--${root}-", as "--${root}-gap" does.`,
      });
    }
    // A quoted string is taken out of a value before its words are read, so nothing in it is read, and CSS reads one as
    // a file in image(), image-set() and cross-fade(). Where CSS reads it as text, it is allowed.
    const quoted = QUOTED.exec(decl.value.replace(WITHOUT_COMMENT, ' '))?.[0];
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
