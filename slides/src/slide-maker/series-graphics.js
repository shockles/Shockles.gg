// Graphic places (where they are: see GLOSSARY.md), and the Series graphic Slides put in them.
//
// graphicPlaces, the one description of their shape; other comments point here:
// [{ id, before, placed, automatic }], every graphic place in Slide order.
//   id:     what a Series graphic placement names (see graphicPlaceId and LAST_PLACE below)
//   before: the index in the Slides of the Slide right after the place: its Series graphic Slide when
//           it has one, slides.length for the place after the last Slide
//   placed: whether a Series graphic Slide is placed there
//   automatic: whether a Series graphic goes there by itself once one is picked (which places do: see
//              Graphic place in GLOSSARY.md)

import { seriesGraphicSlide } from './slides.js';

/**
 * The id of the graphic place before a Point or a Verse. It depends only on where that Point or
 * Verse sits in the Sermon Doc: the index of the paragraph it starts in, and how many Verses start
 * earlier in that paragraph (0 for a Point), so the same doc gives the same ids at any Words per Slide.
 */
export function graphicPlaceId(paragraph, earlierInParagraph = 0) {
  return `${paragraph}.${earlierInParagraph}`;
}

// The id of the graphic place after the last Slide.
const LAST_PLACE = 'end';

// Whether the graphic place between these two text Slides (null past either end) is automatic.
const isAutomatic = (slideBefore, slideAfter) =>
  Boolean(slideBefore || slideAfter) && (!slideBefore || !slideAfter || slideBefore.kind === 'point' || slideAfter.kind === 'point');

/**
 * The Slides with a Series graphic Slide in each place named in placements, and the graphic places
 * (see above): { slides, graphicPlaces }. placeBefore maps each text Slide with a place before it to that
 * place's id, and endRun gives a Slide as it is with a Series graphic after it: a Series graphic
 * ends a run of a Passage, so a Verse of one carries the Reference (see endingRun in passages.js).
 * A placement that isn't a place here is ignored, and a repeated one makes one Slide.
 */
export function placeSeriesGraphics(textSlides, { placeBefore, endRun }, placements = []) {
  const placed = new Set(placements);
  const slides = [];
  const graphicPlaces = [];
  let lastTextSlide = null; // the last Slide that isn't a Series graphic
  const addPlace = (id, next) => {
    graphicPlaces.push({ id, before: slides.length, placed: placed.has(id), automatic: isAutomatic(lastTextSlide, next) });
    if (!placed.has(id)) return;
    const previous = slides.at(-1);
    if (previous) slides[slides.length - 1] = endRun(previous);
    slides.push(seriesGraphicSlide(id));
  };
  for (const textSlide of textSlides) {
    if (placeBefore.has(textSlide)) addPlace(placeBefore.get(textSlide), textSlide);
    slides.push(textSlide);
    lastTextSlide = textSlide;
  }
  addPlace(LAST_PLACE, null);
  return { slides, graphicPlaces };
}
