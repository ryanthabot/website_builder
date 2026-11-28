import { useState } from 'preact/hooks';
import { SECTION_NAMES } from '../../site/contract/section';
import { REPEATABLE_TYPES, SECTION_TYPES, type Design, type SectionType } from '../../site/spec/design';
import { design, selectedSectionId } from '../state';
import { InvalidDesign, addSection } from '../state/actions';
import { Listbox } from './ThemeMenu';

/** The section types a page can be given: those not on it, and those that may appear more than once. */
export function addableTypes(design: Design): SectionType[] {
  const onPage = new Set(design.sections.map((section) => section.type));
  return SECTION_TYPES.filter((type) => !onPage.has(type) || REPEATABLE_TYPES.includes(type));
}

/**
 * Adds a section of a type the page can be given, on its first layout, before the contact section. The new section is
 * brought to the top of the preview, so it is seen. A type whose first layout is not in the library yet is said so,
 * and nothing is added.
 */
export function AddSection() {
  const [message, setMessage] = useState('');
  const add = (type: string): void => {
    try {
      const next = addSection(design.value, type as SectionType);
      const added = next.sections.find((section) => !design.value.sections.some((one) => one.id === section.id));
      design.value = next;
      selectedSectionId.value = added?.id;
      setMessage('');
    } catch (error) {
      if (!(error instanceof InvalidDesign)) throw error;
      setMessage(`${SECTION_NAMES[type as SectionType]} has no layout in the library yet, so it cannot be added.`);
    }
  };
  return (
    <>
      <Listbox
        label="Add a section"
        name="Sections to add"
        options={addableTypes(design.value).map((type) => ({ value: type, name: SECTION_NAMES[type] }))}
        onChoose={add}
      />
      {message ? (
        <p class="b-message" role="status">
          {message}
        </p>
      ) : null}
    </>
  );
}
