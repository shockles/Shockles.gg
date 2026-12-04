// The Slide object, and Warnings about Slides.

/**
 * A Slide: { kind: 'verse' | 'point', text, reference, group, warnings }. The one description of a
 * Slide's shape; other comments point here.
 *   text:      line breaks kept ('\n')
 *   reference: null except on the last Verse of each run of a Passage (a Passage can stop for
 *              speaker notes and pick up again), where it names the whole Passage
 *   group:     the Passage's Reference, "Point" or "Verse" (Loose verses)
 *   warnings:  the Warnings about this Slide; they start empty
 */
export function slide(kind, text, group, reference = null) {
  return { kind, text, reference, group, warnings: [] };
}

/** Adds a Warning to the list of Warnings and to each of the Slides it concerns. */
export function addWarning(warnings, warning, slides) {
  warnings.push(warning);
  for (const concerned of slides) concerned.warnings.push(warning);
}
