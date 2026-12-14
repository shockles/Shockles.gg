// The Slide object, and Warnings about Slides.

/**
 * A Slide: { kind: 'verse' | 'point' | 'seriesGraphic', text, reference, group, warnings }. The one
 * description of a Slide's shape; other comments point here.
 *   text:      line breaks kept ('\n'); empty on a Series graphic Slide
 *   reference: null except on the last Verse of each run of a Passage (a Passage can stop for
 *              speaker notes, or for a Series graphic, and pick up again; moves and removes make
 *              runs too: see endRuns in passages.js), where it names the whole Passage, or only
 *              the run's pieces of a Reference that skips verses
 *   group:     the Passage's Reference, "Point", "Verse" (Loose verses) or "Series graphic"
 *   warnings:  the Warnings about this Slide; they start empty, and a Series graphic Slide has none
 * A text Slide also has id: the id of the Point or Verse it comes from, the same as the id of the
 * graphic place before that Point or Verse in the Sermon Doc (see graphicPlaceId in
 * series-graphics.js). All the Slides of a split Point, or of a Passage without verse numbers, have
 * the same id, and that Point or Verse moves and is removed as one (see edits.js).
 * A Series graphic Slide instead has place: the id of the graphic place it is in, and placements:
 * the placements it shows, more than one when a removed Point or Verse put two Series graphics side
 * by side (see series-graphics.js).
 */
export function slide(kind, text, group, reference = null) {
  return { kind, text, reference, group, warnings: [] };
}

/** A Series graphic Slide in the graphic place with this id, showing these placements. */
export function seriesGraphicSlide(place, placements) {
  return { ...slide('seriesGraphic', '', SERIES_GRAPHIC_GROUP), place, placements };
}

const SERIES_GRAPHIC_GROUP = 'Series graphic';

/**
 * Adds a Warning to each of the Slides it concerns, and to the list of Warnings as { text, slides },
 * so the Warning can go once every Slide it concerns is removed (a Warning concerning no Slide, such
 * as a Cue's, always stays).
 */
export function addWarning(warnings, warning, slides) {
  warnings.push({ text: warning, slides });
  for (const concerned of slides) concerned.warnings.push(warning);
}

