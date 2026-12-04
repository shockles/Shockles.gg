// Passages: a Reference line plus the Marked paragraphs after it, one Verse Slide
// per Verse, all grouped by the Reference, the Reference on the last Verse only.

import {
  LEADING_BULLETS,
  allMarkedFrom,
  excerpt,
  isMarked,
  isNumberedPoint,
  joinPieces,
  markedPieces,
  paragraphText,
  tidyLines,
} from './marked-text.js';
import { referenceLine } from './bible-references.js';
import { innerVerseNumber, leadingVerseNumber } from './verse-numbers.js';
import { addWarning, slide } from './slides.js';

/**
 * The Passage starting at paragraphs[start], or null when that paragraph isn't a
 * Reference line. Returns { slides, warnings, next }, where next is the index of
 * the first paragraph after the Passage.
 */
export function passageAt(paragraphs, start) {
  const reference = referenceLine(paragraphs[start]);
  if (!reference) return null;

  const color = colorOf(paragraphs[start]);
  let next = start + 1;
  const texts = [];
  let afterBlank = false;
  for (; next < paragraphs.length; next++) {
    const paragraph = paragraphs[next];
    if (isBlank(paragraph)) {
      afterBlank = true;
      continue;
    }
    if (!continuesPassage(paragraph, color)) break;
    const text = passageText(paragraph);
    // After a blank line, only a new verse number carries the Passage on: unnumbered text there is
    // a Point, not more of the last Verse. Before the first Verse a blank line changes nothing.
    if (afterBlank && texts.length && !leadingVerseNumber(text.text)) break;
    texts.push(text);
    afterBlank = false;
  }

  const verses = splitVerses(texts, reference);
  const slides = verses.map((verse, i) =>
    slide('verse', verse.text, reference.display, i === verses.length - 1 ? reference.display : null),
  );
  const warnings = [];
  for (const text of texts.filter((t) => t.joined)) {
    // Unmarked words sat between Marked ones; the guess is that the Marked parts belong together.
    const concerned = slides.filter((_, i) => verses[i].from.includes(text));
    addWarning(warnings, `Separate pieces of Marked text in one line were joined into one Verse; check it reads right: “${excerpt(text.text)}”`, concerned);
  }
  for (const warning of passageWarnings(verses, reference)) addWarning(warnings, warning, slides);
  return { slides, warnings, next };
}

// Warnings when the Verses found don't match the Reference's range.
function passageWarnings(verses, reference) {
  const { display, start, end, chapterBreaks } = reference;
  if (!verses.length) return [`${display} has no Verses after it.`];
  if (verses.every((verse) => verse.number === null)) {
    const severalVerses = start !== null && (end > start || chapterBreaks > 0);
    return severalVerses ? [`${display}: the doc has no verse numbers, so the Passage is one Slide.`] : [];
  }
  if (start === null) return []; // chapter-only: no range to compare with
  const numbers = verses.map((verse) => verse.number ?? start);
  if (matchesRange(numbers, reference)) return [];
  return [`${display}: the verse numbers in the doc (${numbers.join(', ')}) don’t match the Reference.`];
}

// Whether verse numbers run from the Reference's first verse to its last, one at a time, starting
// again at 1 at each new chapter of a Reference across chapters ("John 3:36-4:2": 36, 1, 2).
function matchesRange(numbers, { start, end, chapterBreaks }) {
  if (numbers[0] !== start || numbers.at(-1) !== end) return false;
  let breaks = 0;
  for (let i = 1; i < numbers.length; i++) {
    if (numbers[i] === numbers[i - 1] + 1) continue;
    if (numbers[i] === 1 && breaks < chapterBreaks) breaks++;
    else return false;
  }
  return breaks === chapterBreaks;
}

// --- Where a Passage ends ---

// A paragraph with no visible text, Marked, unmarked or empty (Google Docs exports blank lines as
// empty paragraphs). Inside a Passage these are skipped between Verses.
function isBlank(paragraph) {
  return paragraphText(paragraph).trim() === '';
}

// The paragraph is Marked text in the Passage's color, and isn't a Reference line
// or a numbered Point.
function continuesPassage(paragraph, color) {
  if (!markedPieces(paragraph).length) return false;
  if (colorOf(paragraph) !== color) return false;
  if (referenceLine(paragraph)) return false;
  if (isNumberedPoint(paragraph)) return false;
  return true;
}

