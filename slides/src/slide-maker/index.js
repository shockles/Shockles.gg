// Slide maker: turns the Doc reader's paragraphs into the Presentation's name,
// its Slides in doc order and its Warnings. It knows nothing about ProPresenter.
//
// makeSlides(paragraphs, { fileName, wordsPerSlide, seriesGraphicPlacements }?) returns
// { name, slides, graphicPlaces, warnings }:
//   wordsPerSlide: the Words per Slide (WORDS_PER_SLIDE.default when not given; see points.js)
//   seriesGraphicPlacements: the ids of the graphic places that get a Series graphic Slide
//   slides:   the Slides in doc order, Series graphic Slides among them (their shape: see slides.js)
//   graphicPlaces: where a Series graphic can go (see series-graphics.js)
//   warnings: every Warning (plain strings), each also on the Slides it concerns

import { markedPieces, paragraphText } from './marked-text.js';
import { WORDS_PER_SLIDE, pointSlides } from './points.js';
import { endingRun, passageAt, passageEndWarnings, passageResumedAt } from './passages.js';
import { addWarning } from './slides.js';
import { graphicPlaceId, placeSeriesGraphics } from './series-graphics.js';
import { looseVerseAt } from './loose-verses.js';
import { cueAt } from './cues.js';
import { labelAt } from './labels.js';

export { WORDS_PER_SLIDE };

export function makeSlides(paragraphs, { fileName, wordsPerSlide = WORDS_PER_SLIDE.default, seriesGraphicPlacements } = {}) {
  const slides = [];
  const warnings = [];
  // The id of the graphic place before each Slide that has one.
  const placeBefore = new Map();
  // Every Passage's Verse Slides: a Series graphic placed after one ends that run of its Passage.
  const passageVerses = new Set();
  const add = (made, places = []) => {
    made.slides.forEach((madeSlide, k) => places[k] && placeBefore.set(madeSlide, places[k]));
    slides.push(...made.slides);
    warnings.push(...made.warnings);
  };
  // The most recent Passage, which later verses can still pick up: { reference, verses, slides,
  // warningsAt }, warningsAt being where its whole-Passage Warnings go in the list.
  let passage = null;
  const addRun = (run) => {
    add(run, run.places);
    for (const madeSlide of run.slides) passageVerses.add(madeSlide);
    passage.verses.push(...run.verses);
    passage.slides.push(...run.slides);
    passage.warningsAt = warnings.length;
  };
  const endPassage = () => {
    if (!passage) return;
    const ended = [];
    for (const warning of passageEndWarnings(passage, wordsPerSlide)) addWarning(ended, warning, passage.slides);
    warnings.splice(passage.warningsAt, 0, ...ended);
    passage = null;
  };

  // Whether paragraphs[j] will be a Point, for a Label before it.
  const isPointAt = (j) => {
    const pieces = markedPieces(paragraphs[j]);
    if (!pieces.length || passageAt(paragraphs, j, wordsPerSlide) || (passage && passageResumedAt(paragraphs, j, passage, wordsPerSlide))) return false;
    return !cueAt(pieces) && !looseVerseAt(paragraphs[j], pieces);
  };
  // A Label waiting to go on the next Point's first Slide: { text, paragraph, pieces }.
  let pendingLabel = null;

  for (let i = 0; i < paragraphs.length; i++) {
    const started = passageAt(paragraphs, i, wordsPerSlide);
    if (started) {
      endPassage();
      passage = { reference: started.reference, verses: [], slides: [] };
      addRun(started);
      i = started.next - 1;
      continue;
    }
    const resumed = passage && passageResumedAt(paragraphs, i, passage, wordsPerSlide);
    if (resumed) {
      addRun(resumed);
      i = resumed.next - 1;
      continue;
    }
    const pieces = markedPieces(paragraphs[i]);
    if (!pieces.length) continue;
    const notPoint = cueAt(pieces) ?? looseVerseAt(paragraphs[i], pieces);
    if (notPoint) {
      add(notPoint, notPoint.slides.map((_, k) => graphicPlaceId(i, k)));
      continue;
    }
    const label = labelAt(paragraphs, i, pieces, isPointAt);
    if (label) {
      pendingLabel = { text: label, paragraph: paragraphs[i], index: i, pieces };
      continue;
    }
    const point = pointSlides(paragraphs[i], pieces, wordsPerSlide);
    if (pendingLabel && point.slides.length) point.slides[0].text = `${pendingLabel.text}\n${point.slides[0].text}`;
    // A Point with nothing to show can't carry its Label, so the Label gets its own Slide.
    else if (pendingLabel) add(pointSlides(pendingLabel.paragraph, pendingLabel.pieces, wordsPerSlide), [graphicPlaceId(pendingLabel.index)]);
    pendingLabel = null;
    // A Point's one graphic place is before its first Slide: its sentence breaks move with the Words per Slide.
    add(point, [graphicPlaceId(i)]);
  }
  endPassage();
  const endRun = (before) => (passageVerses.has(before) ? endingRun(before) : before);
  return { name: presentationName(paragraphs, fileName), ...placeSeriesGraphics(slides, { placeBefore, endRun }, seriesGraphicPlacements), warnings };
}

// The name a Presentation gets when its Sermon Doc has no text at all.
const UNNAMED = 'Sermon';

// The Sermon Doc's name is the Google Doc's name, which the downloaded file carries; its first line
// is often a heading or a Reference instead. So: the file name, unless there is none or it is a
// generic one, and then the first line.
function presentationName(paragraphs, fileName) {
  return nameFromFile(fileName) ?? firstLine(paragraphs) ?? UNNAMED;
}

// The Sermon Doc's first non-empty line, Marked or not.
function firstLine(paragraphs) {
  for (const paragraph of paragraphs) {
    const line = paragraphText(paragraph).split('\n').map((text) => text.trim()).find(Boolean);
    if (line) return line;
  }
  return null;
}

// File names that say nothing about the sermon.
const GENERIC_NAMES = /^(?:document|untitled document|untitled)$/i;

// "Fire_ Spirit (1).docx" -> "Fire: Spirit": no extension, no browser copy number, and the ": " that
// Google Docs writes as "_ " in file names put back (other underscores stay). Null for no name or a generic one.
function nameFromFile(fileName) {
  if (!fileName) return null;
  const name = fileName
    .replace(/\.docx$/i, '')
    .replace(/\s*\(\d+\)$/, '')
    .replace(/_ /g, ': ')
    .trim();
  return name && !GENERIC_NAMES.test(name) ? name : null;
}
