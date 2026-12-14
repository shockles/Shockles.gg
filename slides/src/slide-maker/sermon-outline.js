// Sermon outline: the Sermon item's plain-text sermon (see GLOSSARY.md) read line by line, and
// written as the paragraphs a Sermon Doc gives, all Marked, so the Slide maker's rules make its
// Slides as they do for a doc. The line rules, each line trimmed, and blank lines and lines with no
// letter or digit ("-") skipped:
//   "Message Title: X", "Title: X"   make no Slide; X names the Presentation (see outlineName in index.js)
//   "Series:", "Speaker:"   make no Slide, whatever follows them
//   "Description:"       makes no Slide, nor the lines after it up to the next blank line
//   "Passage:", "Key Scripture:", "Supporting Passages:" and "Main Point:" are dropped from a line's
//                        start; a line left empty makes nothing
//   a heading alone ("Scripture References and Quotes", "Special Element / Video", or "Special
//                        Element" and "Video" on lines of their own; see HEADING) makes nothing
//   a Reference, optionally followed by its translation ("Psalm 51 NIV", "2 Sam 12:7-9",
//                        "Matthew 2:1-12, 16-18"), is a Passage: a Reference paragraph as written,
//                        without its translation, and one paragraph per fetched Verse, starting with
//                        its verse number
//   any other line       is a Point as written, its label included ("Regret: I'm sorry I got caught.")
// A Point is written as a numbered list item showing no number, because a numbered Point is never
// taken for a Label, a Loose verse or more of a Passage: the line rules have already said it is a
// Point. Only a Cue ("{Play the video}") is still a Cue, since a Cue is never on screen.

import { tidyLines } from './marked-text.js';
import { inSkippedGap, wholeLineReference } from './bible-references.js';

// The translations whose verses can be fetched. Their Verse Slides' Reference leaves the translation
// out (the user's choice, 2026-12-13).
const FETCHED_TRANSLATIONS = new Set(['NIV', 'ESV']);
const DEFAULT_TRANSLATION = 'NIV';

// The color every outline paragraph is Marked in: which color carries no meaning.
const MARKED = 'FF0000';

/**
 * Each Passage line of the outline, in order: { reference, translation, usfmPassageIds }. reference
 * is the Reference as written, without its translation ("2 Sam 11:2-5"); translation is the one
 * written after it, upper-cased ("NIV", "ESV", "KJV"), NIV when none is; usfmPassageIds are the USFM
 * passage ids to ask the YouVersion Platform for, one per chapter, since its ranges can't cross a
 * chapter: a verse ("1JN.1.9"), verses of one chapter ("2SA.11.2-5") or a whole chapter ("PSA.51").
 * A Reference across chapters asks for its first chapters whole, as their last verse isn't known
 * ("John 3:36-4:2": "JHN.3", "JHN.4.1-2"), and one with semicolons ("John 16:7; 12-13") for the whole
 * span ("JHN.16.7-13"); only the Reference's own Verses make Slides.
 */
export function outlinePassages(text) {
  return outlineLines(text)
    .filter((line) => line.kind === 'passage')
    .map(({ reference, translation, usfmPassageIds }) => ({ reference, translation, usfmPassageIds }));
}

/**
 * Whether the outline has anything to build: a Point or a Passage line. An outline still the empty
 * template ("Message Title:", "Passage:", "Main Point:", "Supporting Passages:" with nothing after
 * them), or with only a Message Title, has nothing, so Build from the Plan isn't offered for it.
 */
export function outlineMakesSlides(text) {
  return outlineLines(text).some((line) => line.kind === 'point' || line.kind === 'passage');
}

/**
 * The outline as a Sermon Doc's paragraphs (their shape: see doc-reader.js): { title, paragraphs,
 * warnings }. title is the first Message Title, or null; passageTexts[i] holds the fetched text of
 * outlinePassages(text)[i]: one content string for each of its usfmPassageIds, as the YouVersion
 * Platform gives it (how it is read: see passageVerses), null for one not fetched; or null for the
 * whole Passage. A Passage in another translation than NIV or ESV, with a passage id not fetched,
 * or with no Verses, makes no paragraphs and a Warning instead.
 */
export function readSermonOutline(text, passageTexts = []) {
  const paragraphs = [];
  const warnings = [];
  let title = null;
  let passageIndex = 0;
  for (const line of outlineLines(text)) {
    if (line.kind === 'title') {
      title ??= line.text;
    } else if (line.kind === 'point') {
      paragraphs.push({ ...marked(line.text), list: { kind: 'number', level: 0, label: '' } });
    } else {
      const verses = fetchedVerses(passageTexts[passageIndex++], line.parsed);
      if (!FETCHED_TRANSLATIONS.has(line.translation) || !verses.length) {
        warnings.push(`Couldn't get the verses of ${line.reference} (${line.translation})`);
        continue;
      }
      paragraphs.push(marked(line.reference), ...verses.map((verse) => marked(`${verse.number} ${verse.text}`)));
    }
  }
  return { title, paragraphs, warnings };
}

// The outline's lines that make something: { kind: 'title', text }, { kind: 'point', text },
// or { kind: 'passage', reference, translation, usfmPassageIds, parsed }, parsed being the
// Reference as referenceLine gives it (see bible-references.js).
function outlineLines(text) {
  const lines = [];
  let inDescription = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) inDescription = false;
    if (inDescription || !/[\p{L}\d]/u.test(line) || HEADING.test(line)) continue;
    if (/^Description:/i.test(line)) {
      inDescription = true;
      continue;
    }
    const title = line.match(/^(?:Message\s+)?Title:\s*(.*)$/i);
    if (title) {
      if (title[1].trim()) lines.push({ kind: 'title', text: title[1].trim() });
      continue;
    }
    if (/^(?:Series|Speaker):/i.test(line)) continue;
    const rest = line.replace(/^(?:Passage:|Key Scripture:|Supporting Passages:|Main Point:)\s*/i, '');
    if (!rest) continue;
    lines.push(passageLine(rest) ?? { kind: 'point', text: rest });
  }
  return lines;
}

