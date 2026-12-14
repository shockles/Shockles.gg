// Passages: a Reference line plus the Marked paragraphs after it, one Verse Slide
// per Verse, all grouped by the Reference, the Reference on the last Verse of each run (see endRuns).

import {
  LEADING_BULLETS,
  allMarkedFrom,
  excerpt,
  isNumberedPoint,
  joinPieces,
  markedColor,
  markedPieces,
  paragraphText,
  tidyLines,
  tidyVerseText,
} from './marked-text.js';
import { inSkippedGap, referenceBeforeVerse, referenceForVerses, referenceLine } from './bible-references.js';
import { innerVerseNumber, leadingVerseNumber, verseNumberOf, verseSlideText } from './verse-numbers.js';
import { addWarning, slide } from './slides.js';
import { graphicPlaceId } from './series-graphics.js';
import { sentenceSlides } from './points.js';
import { isCue } from './cues.js';

/**
 * The Passage starting at paragraphs[start], or null when that paragraph isn't a
 * Reference line. Returns a run of it: { slides, warnings, next, reference, verses, places }, where
 * next is the index of the first paragraph after the run and places[i] is the id of the graphic place
 * before slides[i], or null where there is none (inside a Passage without verse numbers). Verses
 * without verse numbers are split at sentence breaks into Slides of at most wordsPerSlide words.
 * Warnings about the Passage as a whole wait for passageEndWarnings, because a Passage can pick up
 * again later (see passageResumedAt).
 */
export function passageAt(paragraphs, start, wordsPerSlide) {
  const paragraph = paragraphs[start];
  const reference = referenceLine(paragraph);
  if (reference) return passageRun(paragraphs, start + 1, colorOf(paragraph), reference, wordsPerSlide);
  // A Reference that goes straight on into its first Verse on the same line.
  if (!markedPieces(paragraph).length || isNumberedPoint(paragraph)) return null;
  const { text, joined } = passageText(paragraph);
  const sameLine = referenceBeforeVerse(text);
  if (!sameLine) return null;
  return passageRun(paragraphs, start + 1, colorOf(paragraph), sameLine.reference, wordsPerSlide, { text: sameLine.rest, joined, paragraph: start });
}

/**
 * The Passage picking up again at paragraphs[start] after speaker notes, or null. It does when the
 * paragraph starts with a verse number higher than the Passage's last Verse and inside its
 * Reference, whatever its color. passage is { reference, verses } so far. Returns a run, as
 * passageAt does.
 */
export function passageResumedAt(paragraphs, start, passage, wordsPerSlide) {
  const paragraph = paragraphs[start];
  const { reference } = passage;
  if (reference.start === null || reference.chapterBreaks > 0) return null;
  if (!markedPieces(paragraph).length || referenceLine(paragraph) || isNumberedPoint(paragraph)) return null;
  const leading = leadingVerseNumber(passageText(paragraph).text);
  if (!leading) return null;
  // A Passage written without verse numbers already covers its whole Reference.
  if (passage.verses.length && passage.verses.every((verse) => verse.number === null)) return null;
  const last = passage.verses.findLast((verse) => verse.number !== null)?.number ?? reference.start - 1;
  if (leading.number <= last || leading.number > reference.end || inSkippedGap(leading.number, reference)) return null;
  return passageRun(paragraphs, start, colorOf(paragraph), reference, wordsPerSlide);
}

/**
 * The Warnings about a whole Passage, once it is over: its Verses against its Reference's range.
 * wordsPerSlide is the Words per Slide its runs were split by.
 */
export function passageEndWarnings({ reference, verses }, wordsPerSlide) {
  return passageWarnings(verses, reference, wordsPerSlide);
}

/**
 * The Slides, with the Reference on each Verse of a Passage that ends a run of it. runOf maps each
 * Passage's Verse Slide to where the Sermon Doc has it: { run, at }, run being the run (passageAt or
 * passageResumedAt) it was found in and at its place in the doc's Slides. A Verse carries its run on
 * into the next Slide only when that Slide is a Verse from the same run that comes later in the doc;
 * anything else ends the run: speaker notes in the doc, a Series graphic, the end, or a move. So
 * removing a Verse from the middle of a run doesn't split it, and moving a Verse ahead of an earlier
 * one does. The one place this rule lives. Which pieces of the Reference a run names is decided by
 * referenceForVerses (see bible-references.js).
 */
export function endRuns(slides, runOf) {
  let runStart = 0;
  return slides.map((verseSlide, i) => {
    const here = runOf.get(verseSlide);
    if (!here) return verseSlide;
    const previous = runOf.get(slides[i - 1]);
    if (!(previous?.run === here.run && previous.at < here.at)) runStart = i;
    const next = runOf.get(slides[i + 1]);
    return next?.run === here.run && next.at > here.at ? verseSlide : endingRun(verseSlide, slides.slice(runStart, i + 1));
  });
}

