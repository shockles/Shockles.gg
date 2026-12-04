// Bible book names and Reference lines.

import { LEADING_BULLETS, markedPieces } from './marked-text.js';

// Book names and common abbreviations as a Sermon Doc might write them (lower case, without a
// trailing period), so that a Point like "Week 3" is never mistaken for a Reference.
const BOOKS = new Set(
  [
    'Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy', 'Joshua', 'Judges', 'Ruth',
    '1 Samuel', '2 Samuel', '1 Kings', '2 Kings', '1 Chronicles', '2 Chronicles', 'Ezra',
    'Nehemiah', 'Esther', 'Job', 'Psalm', 'Psalms', 'Proverbs', 'Ecclesiastes',
    'Song of Solomon', 'Song of Songs', 'Song', 'Isaiah', 'Jeremiah', 'Lamentations', 'Ezekiel',
    'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadiah', 'Jonah', 'Micah', 'Nahum', 'Habakkuk',
    'Zephaniah', 'Haggai', 'Zechariah', 'Malachi',
    'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians', '2 Corinthians',
    'Galatians', 'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians', '2 Thessalonians',
    '1 Timothy', '2 Timothy', 'Titus', 'Philemon', 'Hebrews', 'James', '1 Peter', '2 Peter',
    '1 John', '2 John', '3 John', 'Jude', 'Revelation',
    // Abbreviations
    'Gen', 'Ex', 'Exod', 'Lev', 'Num', 'Deut', 'Josh', 'Judg', '1 Sam', '2 Sam', '1 Kgs', '2 Kgs',
    '1 Chr', '2 Chr', '1 Chron', '2 Chron', 'Neh', 'Esth', 'Ps', 'Psa', 'Pss', 'Prov', 'Eccl',
    'Eccles', 'Isa', 'Jer', 'Lam', 'Ezek', 'Dan', 'Hos', 'Obad', 'Mic', 'Nah', 'Hab', 'Zeph', 'Hag',
    'Zech', 'Mal',
    'Matt', 'Mt', 'Mk', 'Mrk', 'Lk', 'Jn', 'Rom', '1 Cor', '2 Cor', 'Gal', 'Eph', 'Phil', 'Col',
    '1 Thess', '2 Thess', '1 Tim', '2 Tim', 'Tit', 'Phlm', 'Philem', 'Heb', 'Jas', '1 Pet', '2 Pet',
    '1 Jn', '2 Jn', '3 Jn', 'Rev',
  ].map((book) => book.toLowerCase()),
);

/** Whether some text is a book's name or abbreviation ("Matt", "1 Cor"), in any case. */
export function isBookName(name) {
  return BOOKS.has(name.replace(/\s+/g, ' ').toLowerCase());
}

/**
 * Whether a number and the text after it name a book ("1 John", "2 Corinthians"), so the number
 * isn't a verse number.
 */
export function numberStartsBookName(number, textAfter) {
  const word = textAfter.match(/^[A-Za-z]+/)?.[0];
  return !!word && BOOKS.has(`${number} ${word}`.toLowerCase());
}

// [1|2|3] Book[.] Chapter[:Verse[-[Chapter:]Verse][; Verse[-Verse]]...]
const BOOK_AND_VERSES =
  '([123])?\\s*([A-Za-z]+(?:\\s+[A-Za-z]+)*)(?:(\\.)\\s*|\\s+)(\\d+)' +
  '(?:\\s*:\\s*(\\d+)(?:\\s*[-–—]\\s*(?:(\\d+)\\s*:\\s*)?(\\d+))?' +
  '((?:\\s*;\\s*\\d+(?:\\s*[-–—]\\s*\\d+)?)*))?';

// A whole line: the Reference, then an optional (Version) or VERSION.
const REFERENCE = new RegExp(`^${BOOK_AND_VERSES}(?:\\s*\\(\\s*([A-Za-z0-9 ]+?)\\s*\\)|\\s+([A-Z]{2,6}))?$`);

