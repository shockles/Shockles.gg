// Cues: Marked text in curly braces telling the production team to do something, such as playing
// a video. A Cue makes no Slide; a Warning lists it so it shows in the Preview.

import { joinPieces } from './marked-text.js';
import { addWarning } from './slides.js';

/** Whether a paragraph's Marked pieces are a Cue: all of it in one pair of curly braces. */
export function isCue(pieces) {
  return /^\{[^{}]*\}$/.test(joinPieces(pieces).trim());
}

/** { slides: [], warnings } when the paragraph's Marked text is a Cue, else null. */
export function cueAt(pieces) {
  if (!isCue(pieces)) return null;
  const text = joinPieces(pieces).trim();
  const warnings = [];
  addWarning(warnings, `A Cue isn’t a Slide: “${text}”`, []);
  return { slides: [], warnings };
}