// A Passage paragraph's text, { text, joined }: its Marked text without leading bullet dashes,
// except that a leading verse number is kept even when it isn't colored. joined says whether
// separate pieces of Marked text (with unmarked words between them) were joined into one.
function passageText(paragraph) {
  const verseStart = verseTextStart(paragraph);
  if (verseStart && allMarkedFrom(paragraph, verseStart)) {
    return { text: paragraphText(paragraph).trim().replace(LEADING_BULLETS, ''), joined: false };
  }
  if (verseStart) {
    const number = paragraphText(paragraph).slice(0, verseStart).replace(LEADING_BULLETS, '').trim();
    const pieces = markedPieces(textFrom(paragraph, verseStart));
    return { text: `${number} ${joinPieces(pieces)}`, joined: pieces.length > 1 };
  }
  const pieces = markedPieces(paragraph);
  return { text: joinPieces(pieces).replace(LEADING_BULLETS, ''), joined: pieces.length > 1 };
}

// The paragraph from character `offset` on.
function textFrom(paragraph, offset) {
  const runs = [];
  let start = 0;
  for (const run of paragraph.runs) {
    const end = start + run.text.length;
    if (end > offset) runs.push({ ...run, text: run.text.slice(Math.max(0, offset - start)) });
    start = end;
  }
  return { ...paragraph, runs };
}

// Where the verse text starts in a paragraph that starts with a verse number (after any indent,
// bullet dashes and the number), or 0 when it doesn't start with one.
function verseTextStart(paragraph) {
  const whole = paragraphText(paragraph);
  const indent = whole.match(/^\s*/)[0].length;
  const bullets = whole.slice(indent).match(LEADING_BULLETS)?.[0].length ?? 0;
  const leading = leadingVerseNumber(whole.slice(indent + bullets));
  return leading ? whole.length - leading.rest.length : 0;
}

// The color of a paragraph's Marked text, or 'mixed' when it has more than one. A leading verse
// number doesn't count: it is often in another shade, or not colored at all.
function colorOf(paragraph) {
  const verseStart = verseTextStart(paragraph);
  const colors = new Set();
  let start = 0;
  for (const run of paragraph.runs) {
    const end = start + run.text.length;
    if (end > verseStart && isMarked(run) && run.text.slice(Math.max(0, verseStart - start)).trim() !== '') {
      colors.add(`${run.color ?? ''}/${run.highlight ?? ''}`);
    }
    start = end;
  }
  return colors.size === 1 ? [...colors][0] : 'mixed';
}

// --- Verses ---

/**
 * The Passage's Verses, [{ number, text, from }], from its paragraphs' texts (see passageText).
 * number is null for text before any verse number; from lists the paragraph texts in the Verse.
 */
function splitVerses(texts, reference) {
  const verses = [];
  let chapterBreaks = 0;
  for (const entry of texts) {
    const { text } = entry;
    const leading = leadingVerseNumber(text);
    let rest = text;
    if (leading) {
      if (leading.number < (verses.at(-1)?.number ?? 0)) chapterBreaks++;
      verses.push({ number: leading.number, text: '', from: [] });
      rest = leading.rest;
    } else if (verses.length) {
      // No verse number: the current Verse goes on, on a new line (poetry).
      verses.at(-1).text += '\n';
    } else {
      verses.push({ number: null, text: '', from: [] });
    }
    const firstVerse = verses.length - 1;
    // Inside the paragraph, only the next expected number starts a new Verse: the next verse, or
    // verse 1 when the Reference goes on into another chapter.
    for (;;) {
      const current = verses.at(-1);
      const expected = [(current.number ?? reference.start ?? 1) + 1];
      if (chapterBreaks < reference.chapterBreaks) expected.push(1);
      const inner = expected
        .map((number) => innerVerseNumber(rest, number))
        .filter(Boolean)
        .sort((a, b) => a.match.index - b.match.index)[0];
      if (!inner) break;
      if (inner.number === 1) chapterBreaks++;
      current.text += rest.slice(0, inner.match.index);
      verses.push({ number: inner.number, text: '', from: [] });
      rest = rest.slice(inner.match.index + inner.match[0].length);
    }
    verses.at(-1).text += rest;
    for (const verse of verses.slice(firstVerse)) verse.from.push(entry);
  }
  return verses.map((verse) => ({ ...verse, text: tidyLines(verse.text) }));
}
