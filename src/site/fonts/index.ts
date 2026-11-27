export interface Font {
  id: string;
  family: string;
  package: string;
  file: string;
  /** The weights the file holds, as CSS writes it: "400 700". */
  weight: string;
}

const sources = import.meta.glob('./sources/*.json', { eager: true }) as Record<string, { default: Font }>;

// A JSON file comes in as a module. Its keys are named exports only where JavaScript allows a name, and "package" is a
// reserved word, so the font is the module's default and not the module.
export const FONTS: Record<string, Font> = Object.fromEntries(Object.values(sources).map((mod) => [mod.default.id, mod.default]));