// The outline's headings, alone on a line, which make nothing.
const HEADING = /^(?:Scripture References(?: and Quotes)?|Quotes|Special Element(?:\s*\/\s*Video)?|Video):?$/i;

// A Passage line, or null when the line isn't a Reference with an optional translation. NIV and
// ESV are read in any case ("psalm 51 esv"); any other translation only in capitals, as a Sermon
// Doc's Reference lines have it, so "Romans 8 rocks" stays a Point.
function passageLine(line) {
  const parsed = wholeLineReference(line.replace(/(\s|\()(niv|esv)(®?\)?)$/i, (_, before, name, after) => `${before}${name.toUpperCase()}${after}`));
  if (!parsed) return null;
  return {
    kind: 'passage',
    reference: parsed.written,
    translation: (parsed.version ?? DEFAULT_TRANSLATION).replace('®', '').toUpperCase(),
    usfmPassageIds: usfmPassageIds(parsed),
    parsed,
  };
}

// The USFM passage ids of a Reference, one per chapter (see outlinePassages).
function usfmPassageIds({ book, chapter, start, end, chapterBreaks }) {
  if (start === null) return [`${book.code}.${chapter}`];
  const verses = (from, to) => (from === to ? `${from}` : `${from}-${to}`);
  if (!chapterBreaks) return [`${book.code}.${chapter}.${verses(start, end)}`];
  const wholeChapters = Array.from({ length: chapterBreaks }, (_, k) => `${book.code}.${chapter + k}`);
  return [...wholeChapters, `${book.code}.${chapter + chapterBreaks}.${verses(1, end)}`];
}

// The Verses of a fetched Passage, one content string per passage id, in order: in its first
// chapter, from the Reference's first verse on (a chapter fetched whole has the verses before it
// too), and none between the pieces of a Reference with semicolons ("John 16:7; 12-13" keeps 7, 12
// and 13 of 7 to 13). None when any passage id wasn't fetched.
function fetchedVerses(contents, reference) {
  if (!contents || contents.some((content) => content === null || content === undefined)) return [];
  return contents.flatMap((content, k) =>
    passageVerses(content).filter((verse) => verse.text && !(k === 0 && reference.start !== null && verse.number < reference.start) && !inSkippedGap(verse.number, reference)),
  );
}

// The elements whose text is never part of a Verse: a footnote, a verse number's label (the number
// comes from the yv-v marker) and a heading.
const LEFT_OUT = /\b(?:yv-n|yv-vlbl|yv-h)\b/;
// A poetry line's element, which starts a line of its Verse ("q1", "q2").
const POETRY_LINE = /\bq\d?\b/;
// The elements that hold nothing, so never close.
const EMPTY_ELEMENTS = new Set(['br', 'hr', 'img', 'wbr']);
const NAMED_CHARACTERS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/**
 * The Verses in the YouVersion Platform's HTML of a passage (format=html), [{ number, text }]. Each
 * Verse starts at its <span class="yv-v" v="N"> marker and runs to the next one; what comes before
 * the first is left out (a Psalm's title). Footnotes (span.yv-n), verse number labels and headings
 * (div.yv-h) are left out with everything inside them, other tags are dropped keeping their text (the
 * words of Jesus, span.wj), characters are read (&amp;, &#8217;), each poetry line (div.q1, div.q2)
 * starts a line of its Verse, and spaces and other paragraph breaks are made one space. The one
 * place a fetched Passage's form is read.
 */
function passageVerses(html) {
  const verses = [];
  // The open elements, each with whether its text is left out.
  const open = [];
  const leftOut = () => open.some((element) => element.leftOut);
  const add = (text) => {
    if (verses.length && !leftOut()) verses.at(-1).text += text;
  };
  for (const [, closing, name, attributes, text] of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*)>|([^<]+)/g)) {
    if (text !== undefined) {
      add(readCharacters(text).replace(/\s+/g, ' '));
      continue;
    }
    const tag = name.toLowerCase();
    if (closing) {
      const at = open.findLastIndex((element) => element.tag === tag);
      if (at !== -1) open.splice(at);
      continue;
    }
    const className = attributes.match(/\bclass\s*=\s*"([^"]*)"/)?.[1] ?? '';
    const verseNumber = /\byv-v\b/.test(className) && attributes.match(/\bv\s*=\s*"(\d+)"/)?.[1];
    if (verseNumber && !leftOut()) verses.push({ number: Number(verseNumber), text: '' });
    else if (tag === 'br' || POETRY_LINE.test(className)) add('\n');
    else if (tag === 'div' || tag === 'p') add(' ');
    if (!EMPTY_ELEMENTS.has(tag) && !attributes.trim().endsWith('/')) open.push({ tag, leftOut: LEFT_OUT.test(className) });
  }
  return verses.map((verse) => ({ number: verse.number, text: tidyLines(verse.text.replace(/ +/g, ' ')) }));
}

// Text with its character references read: named (&amp;) and numbered (&#8217;, &#x201C;).
function readCharacters(text) {
  return text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, decimal, hex, name) => {
    if (decimal || hex) return String.fromCodePoint(decimal ? Number(decimal) : parseInt(hex, 16));
    return NAMED_CHARACTERS[name.toLowerCase()] ?? whole;
  });
}

// A paragraph of Marked text, as the Doc reader gives one.
function marked(text) {
  return { runs: [{ text, color: MARKED, highlight: null, bold: false }], list: null, indent: 0 };
}
