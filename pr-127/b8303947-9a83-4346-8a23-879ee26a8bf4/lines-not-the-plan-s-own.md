## src/site/contract/catalog.ts (42 lines)

Lines of the file that main's block does not have, or has in another place or another way: 0, on lines none.
Lines of main's block that the file does not have as they are: 0, on lines none.


## src/site/contract/lint.ts (459 lines)

Lines of the file that main's block does not have, or has in another place or another way: 169, on lines 20 to 25, 46 to 56, 78 to 83, 85 to 87, 90 to 91, 95 to 102, 114 to 116, 137 to 139, 151 to 162, 164 to 168, 176 to 180, 182 to 183, 198 to 214, 216 to 220, 223, 228 to 231, 233, 259 to 264, 268, 273, 280, 295 to 297, 307, 310 to 312, 319 to 321, 334 to 335, 337 to 339, 343, 345 to 346, 348, 350 to 351, 358 to 360, 363 to 364, 367, 370 to 388, 390 to 392, 406, 422, 445 to 459.
Lines of main's block that the file does not have as they are: 49, on lines 61 to 62, 66, 70 to 74, 106, 118 to 119, 121, 129 to 130, 132, 148, 151 to 153, 158 to 160, 162, 188 to 189, 193, 198, 205, 220, 230, 233, 240 to 241, 254, 260 to 261, 263, 271 to 273, 276 to 279, 282 to 284, 288 to 289.

