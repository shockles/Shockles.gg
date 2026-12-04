// Labels: a short Marked line introducing the Point right after it in the same color, such as
// "Key Takeaway" or the name of a quote's author. It goes on that Point's first Slide, as its
// first line, instead of getting a Slide of its own.

import { LEADING_BULLETS, isNumberedPoint, joinPieces, markedColor, markedPieces, paragraphText } from './marked-text.js';

// The most words a Label has.
const MAX_WORDS = 3;

/**
 * The Label's text when paragraphs[i] is a Label, else null. isPointAt(j) says whether
 * paragraphs[j] will be a Point (not a Passage, a Cue or a Loose verse).
 */
export function labelAt(paragraphs, i, pieces, isPointAt) {
  if (isNumberedPoint(paragraphs[i])) return null;
  // The doc's first line is its title, which keeps a Slide of its own when it is Marked.
  if (paragraphs.slice(0, i).every((paragraph) => paragraphText(paragraph).trim() === '')) return null;
  const text = labelText(pieces);
  if (!looksLikeLabel(text)) return null;
  const next = paragraphs.findIndex((paragraph, j) => j > i && paragraphText(paragraph).trim() !== '');
  if (next === -1 || !isPointAt(next)) return null;
  const nextPieces = markedPieces(paragraphs[next]);
  // A short line before another short line is not a Label: that one may be a Label itself.
  if (looksLikeLabel(labelText(nextPieces))) return null;
  const color = markedColor(paragraphs[i]);
  if (color === 'mixed' || markedColor(paragraphs[next]) !== color) return null;
  return text;
}

function labelText(pieces) {
  return joinPieces(pieces).replace(LEADING_BULLETS, '').trim();
}

// Three words or fewer, not ending in punctuation.
function looksLikeLabel(text) {
  const words = text.match(/\S+/g) ?? [];
  return words.length > 0 && words.length <= MAX_WORDS && !/[.,;:!?…"”'’)\]]$/.test(text);
}