// A Passage's Verse Slide as it is when it ends a run of the Passage: carrying the Reference, which
// its group already names. When the Reference skips verses ("Matthew 2:1-12, 16-18") and the run
// holds only some of its pieces (a Series graphic between them), it names only those ("Matthew 2:16-18").
function endingRun(verseSlide, run) {
  const numbers = run.map(verseNumberOf).filter((number) => number !== null);
  const reference = numbers.length ? referenceForVerses(verseSlide.group, Math.min(...numbers), Math.max(...numbers)) : verseSlide.group;
  return { ...verseSlide, reference };
}


// One run of a Passage: the paragraphs from `from` on that carry it, one Verse Slide per Verse
// (which of them carry the Reference: see endRuns).
// firstText, when given, is the start of the run's first Verse from the Reference's own line.
function passageRun(paragraphs, from, color, reference, wordsPerSlide, firstText = null) {
  let next = from;
  const texts = firstText ? [firstText] : [];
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
    texts.push({ ...text, paragraph: next });
    afterBlank = false;
  }

  let verses = splitVerses(texts, reference);
  let places = verseGraphicPlaces(verses);
  if (verses.length === 1 && verses[0].number === null && !isSingleVerse(reference)) {
    // Several verses with no verse numbers at all: split at sentence breaks like a long Point.
    verses = sentenceSlides(verses[0].text, wordsPerSlide).map((text) => ({ ...verses[0], text }));
    // Its one graphic place is before its first Slide: its sentence breaks move with the Words per Slide.
    places = verses.map((_, i) => (i === 0 ? places[0] : null));
  }
  const slides = verses.map((verse) => slide('verse', verseSlideText(verse.number, verse.text), reference.display));
  const warnings = [];
  for (const text of texts.filter((t) => t.joined)) {
    // Unmarked words sat between Marked ones; the guess is that the Marked parts belong together.
    const concerned = slides.filter((_, i) => verses[i].from.includes(text));
    addWarning(warnings, `Separate pieces of Marked text in one line were joined into one Verse; check it reads right: “${excerpt(text.text)}”`, concerned);
  }
  return { slides, warnings, next, reference, verses, places };
}

// The graphic place before each Verse, named by the paragraph the Verse starts in and how many
// Verses start earlier in that paragraph.
function verseGraphicPlaces(verses) {
  return verses.map((verse, i) => {
    const earlierInParagraph = verses.slice(0, i).filter((earlier) => earlier.from[0] === verse.from[0]).length;
    return graphicPlaceId(verse.from[0].paragraph, earlierInParagraph);
  });
}

// A Reference naming one verse ("Joshua 1:8"), which is one Slide however long.
function isSingleVerse({ start, end, chapterBreaks }) {
  return start !== null && end === start && chapterBreaks === 0;
}

// Warnings when the Verses found don't match the Reference's range.
function passageWarnings(verses, reference, wordsPerSlide) {
  const { display, start, end, chapterBreaks } = reference;
  if (!verses.length) return [`${display} has no Verses after it.`];
  if (verses.every((verse) => verse.number === null)) {
    const severalVerses = start !== null && (end > start || chapterBreaks > 0);
    if (verses.length > 1) {
      return [`${display}: the doc has no verse numbers, so the Passage was split into ${verses.length} Slides at sentence breaks to fit ${wordsPerSlide} Words per Slide; check the breaks.`];
    }
    return severalVerses ? [`${display}: the doc has no verse numbers, so the Passage is one Slide.`] : [];
  }
  if (start === null) return []; // chapter-only: no range to compare with
  const numbers = verses.map((verse) => verse.number ?? start);
  if (matchesRange(numbers, reference)) return [];
  return [`${display}: the verse numbers in the doc (${numbers.join(', ')}) don’t match the Reference.`];
}

// Whether verse numbers run from the Reference's first verse to its last, one at a time, starting
// again at 1 at each new chapter of a Reference across chapters ("John 3:36-4:2": 36, 1, 2).
// A Reference with semicolons jumps from each piece to the next ("John 16:7; 12-13": 7, 12, 13).
function matchesRange(numbers, { start, end, chapterBreaks, skips }) {
  if (numbers[0] !== start || numbers.at(-1) !== end) return false;
  let breaks = 0;
  for (let i = 1; i < numbers.length; i++) {
    if (numbers[i] === numbers[i - 1] + 1 || numbers[i] === skips[numbers[i - 1]]) continue;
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

// The paragraph is Marked text in the Passage's color, and isn't a Cue and doesn't start another
// Passage or a numbered Point.
function continuesPassage(paragraph, color) {
  const pieces = markedPieces(paragraph);
  if (!pieces.length || isCue(pieces)) return false;
  if (colorOf(paragraph) !== color) return false;
  if (referenceLine(paragraph) || referenceBeforeVerse(passageText(paragraph).text)) return false;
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
  return markedColor(paragraph, verseTextStart(paragraph));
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
      const number = current.number ?? reference.start ?? 1;
      const expected = [number + 1];
      if (reference.skips[number]) expected.push(reference.skips[number]);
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
  return verses.map((verse) => ({ ...verse, text: tidyVerseText(tidyLines(verse.text)) }));
}