- main's line 61: /** The six system fonts of the `font` shorthand. Each sets the size, the weight and the family to those of the system. */
- main's line 62: const SYSTEM_FONTS = new Set(['caption', 'icon', 'menu', 'message-box', 'small-caption', 'status-bar']);
- main's line 66:  * an animation, with or without a prefix. Every other at-rule is refused by its name.
- main's line 70: /** What the at-rules do that a layout is most tempted to write. Every other at-rule is refused without a reason of its own. */
- main's line 71: const WHAT_IT_DOES: Record<string, string> = {
- main's line 72:   import: 'brings in a stylesheet from another file, which may be on another server',
- main's line 73:   'font-face': 'loads a font, and fonts belong to themes',
- main's line 74:   namespace: "names an address, and a layout's stylesheet holds none",
- main's line 106:     if (/^[a-z_#]/i.test(token)) {
- main's line 118: /** Reads a layout's stylesheet and refuses anything that is not a token under the layout's own root class. */
- main's line 119: export function lintLayoutCss(css: string, type: SectionType, layout: number): LintError[] {
- main's line 121:   const root = `s-${type}-${layout}`;
- main's line 129:   // The layout's own variables, by name without the dashes: "--s-faq-1-gap: 4px" is kept as "s-faq-1-gap".
- main's line 130:   const own = new Map<string, string>();
- main's line 132:     if (decl.prop.startsWith(`--${root}-`)) own.set(decl.prop.slice(2), decl.value);
- main's line 148:     const does = WHAT_IT_DOES[name];
- main's line 151:       message: does
- main's line 152:         ? `A layout does not write @${name} in its stylesheet: @${name} ${does}.`
- main's line 153:         : `A layout does not write @${name} in its stylesheet. This check knows what @media, @supports, @container and @keyframes do with the rules they hold, and of no other at-rule.`,
- main's line 158:    * Takes every `var()`, or every `attr()`, out of a value, from the outside in, and hands each one to `found` with its
- main's line 159:    * first argument and, when it has one, what it falls back to. A call that is never closed is left alone, as a browser
- main's line 160:    * leaves it. The first argument of `attr()` is a name and not a value, so it is handed over as nothing.
- main's line 162:   const without = (name: 'var' | 'attr', value: string, found: (first: string, fallback: string | undefined) => void): string => {
- main's line 188:   /** The first raw colour in a value whose `var()` and `attr()` are taken out: a colour written as a number, or one named with a word. */
- main's line 189:   const rawColour = (value: string): string | undefined => {
- main's line 193:       if (!isFunction && !NAME_FUNCTIONS.has(inside) && NAMED.has(name)) return name;
- main's line 198:   /** Reads what a `var()` or an `attr()` falls back to, when it falls back to anything. */
- main's line 205:    * in the value of a variable the layout sets and in what each `var()` and each `attr()` falls back to.
- main's line 220:     const rest = without('var', noAttr, (token, fallback) => {
- main's line 230:         message: `A url() is not allowed in "${decl.prop}". A layout's stylesheet holds no address: a file it linked would have no address that moves with a generated site.`,
- main's line 233:     const colour = rawColour(rest);
- main's line 240:    * Reads `font` and `font-family`, whatever their case. A family is one of the two font tokens, or a variable of the
- main's line 241:    * layout that holds one. In `font`, a style token, a number and the words of style, weight and size go beside it.
- main's line 254:     const rest = without('var', value, (token, fallback) => {
- main's line 260:       if (mine !== undefined && depth < 8) readFont(decl, mine, depth + 1);
- main's line 261:       else say(`--${token}, which does not hold a font`);
- main's line 263:     for (const { name } of words(rest)) {
- main's line 271:   // Every declaration is read for a variable that is not the layout's own and for a quoted string, and every value is
- main's line 272:   // read, with the value of a variable the layout sets: a raw colour is one wherever it is written. A property is read
- main's line 273:   // without its case, as CSS reads it, so under FONT a font is read as under font.
- main's line 276:     // A layout sets no variable but its own, whose name starts with "--s-faq-1-". A font of the theme, a colour role or
- main's line 277:     // a style token set in a rule of the layout would be drawn inside that rule, and nowhere else.
- main's line 278:     if (decl.prop.startsWith('--') && !decl.prop.startsWith(`--${root}-`)) {
- main's line 279:       const font = FONT_TOKENS.has(decl.prop.slice(2));
- main's line 282:         message: font
- main's line 283:           ? `A layout does not set ${decl.prop}: it is a font of the theme. Use var(${decl.prop}) where the layout needs it.`
- main's line 284:           : `A layout does not set ${decl.prop}: a layout sets no variable but its own, and the ones it sets start with "--${root}-", as "--${root}-gap" does.`,
- main's line 288:     // a file in image(), image-set() and cross-fade(). Where CSS reads it as text, it is allowed.
- main's line 289:     const quoted = QUOTED.exec(decl.value.replace(WITHOUT_COMMENT, ' '))?.[0];
+ line 20:  *
+ line 21:  * After the colours that CSS Color 4 names come the system colours, which a browser names with a word and draws from
+ line 22:  * the desktop. None of them comes from the theme. The first 19 are the system colours of CSS Color 4, section 2.3.
+ line 23:  * The next 23 are the older ones that section keeps, which browsers still read. The last three are keywords of Blink
+ line 24:  * and WebKit: a browser reads each as a colour, although it starts with a hyphen. Every word is written in lower case,
+ line 25:  * because CSS reads a keyword without its case, and so does this check.
+ line 46:   // The system colours of CSS Color 4, section 2.3.
+ line 47:   'accentcolor', 'accentcolortext', 'activetext', 'buttonborder', 'buttonface', 'buttontext', 'canvas', 'canvastext',
+ line 48:   'field', 'fieldtext', 'graytext', 'highlight', 'highlighttext', 'linktext', 'mark', 'marktext', 'selecteditem',
+ line 49:   'selecteditemtext', 'visitedtext',
+ line 50:   // The older system colours, which browsers still read.
+ line 51:   'activeborder', 'activecaption', 'appworkspace', 'background', 'buttonhighlight', 'buttonshadow', 'captiontext',
+ line 52:   'inactiveborder', 'inactivecaption', 'inactivecaptiontext', 'infobackground', 'infotext', 'menu', 'menutext',
+ line 53:   'scrollbar', 'threeddarkshadow', 'threedface', 'threedhighlight', 'threedlightshadow', 'threedshadow', 'window',
+ line 54:   'windowframe', 'windowtext',
+ line 55:   // The keywords of Blink and WebKit.
+ line 56:   '-webkit-activelink', '-webkit-focus-ring-color', '-webkit-link',
+ line 78: /**
+ line 79:  * The system fonts of the `font` shorthand. Each sets the size, the weight and the family to those of the system, so
+ line 80:  * each is refused as what it is and not as a family. The first six are of CSS itself. The seventh is of Blink and
+ line 81:  * WebKit, and it sets the three to those of a form control.
+ line 82:  */
+ line 83: const SYSTEM_FONTS = new Set(['caption', 'icon', 'menu', 'message-box', 'small-caption', 'status-bar', '-webkit-control']);
+ line 85: /** The maths that holds a size or a line height in `font`. Each of these names no family. */
+ line 86: const MATH = new Set(['calc', 'min', 'max', 'clamp']);
+ line 87: 
+ line 90:  * an animation, with or without a prefix. Every other at-rule is refused by its name. `@media`, `@supports` and
+ line 91:  * `@container` pass without a prefix only: no browser ever wrote one with a prefix.
+ line 95: /**
+ line 96:  * What the at-rules do that a stylesheet is most tempted to write. `stylesheet` is "a layout's stylesheet" for a
+ line 97:  * layout and "this stylesheet" for any other. Every other at-rule is refused without a reason of its own.
+ line 98:  */
+ line 99: const WHAT_IT_DOES: Record<string, (stylesheet: string) => string> = {
+ line 100:   import: () => 'brings in a stylesheet from another file, which may be on another server',
+ line 101:   'font-face': () => 'loads a font, and fonts belong to themes',
+ line 102:   namespace: (stylesheet) => `names an address, and ${stylesheet} holds none`,
+ line 114: /** Whether a declaration sets one of the two font tokens. A variable keeps its case, so `--Font-Display` is not one. */
+ line 115: const setsAFont = (decl: Declaration): boolean => decl.prop.startsWith('--') && FONT_TOKENS.has(decl.prop.slice(2));
+ line 116: 
+ line 137:     // A word starts with a letter, an underscore or "#", or with a hyphen and a letter: "-webkit-link" is a word. A
+ line 138:     // hyphen on its own is not one, as the minus of "calc(1rem - 2px)".
+ line 139:     if (/^[a-z_#]|^-?[a-z_]/i.test(token)) {
+ line 151: /**
+ line 152:  * What a stylesheet is to the check. A layout's is read with the class its rules are written under, "s-faq-1". One
+ line 153:  * that is no layout's is read without a class, and `theme` says whether it is a theme's: only there may a font be set.
+ line 154:  */
+ line 155: type Sheet = { layout: true; root: string } | { layout: false; theme: boolean };
+ line 156: 
+ line 157: /**
+ line 158:  * Reads a stylesheet and refuses anything that is not a token. Two rules belong to a layout alone: every rule of its
+ line 159:  * stylesheet is written under its own root class, and it sets no variable but its own. A stylesheet that is no layout's
+ line 160:  * is held to every other rule here. `theme` says whether it is a theme's stylesheet, which alone may set a font.
+ line 161:  */
+ line 162: function lintSheet(css: string, whose: Sheet): LintError[] {
+ line 164:   const layout = whose.layout;
+ line 165:   // The class a layout's rules are written under: "s-faq-1". A stylesheet that is no layout's has none.
+ line 166:   const root = whose.layout ? whose.root : undefined;
+ line 167:   // Whether a theme's stylesheet is read: only there may a font family be named.
+ line 168:   const theme = !whose.layout && whose.theme;
+ line 176:   // The variables the stylesheet sets itself, by name without the dashes: "--s-faq-1-gap: 4px" is kept as
+ line 177:   // "s-faq-1-gap". A layout sets its own only, whose name starts with "--s-faq-1-"; any other stylesheet sets what it
+ line 178:   // needs. Every value of a name is kept, because a stylesheet may set one in more than one rule, and a browser draws
+ line 179:   // the first.
+ line 180:   const own = new Map<string, string[]>();
+ line 182:     if (layout && !decl.prop.startsWith(`--${root}-`)) return;
+ line 183:     own.set(decl.prop.slice(2), [...(own.get(decl.prop.slice(2)) ?? []), decl.value]);
+ line 198:     // A backslash spells what follows the name another way, such as "@media (min-width: \360 0px)". This check reads
+ line 199:     // none of it. The name itself is read by postcss, which reads no at-rule whose name holds a backslash.
+ line 200:     if (rule.params.includes('\\')) {
+ line 201:       errors.push({
+ line 202:         line: lineOf(rule),
+ line 203:         message: `The at-rule @${rule.name} is written with a backslash in what follows its name, which this check does not read. Write it as CSS names it.`,
+ line 204:       });
+ line 205:     }
+ line 206:     // A name of @keyframes is one for the whole page, whatever file writes it: the last rule of a name wins. So a
+ line 207:     // layout names each of its animations with its own prefix, as it names its variables, and no two share a name.
+ line 208:     // A stylesheet that is no layout's has no prefix of its own, and is not held for the name of its animations.
+ line 209:     if (layout && name.endsWith('keyframes') && !rule.params.trim().startsWith(`${root}-`)) {
+ line 210:       errors.push({
+ line 211:         line: lineOf(rule),
+ line 212:         message: `The animation "${rule.params.trim()}" is not named after the layout. A name of @keyframes is one for the whole page, whatever file writes it: start it with "${root}-", as "${root}-spin" does.`,
+ line 213:       });
+ line 214:     }
+ line 216:     // The reason names the stylesheet it is about: "a layout's stylesheet" for a layout, and "this stylesheet" for any other.
+ line 217:     const does = WHAT_IT_DOES[name]?.(layout ? "a layout's stylesheet" : 'this stylesheet');
+ line 218:     const why = does
+ line 219:       ? `: @${name} ${does}`
+ line 220:       : '. This check knows what @media, @supports, @container and @keyframes do with the rules they hold, and of no other at-rule';
+ line 223:       message: layout ? `A layout does not write @${name} in its stylesheet${why}.` : `This stylesheet does not write @${name}${why}.`,
+ line 228:    * Takes every `var()`, every `attr()` or every `env()` out of a value, from the outside in, and hands each one to
+ line 229:    * `found` with its first argument and, when it has one, what it falls back to. A call that is never closed is left
+ line 230:    * alone, as a browser leaves it. The first argument of `attr()` and of `env()` is a name and not a value, so it is
+ line 231:    * handed over as nothing.
+ line 233:   const without = (name: 'var' | 'attr' | 'env', value: string, found: (first: string, fallback: string | undefined) => void): string => {
+ line 259:   /**
+ line 260:    * The first raw colour in a value whose `var()`, `attr()` and `env()` are taken out: a colour written as a number, or
+ line 261:    * one named with a word. In `font` and in `font-family` a word is not read as a colour: "menu" is a system font
+ line 262:    * there, which `readFont` refuses as one, and a system colour in any other property.
+ line 263:    */
+ line 264:   const rawColour = (value: string, aWordIsAColour = true): string | undefined => {
+ line 268:       if (aWordIsAColour && !isFunction && !NAME_FUNCTIONS.has(inside) && NAMED.has(name)) return name;
+ line 273:   /** Reads what a `var()`, an `attr()` or an `env()` falls back to, when it falls back to anything. */
+ line 280:    * in the value of a variable the stylesheet sets and in what each `var()`, each `attr()` and each `env()` falls back to.
+ line 295:     // What `env()` falls back to is read the same way: "env(x, red)" holds a raw colour.
+ line 296:     const noEnv = without('env', noAttr, (_name, fallback) => readFallback(decl, fallback));
+ line 297:     const rest = without('var', noEnv, (token, fallback) => {
+ line 307:         message: `A url() is not allowed in "${decl.prop}". ${layout ? "A layout's stylesheet" : 'This stylesheet'} holds no address: a file it linked would have no address that moves with a generated site.`,
+ line 310:     // In `font` and in `font-family` a word is a family or a word of the shorthand, and never a colour.
+ line 311:     const property = propertyOf(decl);
+ line 312:     const colour = rawColour(rest, property !== 'font' && property !== 'font-family');
+ line 319:    * Reads `font` and `font-family`, whatever their case. A family is one of the two font tokens, or a variable the
+ line 320:    * stylesheet sets that holds one. In `font`, a style token, a number and the words of style, weight and size go
+ line 321:    * beside it.
+ line 334:     // What `env()` falls back to is read as a font, as what `var()` falls back to is.
+ line 335:     const noEnv = without('env', value, (_name, fallback) => {
+ line 337:     });
+ line 338:     const rest = without('var', noEnv, (token, fallback) => {
+ line 339:       if (fallback !== undefined && depth < 8) readFont(decl, fallback, depth + 1);
+ line 343:       // Every value of the variable is read: it may be set in more than one rule, and a browser draws the first.
+ line 345:       if (mine === undefined || depth >= 8) say(`--${token}, which does not hold a font`);
+ line 346:       else for (const each of mine) readFont(decl, each, depth + 1);
+ line 348:     for (const { name, isFunction } of words(rest)) {
+ line 350:       // The maths holds the size or the line height, as "clamp(1rem, 2vw, 1.5rem)" does: it names no family.
+ line 351:       if (shorthand && isFunction && MATH.has(name)) continue;
+ line 358:   // Every declaration is read for a variable it may not set and for a quoted string, and every value is read, with the
+ line 359:   // value of a variable the stylesheet sets: a raw colour is one wherever it is written. A property is read without its
+ line 360:   // case, as CSS reads it, so under FONT a font is read as under font.
+ line 363:     // A backslash spells a property another way, such as "\66 ont" for "font". This check reads none of it.
+ line 364:     if (decl.prop.includes('\\')) {
+ line 367:         message: `The property "${decl.prop}" is written with a backslash, which this check does not read. Write the property as CSS names it.`,
+ line 370:     if (layout) {
+ line 371:       // A layout sets no variable but its own, whose name starts with "--s-faq-1-". A font of the theme, a colour role
+ line 372:       // or a style token set in a rule of the layout would be drawn inside that rule, and nowhere else.
+ line 373:       if (decl.prop.startsWith('--') && !decl.prop.startsWith(`--${root}-`)) {
+ line 374:         const font = FONT_TOKENS.has(decl.prop.slice(2));
+ line 375:         errors.push({
+ line 376:           line: lineOf(decl),
+ line 377:           message: font
+ line 378:             ? `A layout does not set ${decl.prop}: it is a font of the theme. Use var(${decl.prop}) where the layout needs it.`
+ line 379:             : `A layout does not set ${decl.prop}: a layout sets no variable but its own, and the ones it sets start with "--${root}-", as "--${root}-gap" does.`,
+ line 380:         });
+ line 381:       }
+ line 382:     } else if (!theme && setsAFont(decl)) {
+ line 383:       // A stylesheet that is no theme's does not set a font: a font is a theme's to choose.
+ line 384:       errors.push({
+ line 385:         line: lineOf(decl),
+ line 386:         message: `This stylesheet does not set ${decl.prop}: a font belongs to a theme. Set it in a theme's stylesheet, where a family may be named.`,
+ line 387:       });
+ line 388:     }
+ line 390:     // a file in image(), image-set() and cross-fade(). Where CSS reads it as text, it is allowed. A theme names its two
+ line 391:     // fonts in their definitions, and nowhere else: there, and only there, no quoted string is looked for.
+ line 392:     const quoted = theme && setsAFont(decl) ? undefined : QUOTED.exec(decl.value.replace(WITHOUT_COMMENT, ' '))?.[0];
+ line 406:    * A stylesheet that is no layout's has no class of its own, and every class is allowed in it.
+ line 422:     if (!layout) return;
+ line 445: 
+ line 446: /** Reads a layout's stylesheet and refuses anything that is not a token under the layout's own root class. */
+ line 447: export function lintLayoutCss(css: string, type: SectionType, layout: number): LintError[] {
+ line 448:   return lintSheet(css, { layout: true, root: `s-${type}-${layout}` });
+ line 449: }
+ line 450: 
+ line 451: /**
+ line 452:  * Reads a stylesheet that is no layout's: the base, the shared parts, or a theme's. It is held to every rule a layout's
+ line 453:  * is held to but two, its own root class and its own variables. A stylesheet that is no theme's does not set the two
+ line 454:  * font tokens. In a theme's stylesheet, where `theme` is `true`, a font family may be named in their definitions and
+ line 455:  * nowhere else. The name of an animation is not held: a stylesheet that is no layout's has no prefix of its own.
+ line 456:  */
+ line 457: export function lintSheetCss(css: string, theme = false): LintError[] {
+ line 458:   return lintSheet(css, { layout: false, theme });
+ line 459: }

