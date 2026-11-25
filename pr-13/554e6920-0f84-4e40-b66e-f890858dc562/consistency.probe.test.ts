// Probe for Task 1.3. Not committed.
// Checks at run time that the rules of Appendix B.2 agree with each other, and writes a file
// that tsc then checks for the same thing at the type level (see run-probes.mjs).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECTION_TYPES } from '@spec/design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from '@spec/schema';

interface Group { name: string; shape: string; fields: FieldRule[]; lists: Record<string, ListRule> }
const GROUPS: Group[] = [
  { name: 'site', shape: 'SiteContent', fields: SITE_RULES, lists: SITE_LISTS },
  ...SECTION_TYPES.map((type) => ({
    name: type,
    shape: `${type.charAt(0).toUpperCase()}${type.slice(1)}Content`,
    fields: SECTION_RULES[type].fields,
    lists: SECTION_RULES[type].lists,
  })),
];
const WANT: Record<FieldRule['type'], string> = {
  text: 'string', long: 'string', icon: 'string', photo: 'PhotoRef', price: 'Price', button: 'Button', boolean: 'boolean',
};
const rules = GROUPS.flatMap((g) => g.fields.map((rule) => ({ ...rule, group: g.name })));
const out = process.env.PROBE_OUT!;
const lines: string[] = [];

