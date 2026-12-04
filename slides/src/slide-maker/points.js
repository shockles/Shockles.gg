// Points: Marked text that is not part of a Passage. One Point per paragraph.

import { LEADING_BULLETS, TYPED_NUMBER, allMarkedFrom, excerpt, joinPieces, paragraphText } from './marked-text.js';
import { addWarning, slide } from './slides.js';
import { isBookName, referenceListLines } from './bible-references.js';

const POINT_GROUP = 'Point';

// A Word list label that is a number ("1.", "2)"), not a letter or bullet.
const NUMBER_LABEL = /^\d+[.)]$/;

// The Words per Slide: the range the page offers (min to max) and the value used when none is given.
// The Slide maker itself takes any whole number.
export const WORDS_PER_SLIDE = { min: 10, max: 100, default: 40 };

/**
 * The Slides for one paragraph's Marked pieces, and their Warnings:
 * { slides, warnings }. A Point over wordsPerSlide words is split at sentence breaks.
 */
export function pointSlides(paragraph, pieces, wordsPerSlide) {
  let text = pointText(paragraph, pieces);
  // A list of passages from several books: one passage per line.
  const referenceList = referenceListLines(text);
  if (referenceList) text = referenceList.join('\n');
  const warnings = [];
  if (text.trim() === '') {
    // Only bullet dashes were Marked: say so, so nothing colored silently disappears.
    addWarning(warnings, `The page couldn’t place the Marked text “${joinPieces(pieces)}” on a Slide: it has no words to show.`, []);
    return { slides: [], warnings };
  }
  const slideSentences = splitIntoSlides(sentences(text), wordsPerSlide);
  const slides = slideSentences.map((group) => slide('point', group.join('').trim(), POINT_GROUP));
  if (pieces.length > 1) {
    // Unmarked words sat between Marked ones; the guess is that the Marked parts belong together.
    addWarning(warnings, `Separate pieces of Marked text in one line were joined into one Point; check it reads right: “${excerpt(text)}”`, slides);
  }
  if (slides.length > 1) {
    addWarning(warnings, `A long Point was split into ${slides.length} Slides at sentence breaks to fit ${wordsPerSlide} Words per Slide; check the breaks: “${excerpt(text)}”`, slides);
  }
  slideSentences.forEach((group, i) => {
    if (group.length === 1 && wordCount(group[0]) > wordsPerSlide) {
      addWarning(warnings, `A sentence of ${wordCount(group[0])} words is over the ${wordsPerSlide} Words per Slide but was kept whole on one Slide: “${excerpt(group[0])}”`, [slides[i]]);
    }
  });
  return { slides, warnings };
}

// Only the Marked text, except that a leading number is kept (colored or not)
// when everything after it is Marked: "1. God has to save us from ourselves".
function pointText(paragraph, pieces) {
  const whole = paragraphText(paragraph);
  const typed = whole.match(TYPED_NUMBER);
  if (typed && allMarkedFrom(paragraph, typed[0].length)) {
    return `${typed[1]} ${whole.slice(typed[0].length).trim()}`;
  }
  const label = paragraph.list?.kind === 'number' ? paragraph.list.label : null;
  if (label && NUMBER_LABEL.test(label) && allMarkedFrom(paragraph, 0)) {
    return `${label} ${whole.trim()}`;
  }
  return joinPieces(pieces).replace(LEADING_BULLETS, '');
}

/** Long text split at sentence breaks into Slide texts of at most wordsPerSlide words, as a long Point is (one text when short). */
export function sentenceSlides(text, wordsPerSlide) {
  return splitIntoSlides(sentences(text), wordsPerSlide).map((group) => group.join('').trim());
}

// A sentence ends at . ! or ?, perhaps followed by closing quotes or brackets,
// and then whitespace, unless the period ends an abbreviation (see isSentenceBreak).
// Each sentence keeps the whitespace after it, so line breaks survive when
// sentences are joined back together.
function sentences(text) {
  const list = [];
  let start = 0;
  for (const match of text.matchAll(/[.!?]["'”’)\]]*(?:\s+|$)/gu)) {
    const end = match.index + match[0].length;
    if (end < text.length && !isSentenceBreak(text.slice(start, match.index + 1), text.slice(end))) continue;
    list.push(text.slice(start, end));
    start = end;
  }
  if (start < text.length) list.push(text.slice(start));
  return list.filter((sentence) => sentence.trim() !== '');
}

// Abbreviations that never end a sentence: titles before a name, and "e.g.", "i.e.", "vs.".
const NEVER_ENDS = new Set(['dr', 'mr', 'mrs', 'ms', 'st', 'vs', 'e.g', 'i.e']);
// Abbreviations that end a sentence only when the next word starts with a capital.
const ENDS_BEFORE_CAPITAL = new Set(['etc']);

// Whether a sentence ends after `before` (which ends with the punctuation), given the text after it.
function isSentenceBreak(before, after) {
  // A Point's number ("1.") stays with the first sentence.
  if (/^\s*\d+\.$/.test(before)) return false;
  const word = before.match(/(?:^|[\s("“‘'[])((?:[123]\s+)?[A-Za-z][A-Za-z.]*)\.$/)?.[1];
  if (!word) return true;
  const plain = word.toLowerCase();
  if (NEVER_ENDS.has(plain)) return false;
  if (ENDS_BEFORE_CAPITAL.has(plain) && /^\p{Ll}/u.test(after)) return false;
  // A book abbreviation before a chapter number is a Reference: "Matt. 5:9", "1 Cor. 13:4".
  if (/^\d/.test(after) && isBookName(word)) return false;
  return true;
}

function wordCount(text) {
  return text.match(/\S+/g)?.length ?? 0;
}

/**
 * Groups the sentences into as few Slides as possible, each at most wordsPerSlide words
 * (a single longer sentence is allowed a Slide of its own), and among those
 * the most even split: the smallest sum of squared word counts.
 * Returns the groups of sentences, one per Slide.
 */
function splitIntoSlides(sentenceList, wordsPerSlide) {
  const words = sentenceList.map(wordCount);
  const count = words.length;
  const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
  if (sum(words) <= wordsPerSlide || count <= 1) return [sentenceList];

  const size = (i, j) => sum(words.slice(i, j));
  const fits = (i, j) => j - i === 1 || size(i, j) <= wordsPerSlide;
  // cost[k][j]: the smallest sum of squares for the first j sentences in k Slides.
  // from[k][j]: where the last of those Slides starts.
  const cost = [[0, ...Array(count).fill(Infinity)]];
  const from = [[]];
  for (let k = 1; k <= count; k++) {
    cost[k] = Array(count + 1).fill(Infinity);
    from[k] = [];
    for (let j = 1; j <= count; j++) {
      for (let i = j - 1; i >= 0 && fits(i, j); i--) {
        const candidate = cost[k - 1][i] + size(i, j) ** 2;
        if (candidate < cost[k][j]) {
          cost[k][j] = candidate;
          from[k][j] = i;
        }
      }
    }
    if (cost[k][count] < Infinity) {
      const groups = [];
      for (let j = count, slides = k; slides > 0; slides--) {
        const i = from[slides][j];
        groups.unshift(sentenceList.slice(i, j));
        j = i;
      }
      return groups;
    }
  }
  return [sentenceList];
}
