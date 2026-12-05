// Loose verses: a Marked paragraph that starts with a verse number but isn't in
// a Passage, such as a verse quoted again in a bulleted list. One Verse Slide per
// verse in it ("19 … 20 …"), no Reference, one Warning each.

import { LEADING_BULLETS, excerpt, isNumberedPoint, joinPieces, tidyLines, tidyVerseText } from './marked-text.js';
import { innerVerseNumber, leadingVerseNumber, verseSlideText } from './verse-numbers.js';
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
  const verses = splitAtNextNumbers(leading.number, leading.rest).filter((verse) => verse.text);
  if (!verses.length) return null;
  const slides = [];
  const warnings = [];
  for (const verse of verses) {
    const made = slide('verse', verseSlideText(verse.number, verse.text), LOOSE_VERSE_GROUP);
    slides.push(made);
    addWarning(
      warnings,
      `A Loose verse (${verse.number}) with no Reference line above it got a Slide with no Reference; check it: “${excerpt(verse.text)}”`,
      [made],
    );
  }
  return { slides, warnings };
}

// The verses in text that starts with verse `number`: each next number found in turn starts a new one.
function splitAtNextNumbers(number, text) {
  const verses = [];
  let rest = text;
  for (;;) {
    const inner = innerVerseNumber(rest, number + 1);
    if (!inner) break;
    verses.push({ number, text: tidyVerseText(tidyLines(rest.slice(0, inner.match.index))) });
    number = inner.number;
    rest = rest.slice(inner.match.index + inner.match[0].length);
  }
  verses.push({ number, text: tidyVerseText(tidyLines(rest)) });
  return verses;
}
