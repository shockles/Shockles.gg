// Slide maker: turns the Doc reader's paragraphs into the Presentation's name,
// its Slides in doc order and its Warnings. It knows nothing about ProPresenter.
//
// makeSlides(paragraphs, { fileName }?) returns { name, slides, warnings }:
//   slide:    { kind: 'verse' | 'point', text, reference, group, warnings }
//               text keeps line breaks ('\n'); reference is null except on a
//               Passage's last Verse; warnings are the Warnings about this Slide
//   warnings: every Warning (plain strings), each also on the Slides it concerns

import { markedPieces, paragraphText } from './marked-text.js';
import { pointSlides } from './points.js';
import { passageAt } from './passages.js';
import { looseVerseAt } from './loose-verses.js';

export function makeSlides(paragraphs, { fileName } = {}) {
  const slides = [];
  const warnings = [];
  const add = (made) => {
    slides.push(...made.slides);
    warnings.push(...made.warnings);
  };
  for (let i = 0; i < paragraphs.length; i++) {
    const passage = passageAt(paragraphs, i);
    if (passage) {
      add(passage);
      i = passage.next - 1;
      continue;
    }
    const pieces = markedPieces(paragraphs[i]);
    if (pieces.length) add(looseVerseAt(paragraphs[i], pieces) ?? pointSlides(paragraphs[i], pieces));
  }
  return { name: presentationName(paragraphs, fileName), slides, warnings };
}

// The name a Presentation gets when its Sermon Doc has no text at all.
const UNNAMED = 'Sermon';

// A Sermon Doc's name reads "Series; Message" ("Fire; Gospel"). Some docs put
// it on the first line; others split it over two lines ("Momentum", "Move"),
// and then only the file name, which Google Docs takes from the doc's name,
// still holds it whole. So: the first line when it reads "Series; Message",
// else the file name when it does, else the first line.
function presentationName(paragraphs, fileName) {
  const line = firstLine(paragraphs);
  if (line && isSeriesAndMessage(line)) return line;
  const fromFile = nameFromFile(fileName);
  if (fromFile && isSeriesAndMessage(fromFile)) return fromFile;
  return line ?? UNNAMED;
}

// The Sermon Doc's first non-empty line, Marked or not.
function firstLine(paragraphs) {
  for (const paragraph of paragraphs) {
    const line = paragraphText(paragraph).split('\n').map((text) => text.trim()).find(Boolean);
    if (line) return line;
  }
  return null;
}

function isSeriesAndMessage(text) {
  return /\S\s*;\s*\S/.test(text);
}

// "Momentum; Move (1).docx" -> "Momentum; Move": no extension, no browser copy number.
function nameFromFile(fileName) {
  if (!fileName) return null;
  return fileName.replace(/\.docx$/i, '').replace(/\s*\(\d+\)$/, '').trim() || null;
}