## src/site/contract/bands.ts (6 lines)

Lines of the file that main's block does not have, or has in another place or another way: 0, on lines none.
Lines of main's block that the file does not have as they are: 0, on lines none.


## tests/unit/lint.test.ts (498 lines)

Lines of the file that main's block does not have, or has in another place or another way: 297, on lines 1 to 5, 26 to 138, 281 to 282, 312, 314 to 320, 329 to 355, 357 to 498.
Lines of main's block that the file does not have as they are: 9, on lines 1 to 2, 195 to 201.

- main's line 1: import { describe, expect, it } from 'vitest';
- main's line 2: import { lintLayoutCss, NAMED_COLOURS } from '../../src/site/contract/lint';
- main's line 195:       ['.s-faq-1 { --font-body: Arial; font-family: var(--font-body); }', /--font-body/],
- main's line 196:       ['.s-faq-1 { --font-display: "Comic Sans MS"; }', /--font-display/],
- main's line 197:       ['.s-faq-1-inner { --font-display: "Comic Sans MS"; }', /--font-display/],
- main's line 198:       ['.s-faq-1 { --s-faq-1-f: Arial; --font-body: var(--s-faq-1-f); }', /--font-body/],
- main's line 199:       ['.s-faq-1 { --ink: var(--action); }', /--ink/],
- main's line 200:       ['.s-faq-1 { --text-body: 8px; }', /--text-body/],
- main's line 201:       ['.s-faq-1 { --tap-min: 20px; }', /--tap-min/],
+ line 1: import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
+ line 2: import { basename, join, sep } from 'node:path';
+ line 3: import { afterAll, beforeAll, describe, expect, it } from 'vitest';
+ line 4: import { lintLayoutCss, lintSheetCss, NAMED_COLOURS } from '../../src/site/contract/lint';
+ line 5: import { THEMES } from '../../src/site/themes';
+ line 26: /**
+ line 27:  * A fault that a run found the check passing before this task closed it. `refused` holds its known-bad lines, each
+ line 28:  * with a message of its own rule, and `accepted` the lines beside them that must still pass. A comment on issue #63
+ line 29:  * names the first two and issue #69 the rest. The second way into the check, `lintSheetCss`, is held to the same lines
+ line 30:  * but those of a fault marked `notOfASheet`, which belong to a layout alone.
+ line 31:  */
+ line 32: type Fault = { name: string; refused: [string, RegExp][]; accepted: string[]; notOfASheet?: true };
+ line 33: const CLOSED: Fault[] = [
+ line 34:   {
+ line 35:     name: 'a backslash in a property name and in what follows the name of an at-rule',
+ line 36:     refused: [
+ line 37:       ['.s-faq-1 { \\66 ont: Arial; }', /The property "\\66 ont" is written with a backslash/],
+ line 38:       ['@media (min-width: \\360 0px) { .s-faq-1 { color: var(--ink); } }', /The at-rule @media is written with a backslash/],
+ line 39:       ['@supports (display: \\67 rid) { .s-faq-1 { display: grid; } }', /The at-rule @supports is written with a backslash/],
+ line 40:       ['@container (min-width: \\340 0px) { .s-faq-1 { gap: var(--space-gap); } }', /The at-rule @container is written with a backslash/],
+ line 41:       ['@keyframes s-faq-1-\\73 pin { to { rotate: 90deg; } }', /The at-rule @keyframes is written with a backslash/],
+ line 42:       // The name of an at-rule is read by postcss, which reads no at-rule whose name holds a backslash. So no word of the stylesheet is read.
+ line 43:       ['@\\69 mport url(./x.css);', /The stylesheet cannot be read/],
+ line 44:     ],
+ line 45:     accepted: [
+ line 46:       '@media (min-width: 600px) { .s-faq-1-title { font: var(--weight-display) var(--text-2xl)/var(--leading-tight) var(--font-display); } }',
+ line 47:     ],
+ line 48:   },
+ line 49:   {
+ line 50:     name: 'what env() falls back to, as it reads what var() falls back to',
+ line 51:     refused: [
+ line 52:       ['.s-faq-1 { color: env(x, red); }', /A raw colour \("red"\) is not allowed in "color"/],
+ line 53:       ['.s-faq-1 { color: env(safe, #fff); }', /A raw colour \("#fff"\) is not allowed in "color"/],
+ line 54:       ['.s-faq-1 { font-family: env(face, Arial); }', /A hard-coded font \("arial"\) is not allowed in "font-family"/],
+ line 55:       ['.s-faq-1 { mask-image: env(x, url(./a.svg)); }', /url\(\) is not allowed in "mask-image"/],
+ line 56:       ['.s-faq-1 { color: env(x, var(--nope)); }', /An unknown token \(--nope\) in "color"/],
+ line 57:       ['.s-faq-1 { color: env(x, var(--ink, red)); }', /A raw colour \("red"\) is not allowed in "color"/],
+ line 58:     ],
+ line 59:     accepted: [
+ line 60:       '.s-faq-1 { padding-top: env(safe-area-inset-top, 0px); }',
+ line 61:       '.s-faq-1 { color: env(x, var(--ink)); }',
+ line 62:       '.s-faq-1 { scroll-margin-top: env(safe-area-inset-top); }',
+ line 63:       '.s-faq-1 { font-family: env(face, var(--font-body)); }',
+ line 64:     ],
+ line 65:   },
+ line 66:   {
+ line 67:     name: 'the colours a browser names with a word, wherever they are written',
+ line 68:     refused: [
+ line 69:       ['.s-faq-1 { color: LinkText; }', /A raw colour \("linktext"\)/],
+ line 70:       ['.s-faq-1 { color: CanvasText; }', /A raw colour \("canvastext"\)/],
+ line 71:       ['.s-faq-1 { color: GrayText; }', /A raw colour \("graytext"\)/],
+ line 72:       ['.s-faq-1 { color: AccentColor; }', /A raw colour \("accentcolor"\)/],
+ line 73:       ['.s-faq-1 { background: Mark; }', /A raw colour \("mark"\)/],
+ line 74:       ['.s-faq-1 { background: Field; }', /A raw colour \("field"\)/],
+ line 75:       ['.s-faq-1 { border-color: ButtonBorder; }', /A raw colour \("buttonborder"\)/],
+ line 76:       ['.s-faq-1 { accent-color: Highlight; }', /A raw colour \("highlight"\)/],
+ line 77:       ['.s-faq-1 { color: WindowText; }', /A raw colour \("windowtext"\)/],
+ line 78:       ['.s-faq-1 { background: InfoBackground; }', /A raw colour \("infobackground"\)/],
+ line 79:       ['.s-faq-1 { --s-faq-1-c: Mark; color: var(--s-faq-1-c); }', /A raw colour \("mark"\) is not allowed in "--s-faq-1-c"/],
+ line 80:       ['.s-faq-1 { background: linear-gradient(var(--bg), Canvas); }', /A raw colour \("canvas"\)/],
+ line 81:       // Refused before for the unknown token alone: with that token set, the colour was not named.
+ line 82:       ['.s-faq-1 { color: var(--s-faq-1-x, GrayText); }', /A raw colour \("graytext"\)/],
+ line 83:     ],
+ line 84:     accepted: ['.s-faq-1 .ui-field { background: var(--field); border-color: var(--highlight); }'],
+ line 85:   },
+ line 86:   {
+ line 87:     name: 'a word that starts with a hyphen, where it names a colour or a font of the system',
+ line 88:     refused: [
+ line 89:       ['.s-faq-1 { color: -webkit-link; }', /A raw colour \("-webkit-link"\)/],
+ line 90:       ['.s-faq-1 { color: -webkit-activelink; }', /A raw colour \("-webkit-activelink"\)/],
+ line 91:       ['.s-faq-1 { outline-color: -webkit-focus-ring-color; }', /A raw colour \("-webkit-focus-ring-color"\)/],
+ line 92:       ['.s-faq-1 { font: -webkit-control; }', /A font of the system \(-webkit-control\)/],
+ line 93:     ],
+ line 94:     accepted: [
+ line 95:       '.s-faq-1 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }',
+ line 96:       '.s-faq-1 { transition: -webkit-transform 0.3s var(--ease-out); }',
+ line 97:       '.s-faq-1 { background: -webkit-linear-gradient(var(--bg), var(--surface)); }',
+ line 98:       '.s-faq-1 { -webkit-text-fill-color: transparent; }',
+ line 99:       // The hyphen of a subtraction is not a word.
+ line 100:       '.s-faq-1 { padding-block: calc(var(--pad-item) - 0.25rem); }',
+ line 101:       '.s-faq-1 { margin-top: -0.5rem; }',
+ line 102:     ],
+ line 103:   },
+ line 104:   {
+ line 105:     name: 'a font in the first of two values of a variable of the layout',
+ line 106:     refused: [
+ line 107:       [
+ line 108:         '.s-faq-1 { --s-faq-1-f: Arial; font-family: var(--s-faq-1-f); }\n.s-faq-1 .title { --s-faq-1-f: var(--font-body); font-family: var(--s-faq-1-f); }',
+ line 109:         /A hard-coded font \("arial"\) is not allowed in "font-family"/,
+ line 110:       ],
+ line 111:     ],
+ line 112:     accepted: [
+ line 113:       '.s-faq-1 { --s-faq-1-face: var(--font-body); }\n.s-faq-1 .title { --s-faq-1-face: var(--font-display); font-family: var(--s-faq-1-face); }',
+ line 114:       '.s-faq-1 { --s-faq-1-gap: 4px; }\n.s-faq-1-inner { --s-faq-1-gap: 8px; gap: var(--s-faq-1-gap); }',
+ line 115:     ],
+ line 116:   },
+ line 117:   {
+ line 118:     name: 'an animation that is not named after the layout',
+ line 119:     // A stylesheet that is no layout's has no prefix of its own, so its animations are not held for their names.
+ line 120:     notOfASheet: true,
+ line 121:     refused: [['.s-faq-1 { animation: fade 1s var(--ease-out); }\n@keyframes fade { to { rotate: 90deg; } }', /The animation "fade" is not named after the layout/]],
+ line 122:     accepted: ['@keyframes s-faq-1-fade { to { rotate: 90deg; } }', '@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }'],
+ line 123:   },
+ line 124:   {
+ line 125:     name: 'accepts in font a size worked out by calc(), min(), max() or clamp(), and still refuses a family named there',
+ line 126:     refused: [
+ line 127:       ['.s-faq-1 { font: clamp(1rem, 2vw, 1.5rem)/1.3 Arial; }', /A hard-coded font \("arial"\)/],
+ line 128:       ['.s-faq-1 { font-family: clamp(1rem, 2vw, 1.5rem); }', /A hard-coded font \("clamp"\)/],
+ line 129:     ],
+ line 130:     accepted: [
+ line 131:       '.s-faq-1 { font: clamp(1rem, 2vw, 1.5rem)/1.3 var(--font-display); }',
+ line 132:       '.s-faq-1 { font: calc(var(--text-base) * 1.1)/1.4 var(--font-body); }',
+ line 133:       '.s-faq-1 { font: var(--weight-display) min(1rem, 2vw) var(--font-display); }',
+ line 134:       '.s-faq-1 { font: max(1rem, 2vw) var(--font-body); }',
+ line 135:     ],
+ line 136:   },
+ line 137: ];
+ line 138: 
+ line 281:       // Of the four, only @keyframes passes with a prefix: @-webkit-keyframes is below, and this is refused.
+ line 282:       ['@-webkit-media (min-width: 600px) { .s-faq-1 { color: var(--ink) } }', /does not write @-webkit-media/],
+ line 312:     // Each line expects the message of its own rule, and not the one of the quoted string, which names the property too.
+ line 314:       ['.s-faq-1 { --font-body: Arial; font-family: var(--font-body); }', /A layout does not set --font-body/],
+ line 315:       ['.s-faq-1 { --font-display: "Comic Sans MS"; }', /A layout does not set --font-display/],
+ line 316:       ['.s-faq-1-inner { --font-display: "Comic Sans MS"; }', /A layout does not set --font-display/],
+ line 317:       ['.s-faq-1 { --s-faq-1-f: Arial; --font-body: var(--s-faq-1-f); }', /A layout does not set --font-body/],
+ line 318:       ['.s-faq-1 { --ink: var(--action); }', /A layout does not set --ink/],
+ line 319:       ['.s-faq-1 { --text-body: 8px; }', /A layout does not set --text-body/],
+ line 320:       ['.s-faq-1 { --tap-min: 20px; }', /A layout does not set --tap-min/],
+ line 329: 
+ line 330:   // What a run found the check passing after the corrections above (issue #63, and issue #69). Each fault is one test,
+ line 331:   // and it holds every known-bad line of that fault beside the lines that must still pass.
+ line 332: 
+ line 333:   for (const { name, refused: lines, accepted } of CLOSED) {
+ line 334:     it(name, () => {
+ line 335:       eachRefused(lines);
+ line 336:       for (const css of accepted) expect(lint(css), css).toEqual([]);
+ line 337:     });
+ line 338:   }
+ line 339: 
+ line 340:   it('still passes what passed before the rules above, and no line of them refuses it wrongly', () => {
+ line 341:     for (const css of [
+ line 342:       '.s-faq-1-title { font-size: clamp(1rem, 2vw, 1.5rem); }',
+ line 343:       '.s-faq-1 { font-family: inherit; }',
+ line 344:       '.s-faq-1 { -webkit-text-fill-color: transparent; }',
+ line 345:       '@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }',
+ line 346:       '.s-faq-1 { color: var(--ink-05); }',
+ line 347:       '.s-faq-1:hover { color: color-mix(in srgb, var(--ink) 80%, var(--bg)); }',
+ line 348:       '.s-faq-1 { --s-faq-1-ease: cubic-bezier(0.22, 1, 0.36, 1); transition: rotate 0.3s var(--s-faq-1-ease); }',
+ line 349:       '.s-faq-1 { --s-faq-1-face: var(--font-body); font-family: var(--s-faq-1-face); }',
+ line 350:     ]) {
+ line 351:       expect(lint(css), css).toEqual([]);
+ line 352:     }
+ line 353:     // In `font` a word is a font and not also a colour, although "menu" names a system colour in any other property.
+ line 354:     expect(lint('.s-faq-1 { font: 1rem menu; }')).toEqual(['A font of the system (menu) is not allowed in "font". Use var(--font-display) or var(--font-body).']);
+ line 355:   });
+ line 357: 
+ line 358: /** The second way into the check, as the first is written above: what it says to one stylesheet. */
+ line 359: const sheet = (css: string, theme = false): string[] => lintSheetCss(css, theme).map((e) => e.message);
+ line 360: 
+ line 361: /** A stylesheet no layout writes, as it is on the disk: where it is, its text, and whether it is a theme's. */
+ line 362: type OnDisk = { file: string; css: string; theme: boolean };
+ line 363: 
+ line 364: /**
+ line 365:  * Every `.css` under the two folders that hold what no layout writes, read from the disk. A stylesheet is a theme's
+ line 366:  * when a theme has its name: `sunlit.css` is Sunlit's, and `base.css` is no theme's.
+ line 367:  */
+ line 368: function onDisk(): OnDisk[] {
+ line 369:   const themes = new Set(THEMES.map((theme) => theme.id));
+ line 370:   const found = (folder: string): string[] =>
+ line 371:     readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? found(join(folder, entry.name)) : [join(folder, entry.name)]));
+ line 372:   return ['src/site/themes/styles', 'src/site/parts']
+ line 373:     .flatMap(found)
+ line 374:     .filter((path) => path.endsWith('.css'))
+ line 375:     .sort()
+ line 376:     .map((path) => ({ file: path.split(sep).join('/'), css: readFileSync(path, 'utf8'), theme: themes.has(basename(path, '.css')) }));
+ line 377: }
+ line 378: 
+ line 379: /** Where the known-bad copies are written: a new folder under artifacts/, which git ignores. It is removed after the tests. */
+ line 380: const ROOT = process.cwd();
+ line 381: let COPIES = '';
+ line 382: 
+ line 383: /** A known-bad copy of a stylesheet: its text and the line that breaks a rule, written under artifacts/ and read back. */
+ line 384: function knownBadCopy(file: string, css: string, line: string): string {
+ line 385:   const copy = join(COPIES, `${file.replaceAll('/', '__')}.css`);
+ line 386:   writeFileSync(copy, `${css.trimEnd()}\n${line}\n`);
+ line 387:   return readFileSync(copy, 'utf8');
+ line 388: }
+ line 389: 
+ line 390: /** A rule of the second way, and the line that breaks it in any stylesheet. `says` is what one of its errors must say. */
+ line 391: type Rule = { what: string; line: string; says: RegExp };
+ line 392: const SHEET_RULES: Rule[] = [
+ line 393:   { what: 'a raw colour', line: '.ui-x { color: #c0ffee; }', says: /A raw colour \("#c0ffee"\)/ },
+ line 394:   { what: 'a colour a browser names with a word', line: '.ui-x { background: Mark; }', says: /A raw colour \("mark"\)/ },
+ line 395:   { what: 'a colour made by a function', line: '.ui-x { background: rgb(1 2 3); }', says: /A raw colour \("rgb\(\)"\)/ },
+ line 396:   { what: 'a word with a prefix that names a colour', line: '.ui-x { outline-color: -webkit-focus-ring-color; }', says: /A raw colour \("-webkit-focus-ring-color"\)/ },
+ line 397:   { what: 'a url()', line: '.ui-x { mask-image: url(./arrow.svg); }', says: /url\(\) is not allowed/ },
+ line 398:   { what: 'a backslash in a value', line: '.ui-x { color: r\\65 d; }', says: /A backslash is not allowed/ },
+ line 399:   { what: 'a backslash in a selector', line: '.ui-x .it\\65 m { margin: 0; }', says: /selector "[^"]*" is written with a backslash/ },
+ line 400:   { what: 'a backslash in a property name', line: '.ui-x { \\66 ont: Arial; }', says: /The property "\\66 ont" is written with a backslash/ },
+ line 401:   {
+ line 402:     what: 'a backslash in what follows the name of an at-rule',
+ line 403:     line: '@media (min-width: \\360 0px) { .ui-x { color: var(--ink); } }',
+ line 404:     says: /The at-rule @media is written with a backslash/,
+ line 405:   },
+ line 406:   { what: 'an unknown token', line: '.ui-x { color: var(--nope); }', says: /An unknown token \(--nope\)/ },
+ line 407:   { what: 'an at-rule outside the allow-list', line: '@import url(./x.css);', says: /This stylesheet does not write @import/ },
+ line 408:   {
+ line 409:     what: 'an at-rule outside the allow-list that carries a prefix',
+ line 410:     line: '@-webkit-media (min-width: 600px) { .ui-x { color: var(--ink); } }',
+ line 411:     says: /This stylesheet does not write @-webkit-media/,
+ line 412:   },
+ line 413:   {
+ line 414:     what: 'a quoted string where CSS reads it as a file',
+ line 415:     line: '.ui-x { background-image: image-set("./arrow.svg" 2x); }',
+ line 416:     says: /A quoted string \("\.\/arrow\.svg"\)/,
+ line 417:   },
+ line 418:   { what: 'a family named in font-family', line: '.ui-x { font-family: Georgia, serif; }', says: /A hard-coded font \("georgia"\)/ },
+ line 419:   { what: 'a family named under a property written in capitals', line: '.ui-x { FONT-FAMILY: Georgia; }', says: /A hard-coded font \("georgia"\) is not allowed in "FONT-FAMILY"/ },
+ line 420:   { what: 'a font of the system', line: '.ui-x { font: caption; }', says: /A font of the system \(caption\)/ },
+ line 421:   { what: 'what env() falls back to', line: '.ui-x { color: env(x, red); }', says: /A raw colour \("red"\)/ },
+ line 422:   {
+ line 423:     what: 'a variable set to a family in one rule and to a token in another',
+ line 424:     line: '.ui-x { --ui-face: Arial; font-family: var(--ui-face); }\n.ui-x .title { --ui-face: var(--font-body); font-family: var(--ui-face); }',
+ line 425:     says: /A hard-coded font \("arial"\)/,
+ line 426:   },
+ line 427: ];
+ line 428: 
+ line 429: describe('lintSheetCss', () => {
+ line 430:   beforeAll(() => {
+ line 431:     mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
+ line 432:     COPIES = mkdtempSync(join(ROOT, 'artifacts', 'lint-sheet-'));
+ line 433:   });
+ line 434: 
+ line 435:   afterAll(() => {
+ line 436:     rmSync(COPIES, { recursive: true, force: true });
+ line 437:   });
+ line 438: 
+ line 439:   it('reads every stylesheet under the themes and the parts from the disk, and reports nothing', () => {
+ line 440:     const found = onDisk();
+ line 441:     // The premise: the three the task names were read, so the check cannot pass on an empty folder. Sunlit's is a theme's.
+ line 442:     expect(found.map((one) => one.file)).toEqual(
+ line 443:       expect.arrayContaining(['src/site/themes/styles/base.css', 'src/site/themes/styles/sunlit.css', 'src/site/parts/parts.css']),
+ line 444:     );
+ line 445:     expect(found.find((one) => one.file === 'src/site/themes/styles/sunlit.css')?.theme).toBe(true);
+ line 446:     for (const { file, css, theme } of found) expect(lintSheetCss(css, theme), file).toEqual([]);
+ line 447:   });
+ line 448: 
+ line 449:   // Each rule of the second way is one test. It breaks the rule in a copy of every stylesheet on the disk, theme or not.
+ line 450:   for (const { what, line, says } of SHEET_RULES) {
+ line 451:     it(`refuses, in a known-bad copy of every stylesheet on the disk, ${what}`, () => {
+ line 452:       for (const { file, css, theme } of onDisk()) {
+ line 453:         const messages = sheet(knownBadCopy(file, css, line), theme);
+ line 454:         expect(messages.some((m) => says.test(m)), `${file} with "${line}" got ${JSON.stringify(messages)}`).toBe(true);
+ line 455:       }
+ line 456:     });
+ line 457:   }
+ line 458: 
+ line 459:   it('refuses a font set outside a theme, in a known-bad copy of every stylesheet that is no theme’s', () => {
+ line 460:     for (const { file, css } of onDisk().filter((one) => !one.theme)) {
+ line 461:       for (const line of ['--font-display: "Comic Sans MS", serif;', '.ui-x { --font-body: Arial; }']) {
+ line 462:         const messages = sheet(knownBadCopy(file, css, line));
+ line 463:         expect(messages.some((m) => /This stylesheet does not set --font-(?:display|body)/.test(m)), `${file} with "${line}" got ${JSON.stringify(messages)}`).toBe(true);
+ line 464:       }
+ line 465:     }
+ line 466:   });
+ line 467: 
+ line 468:   it('names a font family only in the two definitions of a theme’s stylesheet, and nowhere else', () => {
+ line 469:     const definitions = '[data-theme="sunlit"] { --font-display: "Fraunces", Georgia, serif; --font-body: "Inter", system-ui, sans-serif; }';
+ line 470:     // In a theme's stylesheet the two definitions may name a family, quoted or not.
+ line 471:     expect(sheet(definitions, true)).toEqual([]);
+ line 472:     // In any other stylesheet the same lines set a font, and are refused whatever their value.
+ line 473:     const refused = sheet(definitions);
+ line 474:     expect(refused.filter((m) => /This stylesheet does not set --font-(?:display|body)/.test(m))).toHaveLength(2);
+ line 475:     expect(refused.filter((m) => /A quoted string/.test(m))).toHaveLength(2);
+ line 476:     // Nowhere else in a theme's stylesheet: not in a rule, not through another variable, and not for a file or a colour.
+ line 477:     for (const [css, message] of [
+ line 478:       ['.ui-x { font-family: Georgia, serif; }', /A hard-coded font \("georgia"\)/],
+ line 479:       ['.ui-x { font-family: "Georgia"; }', /A hard-coded font \("Georgia"\)/],
+ line 480:       ['.ui-x { --ui-face: Arial; font-family: var(--ui-face); }', /A hard-coded font \("arial"\)/],
+ line 481:       ['--ui-face: "Georgia";\n.ui-x { font-family: var(--ui-face); }', /A quoted string \("Georgia"\) is not allowed in "--ui-face"/],
+ line 482:       ['--font-display: url(./fraunces.woff2);', /url\(\) is not allowed/],
+ line 483:       ['--font-display: #fff, serif;', /A raw colour \("#fff"\)/],
+ line 484:       ['--font-display: var(--nope), serif;', /An unknown token \(--nope\)/],
+ line 485:     ] as [string, RegExp][]) {
+ line 486:       expect(sheet(css, true).some((m) => message.test(m)), css).toBe(true);
+ line 487:     }
+ line 488:   });
+ line 489: 
+ line 490:   it('refuses, in a stylesheet that is no layout’s, every line a layout’s is refused for', () => {
+ line 491:     for (const { notOfASheet, refused, accepted } of CLOSED) {
+ line 492:       // The name of an animation is a layout's alone: a stylesheet that is no layout's has no prefix of its own.
+ line 493:       if (notOfASheet) continue;
+ line 494:       for (const [css, message] of refused) expect(sheet(css).some((m) => message.test(m)), css).toBe(true);
+ line 495:       for (const css of accepted) expect(sheet(css), css).toEqual([]);
+ line 496:     }
+ line 497:   });
+ line 498: });

## tests/unit/bands.test.ts (14 lines)

Lines of the file that main's block does not have, or has in another place or another way: 0, on lines none.
Lines of main's block that the file does not have as they are: 0, on lines none.