describe('the rules agree with each other', () => {
  it('cover exactly the 15 section types', () => {
    expect(Object.keys(SECTION_RULES).sort()).toEqual([...SECTION_TYPES].sort());
  });

  it('give every rule one of the three kinds, and a path that is well formed and unique', () => {
    for (const g of GROUPS) {
      const paths = g.fields.map((r) => r.path);
      expect(new Set(paths).size, g.name).toBe(paths.length);
      for (const r of g.fields) {
        expect(['fact', 'marketing', 'interface'], `${g.name} ${r.path}`).toContain(r.kind);
        expect(r.path, `${g.name} ${r.path}`).toMatch(/^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9]*|\.\*)*$/);
      }
    }
  });

  it('give a fact no example, and a marketing line an example', () => {
    for (const r of rules) {
      if (r.kind === 'fact') expect(r.example, `${r.group} ${r.path}`).toBeUndefined();
      if (r.kind === 'marketing') expect(r.example, `${r.group} ${r.path}`).toBeTruthy();
    }
  });

  it('keep every example, and every hint, within max characters', () => {
    const over = rules.filter((r) => [r.example, r.hint].some((s) => s !== undefined && r.max !== undefined && s.length > r.max));
    expect(over.map((r) => `${r.group} ${r.path}`)).toEqual([]);
  });

  it('keep each list minimum at zero or more, and at most its maximum', () => {
    for (const g of GROUPS) {
      for (const [key, list] of Object.entries(g.lists)) {
        expect(list.min, `${g.name} ${key}`).toBeGreaterThanOrEqual(0);
        expect(list.min, `${g.name} ${key}`).toBeLessThanOrEqual(list.max);
      }
    }
  });

  it('name a list rule for every list a rule goes through, and for no other', () => {
    for (const g of GROUPS) {
      const through = new Set<string>();
      for (const r of g.fields) {
        r.path.split('.').forEach((part, i) => {
          if (part === '*') through.add(r.path.split('.').slice(0, i).join('.'));
        });
      }
      expect(Object.keys(g.lists).sort(), g.name).toEqual([...through].sort());
    }
  });

  it('write the file that tsc checks', () => {
    const count = (of: (r: FieldRule) => boolean) => rules.filter(of).length;
    const by = <K extends FieldRule['kind'] | FieldRule['type']>(key: K) =>
      Object.fromEntries([...new Set(rules.map((r) => r[key] as string))].sort().map((v) => [v, rules.filter((r) => r[key] === v).length]));
    const lists = GROUPS.flatMap((g) => Object.keys(g.lists).map((k) => `${g.name}:${k}`));
    const text = [
      '# The rules of Appendix B.2, counted',
      '',
      `Rule groups: ${GROUPS.length} (the site and ${SECTION_TYPES.length} section types).`,
      `Field rules: ${rules.length}. ${SITE_RULES.length} for the site and ${rules.length - SITE_RULES.length} for sections.`,
      '',
      '| By kind | Rules | Required | With a hint | With an example |',
      '|---|---|---|---|---|',
      ...(['fact', 'marketing', 'interface'] as const).map((kind) => {
        const own = rules.filter((r) => r.kind === kind);
        return `| \`${kind}\` | ${own.length} | ${own.filter((r) => r.required).length} | ${own.filter((r) => r.hint !== undefined).length} | ${own.filter((r) => r.example !== undefined).length} |`;
      }),
      '',
      '| By type | Rules |',
      '|---|---|',
      ...Object.entries(by('type')).map(([type, n]) => `| \`${type}\` | ${n} |`),
      '',
      `Rules with a limit: ${count((r) => r.max !== undefined)} of ${rules.length}.`,
      `Lists: ${lists.length}. ${Object.keys(SITE_LISTS).length} for the site: ${Object.keys(SITE_LISTS).join(', ')}.`,
      '',
      '| Section | Field rules | Required | Lists (min to max) |',
      '|---|---|---|---|',
      ...GROUPS.map((g) => `| \`${g.name}\` | ${g.fields.length} | ${g.fields.filter((r) => r.required).length} | ${Object.entries(g.lists).map(([k, l]) => `${k} (${l.min} to ${l.max})`).join(', ') || 'none'} |`),
      '',
      '## Every rule path against the content type',
      '',
      `The file ${join(out, 'generated', 'rules-check.ts')} checks ${rules.length} rule paths and ${lists.length} list paths against the types of Appendix B.1, one line each, and that every field of every type is covered by a rule. \`tsc\` reports nothing when they all agree.`,
      '',
    ];
    mkdirSync(join(out, 'generated'), { recursive: true });
    writeFileSync(join(out, 'consistency.md'), text.join('\n'), 'utf8');
    for (const line of text) console.log(line);

    const quotes = (values: string[]) => values.map((v) => `'${v}'`).join(' | ');
    const used = GROUPS.map((g) => g.shape);
    const imports = [...new Set(['Button', 'PhotoRef', 'Price', ...used])].sort();
    const body: string[] = [
      '// Written by consistency.probe.test.ts. Not committed. Every error tsc prints here is a rule that does not fit its content type.',
      `import type { ${imports.join(', ')} } from '@spec/content';`,
      '',
      'type Item<T> = T extends readonly (infer U)[] ? U : never;',
      'type NotUndefined<T> = [T] extends [never] ? never : Exclude<T, undefined>;',
      'type Get<T, P extends string> =',
      "  P extends `${infer H}.${infer R}`",
      "    ? H extends '*' ? Get<NotUndefined<Item<T>>, R> : H extends keyof T ? Get<NotUndefined<T[H]>, R> : never",
      "    : P extends '' ? T : P extends '*' ? Item<T> : P extends keyof T ? T[P] : never;",
      'type Req<T> = { [K in keyof T]-?: T[K] };',
      "type Cat<A extends string, B extends string> = A extends '' ? B : `${A}.${B}`;",
      'type LeafPaths<T, P extends string = \'\'> =',
      '  [T] extends [string | number | boolean] ? P',
      "  : T extends readonly (infer U)[] ? LeafPaths<NotUndefined<U>, Cat<P, '*'>>",
      '  : [keyof T] extends [never] ? never',
      '  : { [K in keyof T]-?: LeafPaths<NotUndefined<T[K]>, Cat<P, K & string>> }[keyof T];',
      'type ArrayPaths<T, P extends string = \'\'> =',
      '  [T] extends [string | number | boolean] ? never',
      "  : T extends readonly (infer U)[] ? P | ArrayPaths<NotUndefined<U>, Cat<P, '*'>>",
      '  : [keyof T] extends [never] ? never',
      '  : { [K in keyof T]-?: ArrayPaths<NotUndefined<T[K]>, Cat<P, K & string>> }[keyof T];',
      "type Uncovered<T, R extends string> = Exclude<LeafPaths<Req<T>>, R | `${R}.${string}`>;",
      'type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;',
      '',
    ];
    let n = 0;
    for (const g of GROUPS) {
      const id = g.name;
      body.push(`type P_${id} = ${quotes(g.fields.map((r) => r.path))};`, `type L_${id} = ${quotes(Object.keys(g.lists)) || 'never'};`);
      for (const r of g.fields) {
        n += 1;
        body.push(
          `const f${n}: Equal<NotUndefined<Get<${g.shape}, '${r.path}'>>, ${WANT[r.type]}> extends true`,
          `  ? true : ['${g.name}', '${r.path}', '${r.type}', Get<${g.shape}, '${r.path}'>] = true;`,
        );
      }
      Object.keys(g.lists).forEach((key, i) => {
        body.push(
          `const l_${id}_${i}: NotUndefined<Get<${g.shape}, '${key}'>> extends readonly unknown[] ? true : ['${g.name}', '${key}', Get<${g.shape}, '${key}'>] = true;`,
        );
      });
      body.push(
        `const u_${id}: [Uncovered<${g.shape}, P_${id}>] extends [never] ? true : ['${g.name}', Uncovered<${g.shape}, P_${id}>] = true;`,
        `const m_${id}: [Exclude<ArrayPaths<Req<${g.shape}>>, L_${id}>] extends [never] ? true : ['${g.name}', Exclude<ArrayPaths<Req<${g.shape}>>, L_${id}>] = true;`,
        '',
      );
    }
    writeFileSync(join(out, 'generated', 'rules-check.ts'), body.join('\n'), 'utf8');
  });
});
