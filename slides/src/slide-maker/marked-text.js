// Which text in a Sermon Doc is Marked, the pieces of Marked text in a paragraph, and the small
// rules about Marked text that Points, Passages and Loose verses share.

const BLACK = '000000';
const WHITE = 'FFFFFF';

// Marked: a text color that isn't black or automatic, or a highlight color.
// (The Doc reader reports automatic as null.) A white highlight shows nothing,
// so it doesn't count.
export function isMarked(run) {
  const colored = run.color !== null && run.color !== BLACK;
  return colored || visibleHighlight(run) !== null;
}

/** A run's highlight color, or null when it has none or only a white one, which shows nothing. */
export function visibleHighlight(run) {
  return run.highlight === WHITE ? null : run.highlight;
}

/**
 * The pieces of Marked text in a paragraph, in order: [{ text, runs }].
 *
 * Consecutive Marked runs join into one piece. Uncolored runs that are only
 * whitespace don't break a piece (the space between two colored words is often
 * left uncolored); any other uncolored text does. Each piece's text is trimmed,
 * and pieces that are only whitespace are dropped, so stray Marked spaces vanish.
 * `runs` are the piece's runs (whitespace included), for rules that need to look
 * at color or bold.
 */
export function markedPieces(paragraph) {
  const pieces = [];
  let current = null;
  let pendingWhitespace = [];
  for (const run of paragraph.runs) {
    if (isMarked(run)) {
      if (!current) pieces.push((current = { runs: [] }));
      current.runs.push(...pendingWhitespace, run);
      pendingWhitespace = [];
    } else if (current && run.text.trim() === '') {
      pendingWhitespace.push(run);
    } else {
      current = null;
      pendingWhitespace = [];
    }
  }
  return pieces
    .map((piece) => ({ text: piece.runs.map((run) => run.text).join('').trim(), runs: piece.runs }))
    .filter((piece) => piece.text !== '');
}

/**
 * The color of a paragraph's Marked text from character `offset` on, as one key covering text color
 * and highlight, or 'mixed' when it has more than one.
 */
export function markedColor(paragraph, offset = 0) {
  const colors = new Set();
  let start = 0;
  for (const run of paragraph.runs) {
    const end = start + run.text.length;
    if (end > offset && isMarked(run) && run.text.slice(Math.max(0, offset - start)).trim() !== '') {
      colors.add(`${run.color ?? ''}/${visibleHighlight(run) ?? ''}`);
    }
    start = end;
  }
  return colors.size === 1 ? [...colors][0] : 'mixed';
}

/** The pieces' text joined with a space into one piece of text. */
export function joinPieces(pieces) {
  return pieces.map((piece) => piece.text).join(' ');
}

/** The whole paragraph's text, Marked or not. */
export function paragraphText(paragraph) {
  return paragraph.runs.map((run) => run.text).join('');
}

/** Whether every non-whitespace character from `offset` on is in a Marked run. */
export function allMarkedFrom(paragraph, offset) {
  let start = 0;
  for (const run of paragraph.runs) {
    const end = start + run.text.length;
    if (end > offset && !isMarked(run) && run.text.slice(Math.max(0, offset - start)).trim() !== '') return false;
    start = end;
  }
  return true;
}

/** Bullet dashes typed at the start of a line, and the whitespace after them. */
export const LEADING_BULLETS = /^(?:[-–—•●○▪◦*]\s*)+/;

/** A typed number at the start of a line ("1.", "2)") and the gap after it. */
export const TYPED_NUMBER = /^\s*(\d+[.)])\s+/;

/** A numbered Point: Word list numbering, or a typed "1." or "1)" (colored or not). */
export function isNumberedPoint(paragraph) {
  return paragraph.list?.kind === 'number' || TYPED_NUMBER.test(paragraphText(paragraph));
}

/** Leading indentation trimmed from every line, and no blank lines. */
export function tidyLines(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Verse text with the glitches that pasting from Bible Gateway leaves tidied: its footnote markers
 * ("[c]", "[ab]") removed, but not other bracketed words ("[is]"); missing spaces put back after a
 * sentence's end before a capital or an opening quote ("nature.For"), after , ; or : before a letter
 * or an opening quote ("me,it"), and between a closing and an opening quote ("night.”“Tell"); and
 * runs of spaces made one. Numbers ("1,000", "3:16") are never changed.
 */
export function tidyVerseText(text) {
  return text
    .replace(/ ?\[(?:[a-z]|a[a-z])\]/g, '')
    .replace(/([.?!][”’"')\]]*)(?=[\p{Lu}“‘])/gu, '$1 ')
    .replace(/([,;:])(?=[\p{L}“‘])/gu, '$1 ')
    .replace(/([”’])(?=[“‘])/g, '$1 ')
    .replace(/ {2,}/g, ' ');
}

/** The first few words of some text, to say which text a Warning is about. */
export function excerpt(text) {
  const words = text.match(/\S+/g) ?? [];
  return words.length > 8 ? `${words.slice(0, 8).join(' ')}…` : words.join(' ');
}
