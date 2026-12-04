// The Slide object, and Warnings about Slides.

/**
 * A Slide: { kind: 'verse' | 'point', text, reference, group, warnings }.
 * reference is null except on a Passage's last Verse; warnings start empty.
 */
export function slide(kind, text, group, reference = null) {
  return { kind, text, reference, group, warnings: [] };
}

/** Adds a Warning to the list of Warnings and to each of the Slides it concerns. */
export function addWarning(warnings, warning, slides) {
  warnings.push(warning);
  for (const concerned of slides) concerned.warnings.push(warning);
}
