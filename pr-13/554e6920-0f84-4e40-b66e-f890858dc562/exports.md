# The exports of the four files

| File | Exports |
|---|---|
| `content.ts` | 26: `FieldKind`, `Price`, `PhotoRef`, `Button`, `Figure`, `SiteContent`, `HeaderContent`, `HeroContent`, `TrustContent`, `OfferItem`, `OffersContent`, `AboutContent`, `ProcessContent`, `FeaturesContent`, `GalleryContent`, `PricingContent`, `ReviewsContent`, `LocationContent`, `FaqContent`, `CtaContent`, `ContactContent`, `FooterContent`, `ContentShapes`, `SectionContent`, `ContentOf`, `Content` |
| `schema.ts` | 7: `FieldType`, `FieldRule`, `ListRule`, `SectionRules`, `SITE_LISTS`, `SITE_RULES`, `SECTION_RULES` |
| `validate.ts` | 5: `IssueCode`, `ContentIssue`, `expand`, `validateContent`, `isBlocking` |
| `samples.ts` | 2: `SampleMark`, `sampleMarks` |

40 names are exported. The task's "Produces" line names 34 of them (26 in content.ts, 3 in schema.ts, 3 in validate.ts, 2 in samples.ts). All of them exist. The other 6 are exported too, as the plan writes them.

| Check | Result |
|---|---|
| `uses-every-name.ts`, which imports every exported name and uses each of the "Produces" line as the line describes it, under the repository's tsconfig.json | exit 0. 0 errors. |
| `missing-name.ts`, the same file with `noSuchExport` added to the import from validate.ts | exit 2. 1 error line: TS2305. artifacts/1.3/probe/exports/missing-name.ts(5,47): error TS2305: Module '"C:/Users/ourde/.codeden/wt/website-builder/554e6920/src/site/spec/validate"' has no exported member 'noSuchExport'. |
