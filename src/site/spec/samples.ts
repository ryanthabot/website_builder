import type { Content } from './content';
import type { Design } from './design';
import { SECTION_RULES, SITE_RULES } from './schema';
import { expand } from './validate';

export interface SampleMark {
  sectionId: string;
  path: string;
  /** The example wording that is still showing. */
  text: string;
}

/** The marketing lines that still show their example. Facts and interface text are never listed. */
export function sampleMarks(content: Content, examples: Content, design: Design): SampleMark[] {
  const marks: SampleMark[] = [];
  const compare = (sectionId: string, mine: unknown, theirs: unknown, rules: typeof SITE_RULES): void => {
    for (const rule of rules) {
      if (rule.kind !== 'marketing') continue;
      const old = new Map(expand(theirs, rule.path).map((p) => [p.where, p.value]));
      for (const { where, value } of expand(mine, rule.path)) {
        if (typeof value === 'string' && value && value === old.get(where)) marks.push({ sectionId, path: where, text: value });
      }
    }
  };
  compare('site', content.site, examples.site, SITE_RULES);
  for (const section of design.sections) {
    compare(section.id, content.sections[section.id] ?? {}, examples.sections[section.id] ?? {}, SECTION_RULES[section.type].fields);
  }
  return marks;
}
