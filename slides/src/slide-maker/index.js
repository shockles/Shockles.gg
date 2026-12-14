// Slide maker: turns the Doc reader's paragraphs into the Presentation's name,
// its Slides in doc order and its Warnings. It knows nothing about ProPresenter.
//
// makeSlides(paragraphs, { fileName, wordsPerSlide, seriesGraphicPlacements, order, removed }?) returns
// { name, slides, graphicPlaces, warnings, removed }:
//   wordsPerSlide: the Words per Slide (WORDS_PER_SLIDE.default when not given; see points.js)
//   seriesGraphicPlacements: the ids of the graphic places that get a Series graphic Slide
//   order:    the ids of Points and Verses in the order wanted (how it is read: see edits.js);
//             without it, doc order
//   removed:  the ids of the Points and Verses to leave out
//   slides:   the Slides in the edited order, Series graphic Slides among them (their shape: see slides.js)
//   graphicPlaces: where a Series graphic can go (see series-graphics.js)
//   warnings: every Warning (plain strings), each also on the Slides it concerns; one whose Slides
//             were all removed is left out
//   removed (in the result): the removed Points and Verses in doc order, [{ id, slides }], each
//             Slide as { kind, text }
//
// makeOutlineSlides(text, passageTexts, { seriesTitle, itemTitle, wordsPerSlide, seriesGraphicPlacements, order, removed }?)
// returns the same for a Sermon outline (how its lines become paragraphs, and what passageTexts
// holds: see sermon-outline.js), its Warnings about Passages it couldn't get first, named by
// outlineName below. outlinePassages(text) lists the Passages whose text it needs; outlineMakesSlides(text) says whether it has anything to build.

import { markedPieces, paragraphText } from './marked-text.js';
import { WORDS_PER_SLIDE, pointSlides } from './points.js';
import { endRuns, passageAt, passageEndWarnings, passageResumedAt } from './passages.js';
import { addWarning } from './slides.js';
import { graphicPlaceId, placeSeriesGraphics } from './series-graphics.js';
import { canDropSelection, editedOrder, moveInOrder, moveSelectionInOrder, pointsAndVerses, removeFromOrder, restoreToOrder } from './edits.js';
import { looseVerseAt } from './loose-verses.js';
import { cueAt } from './cues.js';
import { labelAt } from './labels.js';
import { outlineMakesSlides, outlinePassages, readSermonOutline } from './sermon-outline.js';

export { canDropSelection, moveInOrder, moveSelectionInOrder, outlineMakesSlides, outlinePassages, removeFromOrder, restoreToOrder, WORDS_PER_SLIDE };

export function makeOutlineSlides(text, passageTexts, { seriesTitle, itemTitle, ...options } = {}) {
  const outline = readSermonOutline(text, passageTexts);
  const made = makeSlides(outline.paragraphs, options);
  return { ...made, name: outlineName(outline.title, seriesTitle, itemTitle), warnings: [...outline.warnings, ...made.warnings] };
}

export function makeSlides(paragraphs, { fileName, wordsPerSlide = WORDS_PER_SLIDE.default, seriesGraphicPlacements, order, removed } = {}) {
  const slides = [];
  // Every Warning as { text, slides } (see addWarning in slides.js).
  const warnings = [];
  // Where the doc has each Passage's Verse Slides, for endRuns (see passages.js).
  const runOf = new Map();
  // places[k] is the id of the graphic place before made.slides[k], or empty where there is none
  // (inside a split Point or a Passage without verse numbers): that Slide is part of the one before.
  const add = (made, places = []) => {
    made.slides.forEach((madeSlide, k) => (madeSlide.id = places[k] ?? made.slides[k - 1].id));
    slides.push(...made.slides);
    warnings.push(...made.warnings);
  };
  // The most recent Passage, which later verses can still pick up: { reference, verses, slides,
  // warningsAt }, warningsAt being where its whole-Passage Warnings go in the list.
  let passage = null;
  const addRun = (run) => {
    run.slides.forEach((madeSlide, k) => runOf.set(madeSlide, { run, at: slides.length + k }));
    add(run, run.places);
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

  const edited = editedOrder(pointsAndVerses(slides), { order, removed });
  const slidesStillThere = new Set(edited.filter((pointOrVerse) => !pointOrVerse.removed).flatMap((pointOrVerse) => pointOrVerse.slides));
  const placedSlides = placeSeriesGraphics(edited, seriesGraphicPlacements);
  return {
    name: presentationName(paragraphs, fileName),
    slides: endRuns(placedSlides.slides, runOf),
    graphicPlaces: placedSlides.graphicPlaces,
    // Which Warnings stay: see addWarning in slides.js.
    warnings: warnings.filter((warning) => !warning.slides.length || warning.slides.some((concerned) => slidesStillThere.has(concerned))).map((warning) => warning.text),
    removed: removedInDocOrder(slides, edited),
  };
}

// The removed Points and Verses in doc order, each Slide as { kind, text }.
function removedInDocOrder(slides, edited) {
  const removedIds = new Set(edited.filter((pointOrVerse) => pointOrVerse.removed).map((pointOrVerse) => pointOrVerse.id));
  return pointsAndVerses(slides)
    .filter((pointOrVerse) => removedIds.has(pointOrVerse.id))
    .map(({ id, slides: own }) => ({ id, slides: own.map(({ kind, text }) => ({ kind, text })) }));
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

// A Sermon outline's name: "Series; Message Title" ("Momentum; Repent"), or with no Message Title
// "Series; Sermon item title", as a Sermon Doc from a Plan is named; with no series, the Message
// Title, else the Sermon item title.
function outlineName(messageTitle, seriesTitle, itemTitle) {
  const title = messageTitle ?? (itemTitle?.trim() || null);
  const series = seriesTitle?.trim();
  if (!title) return series || UNNAMED;
  return series ? `${series}; ${title}` : title;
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
