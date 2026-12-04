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

// [1|2|3] Book[.] Chapter[:Verse[-[Chapter:]Verse]] [(Version) | VERSION]
const REFERENCE = new RegExp(
  '^([123])?\\s*([A-Za-z]+(?:\\s+[A-Za-z]+)*)(?:(\\.)\\s*|\\s+)(\\d+)' +
    '(?:\\s*:\\s*(\\d+)(?:\\s*[-–—]\\s*(?:(\\d+)\\s*:\\s*)?(\\d+))?)?' +
    '(?:\\s*\\(\\s*([A-Za-z0-9 ]+?)\\s*\\)|\\s+([A-Z]{2,6}))?$',
);

/**
 * { display, start, end, chapterBreaks } when the paragraph is a Marked Reference line, else null.
 * display is the Reference as written, tidied ("Matt. 5:3-4 (WEB)"); start and end are its first
 * and last verse numbers (null when chapter-only); chapterBreaks is how many chapters it goes on into.
 */
export function referenceLine(paragraph) {
  const pieces = markedPieces(paragraph);
  if (pieces.length !== 1) return null;
  const match = pieces[0].text.replace(LEADING_BULLETS, '').match(REFERENCE);
  if (!match) return null;
  const [, number, book, period, chapter, from, toChapter, to, bracketedVersion, version] = match;
  const name = [number, book.replace(/\s+/g, ' ')].filter(Boolean).join(' ');
  if (!BOOKS.has(name.toLowerCase())) return null;
  const chapterBreaks = toChapter ? Number(toChapter) - Number(chapter) : 0;
  if (chapterBreaks < 0) return null;
  const range = to ? `-${toChapter ? `${toChapter}:` : ''}${to}` : '';
  const verses = from ? `:${from}${range}` : '';
  const versionText = bracketedVersion ? ` (${bracketedVersion})` : version ? ` ${version}` : '';
  return {
    display: `${name}${period ?? ''} ${chapter}${verses}${versionText}`,
    start: from ? Number(from) : null,
    end: to ? Number(to) : from ? Number(from) : null,
    chapterBreaks,
  };
}
