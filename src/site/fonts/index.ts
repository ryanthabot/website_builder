export interface Font {
  id: string;
  family: string;
  package: string;
  file: string;
  /** The weights the file holds, as CSS writes it: "400 700". */
  weight: string;
}

const sources = import.meta.glob('./sources/*.json', { eager: true }) as Record<string, Font>;

export const FONTS: Record<string, Font> = Object.fromEntries(Object.values(sources).map((font) => [font.id, font]));