// The start of a line that goes straight on into verse text: a quotation mark or a verse number.
const REFERENCE_BEFORE_VERSE = new RegExp(`^${BOOK_AND_VERSES}\\s+(?=["“‘']|\\d)`);

/**
 * { display, start, end, chapterBreaks, skips } when the paragraph is a Marked Reference line, else
 * null. display is the Reference as written, tidied ("Matt. 5:3-4 (WEB)"); start and end are its
 * first and last verse numbers (null when chapter-only); chapterBreaks is how many chapters it goes
 * on into; skips maps the last verse of each piece before a semicolon to the first verse of the next
 * ("John 16:7; 12-13": { 7: 12 }).
 */
export function referenceLine(paragraph) {
  const pieces = markedPieces(paragraph);
  if (pieces.length !== 1) return null;
  return toReference(pieces[0].text.replace(LEADING_BULLETS, '').match(REFERENCE));
}

/**
 * { reference, rest } when Marked text starts with a Reference and goes straight on into its first
 * Verse ("Galatians 2:19 “For I…”", "John 3:16 16 For God…"), rest being the verse text; else null.
 */
export function referenceBeforeVerse(text) {
  const match = text.replace(LEADING_BULLETS, '').match(REFERENCE_BEFORE_VERSE);
  const reference = toReference(match);
  return reference && { reference, rest: text.replace(LEADING_BULLETS, '').slice(match[0].length) };
}

function toReference(match) {
  if (!match) return null;
  const [, number, book, period, chapter, from, toChapter, to, morePieces, bracketedVersion, version] = match;
  const name = [number, book.replace(/\s+/g, ' ')].filter(Boolean).join(' ');
  if (!BOOKS.has(name.toLowerCase())) return null;
  const chapterBreaks = toChapter ? Number(toChapter) - Number(chapter) : 0;
  if (chapterBreaks < 0) return null;
  const pieces = [...(morePieces ?? '').matchAll(/(\d+)(?:\s*[-–—]\s*(\d+))?/g)].map(([, a, b]) => [Number(a), Number(b ?? a)]);
  if (pieces.length && chapterBreaks > 0) return null;
  const range = to ? `-${toChapter ? `${toChapter}:` : ''}${to}` : '';
  const more = pieces.map(([a, b]) => `; ${a}${b !== a ? `-${b}` : ''}`).join('');
  const verses = from ? `:${from}${range}${more}` : '';
  const versionText = bracketedVersion ? ` (${bracketedVersion})` : version ? ` ${version}` : '';
  const firstEnd = to ? Number(to) : from ? Number(from) : null;
  const skips = {};
  let last = firstEnd;
  for (const [a, b] of pieces) {
    if (a <= last) return null;
    skips[last] = a;
    last = b;
  }
  return {
    display: `${name}${period ?? ''} ${chapter}${verses}${versionText}`,
    start: from ? Number(from) : null,
    end: last,
    chapterBreaks,
    skips,
  };
}

// A piece of a list that only carries on the passage before it ("25–27" in "John 18:15–18, 25–27").
const MORE_VERSES = /^\d+(?:\s*:\s*\d+)?(?:\s*[-–—]\s*\d+)?$/;

/**
 * The lines of a list of passages from more than one book, as written, one passage per line
 * ("Matthew 26:69–75, Mark 14:66–72, John 18:15–18, 25–27"); null when the text is anything else.
 */
export function referenceListLines(text) {
  // Parts and the separators between them, alternately: ["John 16:7", ";", "12-13", ",", …].
  const split = text.trim().split(/\s*([,;])\s*/);
  const lines = [];
  const books = new Set();
  for (let i = 0; i < split.length; i += 2) {
    const part = split[i].trim();
    if (!part) continue;
    const reference = toReference(part.match(REFERENCE));
    if (reference) {
      books.add(reference.display.replace(/\.?\s+\d.*$/, '').toLowerCase());
      lines.push(part);
    } else if (lines.length && MORE_VERSES.test(part)) {
      lines[lines.length - 1] += `${split[i - 1]} ${part}`;
    } else {
      return null;
    }
  }
  return books.size > 1 ? lines : null;
}
