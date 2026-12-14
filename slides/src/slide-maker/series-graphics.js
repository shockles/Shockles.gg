// Graphic places (where they are: see GLOSSARY.md), and the Series graphic Slides put in them.
//
// graphicPlaces, the one description of their shape; other comments point here:
// [{ id, before, placed, automatic }], every graphic place in Slide order.
//   id:     what a Series graphic placement names (see graphicPlaceId, FIRST_PLACE and LAST_PLACE below)
//   before: the index in the Slides of the Slide right after the place: its Series graphic Slide when
//           it has one, slides.length for the place after the last Slide
//   placed: whether a Series graphic Slide is there
//   automatic: whether a Series graphic goes there by itself once one is picked (which places do: see
//              Graphic place in GLOSSARY.md)

import { skipsAfterVerse } from './bible-references.js';
import { seriesGraphicSlide } from './slides.js';
import { verseNumberOf } from './verse-numbers.js';

/**
 * The id of the graphic place before a Point or a Verse, which is also that Point or Verse's own id
 * (see the Slide's id in slides.js). It depends only on where that Point or Verse sits in the Sermon
 * Doc: the index of the paragraph it starts in, and how many Verses start earlier in that paragraph
 * (0 for a Point), so the same doc gives the same ids at any Words per Slide.
 */
export function graphicPlaceId(paragraph, earlierInParagraph = 0) {
  return `${paragraph}.${earlierInParagraph}`;
}

// The id of the graphic place before the first Slide, whatever Point or Verse is first, and the id
// of the one after the last Slide. Every other place is named by the Point or Verse after it.
export const FIRST_PLACE = 'start';
export const LAST_PLACE = 'end';

// Whether the graphic place between these two text Slides (null past either end) is automatic: all
// but one inside a Passage between two Verses that follow on (same group, so two Passages with the
// same Reference side by side read as one). Where a Reference skips verses ("Matthew 2:1-12, 16-18",
// between 12 and 16) is automatic too. *(Between Passages and at a skip since 2026-12-13, the user's
// choice, so an outline's back-to-back Passages get them.)*
const isAutomatic = (slideBefore, slideAfter) =>
  Boolean(slideBefore || slideAfter) &&
  (!slideBefore || !slideAfter || slideBefore.kind === 'point' || slideAfter.kind === 'point' ||
    slideBefore.group !== slideAfter.group || endsPiece(slideBefore));

// Whether a Verse Slide is the last Verse of a piece of its Reference that skips verses after it.
function endsPiece(verseSlide) {
  const number = verseNumberOf(verseSlide);
  return number !== null && skipsAfterVerse(verseSlide.group, number);
}

/**
 * The Slides with the Series graphic Slides placements call for, and the graphic places (see above):
 * { slides, graphicPlaces }. pointsAndVerses is every Point and Verse in the edited order, removed
 * ones included: [{ id, slides, removed }] (see edits.js).
 *   - The place before the first Slide is the first place, whatever is first, so its Series graphic
 *     stays first; one placed before the Point or Verse that is now first shows there too.
 *   - Every other place is named by the Point or Verse after it, so its Series graphic moves with it.
 *   - A removed Point or Verse has no place: its Series graphic shows in the next place there is.
 *   - Two placements in one place make one Series graphic Slide, which names both.
 * A placement that isn't a place here is ignored, and a repeated one makes one Slide.
 */
export function placeSeriesGraphics(pointsAndVerses, placements = []) {
  const placed = new Set(placements);
  const slides = [];
  const graphicPlaces = [];
  let lastTextSlide = null; // the last Slide that isn't a Series graphic
  let waiting = []; // the placements before removed Points and Verses since the last place
  const addPlace = (id, next, alsoHere = []) => {
    const here = [...waiting, ...[id, ...alsoHere].filter((placement) => placed.has(placement))];
    waiting = [];
    graphicPlaces.push({ id, before: slides.length, placed: here.length > 0, automatic: isAutomatic(lastTextSlide, next) });
    if (here.length) slides.push(seriesGraphicSlide(id, here));
  };
  for (const { id, slides: own, removed } of pointsAndVerses) {
    if (removed) {
      if (placed.has(id)) waiting.push(id);
      continue;
    }
    if (lastTextSlide) addPlace(id, own[0]);
    else addPlace(FIRST_PLACE, own[0], [id]);
    slides.push(...own);
    lastTextSlide = own.at(-1);
  }
  // With every Point and Verse removed, the first place is the last.
  addPlace(LAST_PLACE, null, lastTextSlide ? [] : [FIRST_PLACE]);
  return { slides, graphicPlaces };
}
