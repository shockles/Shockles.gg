// The Slide object, and Warnings about Slides.

/**
 * A Slide: { kind: 'verse' | 'point' | 'seriesGraphic', text, reference, group, warnings }. The one
 * description of a Slide's shape; other comments point here.
 *   text:      line breaks kept ('\n'); empty on a Series graphic Slide
 *   reference: null except on the last Verse of each run of a Passage (a Passage can stop for
 *              speaker notes, or for a Series graphic, and pick up again), where it names the whole Passage
 *   group:     the Passage's Reference, "Point", "Verse" (Loose verses) or "Series graphic"
 *   warnings:  the Warnings about this Slide; they start empty, and a Series graphic Slide has none
 * A Series graphic Slide also has place: the id of the graphic place it was put in (see
 * series-graphics.js).
 */
export function slide(kind, text, group, reference = null) {
  return { kind, text, reference, group, warnings: [] };
}

/** A Series graphic Slide, put in the graphic place with this id. */
export function seriesGraphicSlide(place) {
  return { ...slide('seriesGraphic', '', SERIES_GRAPHIC_GROUP), place };
}

const SERIES_GRAPHIC_GROUP = 'Series graphic';

/** Adds a Warning to the list of Warnings and to each of the Slides it concerns. */
export function addWarning(warnings, warning, slides) {
  warnings.push(warning);
  for (const concerned of slides) concerned.warnings.push(warning);
}

