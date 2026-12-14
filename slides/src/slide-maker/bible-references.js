// Bible book names and Reference lines.

import { LEADING_BULLETS, markedPieces } from './marked-text.js';

// Each book's USFM code (the code Bible services name it by), its name, and the other names and
// abbreviations a Sermon Doc might write for it. Only these are books, so that a Point like "Week 3"
// is never mistaken for a Reference.
const BOOK_TABLE = [
  ['GEN', 'Genesis', 'Gen'], ['EXO', 'Exodus', 'Ex', 'Exod'], ['LEV', 'Leviticus', 'Lev'],
  ['NUM', 'Numbers', 'Num'], ['DEU', 'Deuteronomy', 'Deut'], ['JOS', 'Joshua', 'Josh'],
  ['JDG', 'Judges', 'Judg'], ['RUT', 'Ruth'], ['1SA', '1 Samuel', '1 Sam'], ['2SA', '2 Samuel', '2 Sam'],
  ['1KI', '1 Kings', '1 Kgs'], ['2KI', '2 Kings', '2 Kgs'], ['1CH', '1 Chronicles', '1 Chr', '1 Chron'],
  ['2CH', '2 Chronicles', '2 Chr', '2 Chron'], ['EZR', 'Ezra'], ['NEH', 'Nehemiah', 'Neh'],
  ['EST', 'Esther', 'Esth'], ['JOB', 'Job'], ['PSA', 'Psalm', 'Psalms', 'Ps', 'Psa', 'Pss'],
  ['PRO', 'Proverbs', 'Prov'], ['ECC', 'Ecclesiastes', 'Eccl', 'Eccles'],
  ['SNG', 'Song of Solomon', 'Song of Songs', 'Song'], ['ISA', 'Isaiah', 'Isa'], ['JER', 'Jeremiah', 'Jer'],
  ['LAM', 'Lamentations', 'Lam'], ['EZK', 'Ezekiel', 'Ezek'], ['DAN', 'Daniel', 'Dan'], ['HOS', 'Hosea', 'Hos'],
  ['JOL', 'Joel'], ['AMO', 'Amos'], ['OBA', 'Obadiah', 'Obad'], ['JON', 'Jonah'], ['MIC', 'Micah', 'Mic'],
  ['NAM', 'Nahum', 'Nah'], ['HAB', 'Habakkuk', 'Hab'], ['ZEP', 'Zephaniah', 'Zeph'], ['HAG', 'Haggai', 'Hag'],
  ['ZEC', 'Zechariah', 'Zech'], ['MAL', 'Malachi', 'Mal'],
  ['MAT', 'Matthew', 'Matt', 'Mt'], ['MRK', 'Mark', 'Mk', 'Mrk'], ['LUK', 'Luke', 'Lk'], ['JHN', 'John', 'Jn'],
  ['ACT', 'Acts'], ['ROM', 'Romans', 'Rom'], ['1CO', '1 Corinthians', '1 Cor'], ['2CO', '2 Corinthians', '2 Cor'],
  ['GAL', 'Galatians', 'Gal'], ['EPH', 'Ephesians', 'Eph'], ['PHP', 'Philippians', 'Phil'],
  ['COL', 'Colossians', 'Col'], ['1TH', '1 Thessalonians', '1 Thess'], ['2TH', '2 Thessalonians', '2 Thess'],
  ['1TI', '1 Timothy', '1 Tim'], ['2TI', '2 Timothy', '2 Tim'], ['TIT', 'Titus', 'Tit'],
  ['PHM', 'Philemon', 'Phlm', 'Philem'], ['HEB', 'Hebrews', 'Heb'], ['JAS', 'James', 'Jas'],
  ['1PE', '1 Peter', '1 Pet'], ['2PE', '2 Peter', '2 Pet'], ['1JN', '1 John', '1 Jn'], ['2JN', '2 John', '2 Jn'],
  ['3JN', '3 John', '3 Jn'], ['JUD', 'Jude'], ['REV', 'Revelation', 'Rev'],
];

