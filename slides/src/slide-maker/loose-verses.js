// Loose verses: a Marked paragraph that starts with a verse number but isn't in
// a Passage, such as a verse quoted again in a bulleted list. One Verse Slide,
// no Reference, one Warning.

import { LEADING_BULLETS, excerpt, isNumberedPoint, joinPieces, tidyLines } from './marked-text.js';
import { leadingVerseNumber } from './verse-numbers.js';
import { addWarning, slide } from './slides.js';

const LOOSE_VERSE_GROUP = 'Verse';

/**
 * { slides, warnings } for a Loose verse, or null when the paragraph isn't one
 * (no verse number once bullet dashes are stripped, or a numbered Point).
 */
export function looseVerseAt(paragraph, pieces) {
  if (isNumberedPoint(paragraph)) return null;
  const leading = leadingVerseNumber(joinPieces(pieces).replace(LEADING_BULLETS, ''));
  if (!leading) return null;
  const text = tidyLines(leading.rest);
  if (!text) return null;
  const slides = [slide('verse', text, LOOSE_VERSE_GROUP)];
  const warnings = [];
  addWarning(
    warnings,
    `A Loose verse (${leading.number}) with no Reference line above it got a Slide with no Reference; check it: “${excerpt(text)}”`,
    slides,
  );
  return { slides, warnings };
}
