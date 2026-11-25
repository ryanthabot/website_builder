# Each file against the lines of plan.md

The left of each comparison is the plan's own text, copied by line number. The right is the committed file.

| File | Part of the plan | Plan lines | The plan has | The file has | Unchanged | Changed | Removed | Added |
|---|---|---|---|---|---|---|---|---|
| `src/site/spec/content.ts` | B.1 | 6675 to 6864 | 190 lines | 190 lines | 190 | 0 | 0 | 0 |
| `src/site/spec/schema.ts` | B.2 | 6874 to 7133 | 260 lines | 259 lines | 259 | 0 | 1 | 0 |
| `src/site/spec/validate.ts` | B.3 | 7141 to 7273 | 133 lines | 133 lines | 132 | 1 | 0 | 0 |
| `src/site/spec/samples.ts` | B.4 | 7281 to 7310 | 30 lines | 30 lines | 30 | 0 | 0 | 0 |
| `tests/unit/content.test.ts` | Task 1.3 | 789 to 905 | 117 lines | 118 lines | 114 | 3 | 0 | 1 |

In the four source files, 611 of the plan's 613 lines are unchanged. In the test, 114 of 117, with 1 line added.

## Every line that differs

| File | plan.md line | Line in the file | The plan has | Here |
|---|---|---|---|---|
| `src/site/spec/schema.ts` | 6918 | not in the file | `const button = (label: string, required = false) => f('button', 'interface', 'button', 'Button', { example: label, required });` | nothing |
| `src/site/spec/validate.ts` | 7166 | 26 | `return expand((root as Record<string, unknown>)[head], restPath, where ? \`${where}.${head}\` : head);` | `return expand((root as Record<string, unknown>)[head!], restPath, where ? \`${where}.${head}\` : head);` |
| `tests/unit/content.test.ts` | 792 | 4 | `import { isBlocking, sampleMarks, validateContent } from '../../src/site/spec/validate';` | `import { isBlocking, validateContent } from '../../src/site/spec/validate';` |
| `tests/unit/content.test.ts` | not in the plan | 5 | nothing | `import { sampleMarks } from '../../src/site/spec/samples';` |
| `tests/unit/content.test.ts` | 806 | 19 | `const offers = (items: OffersContent['items']): OffersContent => ({` | `const offers = (names: string[]): OffersContent => ({` |
| `tests/unit/content.test.ts` | 808 | 21 | `items: items.map((name, i) => ({ name, price: i % 2 ? { kind: 'fixed', amount: '45' } : { kind: 'quote' } })),` | `items: names.map((name, i) => ({ name, price: i % 2 ? { kind: 'fixed', amount: '45' } : { kind: 'quote' } })),` |
