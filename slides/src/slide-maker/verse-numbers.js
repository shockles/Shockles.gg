// Verse numbers, at the start of a paragraph and inside one.

import { numberStartsBookName } from './bible-references.js';

// A verse number at the start of a paragraph: any number, bold or plain, with or
// without a space after it, but not a numbered Point ("1."), part of a bigger
// figure ("3,000") or a reference ("3:16").
const LEADING_NUMBER = /^\s*(\d{1,3})(?![\d.]|[,:]\d)\s*/;

/**
 * { number, rest } when text starts with a verse number ("22 Men of Israel" or
 * "22Men of Israel"), rest being the text after it; otherwise null. A book's
 * number ("1 John 4:8 says…") is not a verse number.
 */
export function leadingVerseNumber(text) {
  const match = text.match(LEADING_NUMBER);
  if (!match) return null;
  const rest = text.slice(match[0].length);
  if (numberStartsBookName(match[1], rest)) return null;
  return { number: Number(match[1]), rest };
}

/**
 * The first place in `text` where verse number `number` stands on its own: not part of a bigger
 * figure, a reference or a book name ("2 Corinthians"). Returns { number, match } or null.
 */
export function innerVerseNumber(text, number) {
  const pattern = new RegExp(`(?<![\\d:])${number}(?![\\d]|[,:.]\\d)\\s*`, 'g');
  for (const match of text.matchAll(pattern)) {
    if (!numberStartsBookName(number, text.slice(match.index + match[0].length))) return { number, match };
  }
  return null;
}

/**
 * A Verse Slide's text: the verse number the doc gives it, then a space and its words ("2 but whose
 * delight…"), as the church's hand-made Slides show it. A Verse with no number in the doc (a
 * single-verse Passage, or one written without verse numbers) is just its words.
 */
export function verseSlideText(number, text) {
  return number === null ? text : `${number} ${text}`;
}

/**
 * The verse number a Verse Slide's text starts with, as verseSlideText writes it, or null (a Verse
 * with no number, any other Slide).
 */
export function verseNumberOf(slide) {
  const number = slide.kind === 'verse' ? slide.text.match(/^\d+(?= )/)?.[0] : undefined;
  return number === undefined ? null : Number(number);
}