// Every name and abbreviation (lower case, without a trailing period) to its book: { code, name }.
const BOOKS = new Map(
  BOOK_TABLE.flatMap(([code, name, ...others]) => [name, ...others].map((written) => [written.toLowerCase(), { code, name }])),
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

// [1|2|3] Book[.] Chapter[:Verse[-[Chapter:]Verse][; Verse[-Verse]]...], each piece after a semicolon or comma
const BOOK_AND_VERSES =
  '([123])?\\s*([A-Za-z]+(?:\\s+[A-Za-z]+)*)(?:(\\.)\\s*|\\s+)(\\d+)' +
  '(?:\\s*:\\s*(\\d+)(?:\\s*[-–—]\\s*(?:(\\d+)\\s*:\\s*)?(\\d+))?' +
  '((?:\\s*[;,]\\s*\\d+(?:\\s*[-–—]\\s*\\d+)?)*))?';

// A whole line: the Reference, then an optional (Version) or VERSION, perhaps with its ® ("NIV®").
const REFERENCE = new RegExp(`^${BOOK_AND_VERSES}(?:\\s*\\(\\s*([A-Za-z0-9 ]+?®?)\\s*\\)|\\s+([A-Z]{2,6}®?))?$`);

// The start of a line that goes straight on into verse text: a quotation mark or a verse number.
const REFERENCE_BEFORE_VERSE = new RegExp(`^${BOOK_AND_VERSES}\\s+(?=["“‘']|\\d)`);

/**
 * { display, written, version, book, chapter, start, end, chapterBreaks, skips } when the paragraph
 * is a Marked Reference line, else null. display is the Reference as written, tidied ("Matt. 5:3-4
 * (WEB)"); written is display without its version ("Matt. 5:3-4") and version the version as written
 * ("WEB"), or null; book is { code, name }, the book's USFM code and name ("MAT", "Matthew");
 * chapter is its first chapter's number; start and end are its first and last verse numbers (null
 * when chapter-only); chapterBreaks is how many chapters it goes on into; skips maps the last verse
 * of each piece before a semicolon or comma to the first verse of the next ("John 16:7; 12-13": { 7: 12 }).
 * pieces is each piece of verses of one chapter as [first, last, separator before it] (the first's
 * separator ''), empty when chapter-only or across chapters; beforeVerses is display up to its verses
 * ("Matt. 5:") and versionText its version as written after them (" (WEB)"), or ''.
 */
export function referenceLine(paragraph) {
  const pieces = markedPieces(paragraph);
  if (pieces.length !== 1) return null;
  return wholeLineReference(pieces[0].text.replace(LEADING_BULLETS, ''));
}

/** The Reference a whole line of text is, as referenceLine gives it, or null when it is anything else. */
export function wholeLineReference(text) {
  return toReference(text.match(REFERENCE));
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

/** Whether a verse number falls between the pieces of a Reference (9 in "John 16:7; 12-13" or "John 16:7, 12-13"). */
export function inSkippedGap(number, { skips }) {
  return Object.entries(skips).some(([before, after]) => number > Number(before) && number < after);
}

/** Whether the Reference written in text skips verses right after this verse (7 in "John 16:7; 12-13"). */
export function skipsAfterVerse(text, number) {
  return number in (wholeLineReference(text)?.skips ?? {});
}

/**
 * The Reference written in text naming only its pieces that verses first to last fall in ("Matthew
 * 2:16-18" of "Matthew 2:1-12, 16-18" for 16 to 18), its version kept; text as it is when the
 * Reference has one piece or those verses fall in every piece.
 */
export function referenceForVerses(text, first, last) {
  const reference = wholeLineReference(text);
  if (!reference || reference.pieces.length < 2) return text;
  const kept = reference.pieces.filter(([a, b]) => b >= first && a <= last);
  if (!kept.length || kept.length === reference.pieces.length) return text;
  const verses = kept.map(([a, b, separator], i) => `${i ? `${separator} ` : ''}${a}${b !== a ? `-${b}` : ''}`).join('');
  return `${reference.beforeVerses}${verses}${reference.versionText}`;
}

function toReference(match) {
  if (!match) return null;
  const [, number, book, period, chapter, from, toChapter, to, morePieces, bracketedVersion, version] = match;
  const name = [number, book.replace(/\s+/g, ' ')].filter(Boolean).join(' ');
  const bookFound = BOOKS.get(name.toLowerCase());
  if (!bookFound) return null;
  const chapterBreaks = toChapter ? Number(toChapter) - Number(chapter) : 0;
  if (chapterBreaks < 0) return null;
  const pieces = [...(morePieces ?? '').matchAll(/([;,])\s*(\d+)(?:\s*[-–—]\s*(\d+))?/g)].map(([, separator, a, b]) => [Number(a), Number(b ?? a), separator]);
  if (pieces.length && chapterBreaks > 0) return null;
  const range = to ? `-${toChapter ? `${toChapter}:` : ''}${to}` : '';
  const more = pieces.map(([a, b, separator]) => `${separator} ${a}${b !== a ? `-${b}` : ''}`).join('');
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
  const written = `${name}${period ?? ''} ${chapter}${verses}`;
  const firstPiece = from && !toChapter ? [[Number(from), firstEnd, '']] : [];
  return {
    display: `${written}${versionText}`,
    written,
    version: bracketedVersion ?? version ?? null,
    book: bookFound,
    chapter: Number(chapter),
    start: from ? Number(from) : null,
    end: last,
    chapterBreaks,
    skips,
    pieces: [...firstPiece, ...pieces],
    beforeVerses: `${name}${period ?? ''} ${chapter}:`,
    versionText,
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
