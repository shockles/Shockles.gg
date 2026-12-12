// Doc reader: turns .docx bytes into the Sermon Doc's paragraphs.
// It knows nothing about Passages, Points or which text is Marked.
//
// readSermonDoc(docxBytes) returns an array of paragraphs, in document order:
//
//   {
//     runs: [{ text, color, highlight, bold }],
//       text:      the run's text; tabs as '\t', line breaks as '\n'
//       color:     upper-case hex text color ('FF0000'), or null when unset or automatic
//       highlight: upper-case hex highlight color or shading fill ('FFFF00'), or null
//       bold:      true when bold
//     list:   null, or { kind: 'bullet' | 'number', level, label } for a Word list item,
//             where label is what Word shows before it ('1.', 'a.', '●')
//     indent: left indentation in twips (0 when none)
//   }
//
// Only direct formatting on runs is read; colors from styles are not.

import { unzipSync, strFromU8 } from '../vendor/fflate/fflate.js';
import { parseXml, childNamed, childrenNamed } from './xml.js';

/** The message every refused Sermon Doc gives: one over a limit is never half read. */
export const REFUSED_DOC_MESSAGE = 'This Sermon Doc is too large or damaged to read.';

function refuseDoc() {
  throw Object.assign(new Error(REFUSED_DOC_MESSAGE), { name: 'RefusedDocError' });
}

// The parts of the .docx that are read, and the most each may unpack to. Every other part,
// pictures included, is skipped without being unpacked.
const READ_PARTS = new Set(['word/document.xml', 'word/numbering.xml']);
const MAX_PART_BYTES = 20_000_000;

// Each entry in a zip's central directory takes at least this many bytes, so a zip claiming more
// entries than its bytes could hold (as a crafted ZIP64 record can, by the billion) is damaged.
const MIN_ENTRY_BYTES = 46;

export function readSermonDoc(docxBytes) {
  const bytes = toUint8Array(docxBytes);
  const maxEntries = Math.floor(bytes.length / MIN_ENTRY_BYTES);
  let entries = 0;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      entries += 1;
      if (entries > maxEntries) refuseDoc();
      if (!READ_PARTS.has(name)) return false;
      if (originalSize > MAX_PART_BYTES) refuseDoc();
      return true;
    },
  });
  const documentXml = files['word/document.xml'];
  if (!documentXml) throw new Error('This .docx has no word/document.xml');
  const numbering = files['word/numbering.xml'] ? readNumbering(parseXml(strFromU8(files['word/numbering.xml']))) : null;
  const listCounter = makeListCounter(numbering);

  const paragraphs = [];
  collectParagraphs(parseXml(strFromU8(documentXml)), (p) => paragraphs.push(readParagraph(p, listCounter)));
  return paragraphs;
}

function toUint8Array(bytes) {
  if (bytes instanceof Uint8Array) return bytes;
  if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
  if (ArrayBuffer.isView(bytes)) return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  throw new TypeError('Expected the .docx as a Uint8Array or ArrayBuffer');
}

// Paragraphs anywhere in the body, tables included, in document order.
function collectParagraphs(element, visit) {
  for (const child of element.children) {
    if (typeof child !== 'object') continue;
    if (child.name === 'w:p') visit(child);
    else collectParagraphs(child, visit);
  }
}

function readParagraph(p, listCounter) {
  const pPr = childNamed(p, 'w:pPr');
  const runs = [];
  collectRuns(p, (r) => {
    const run = readRun(r);
    if (run.text !== '') runs.push(run);
  });
  return { runs, list: readList(pPr, listCounter), indent: readIndent(pPr) };
}

const SKIPPED_IN_PARAGRAPH = new Set(['w:pPr', 'w:del', 'w:moveFrom', 'w:rPr']);

function collectRuns(element, visit) {
  for (const child of element.children) {
    if (typeof child !== 'object' || SKIPPED_IN_PARAGRAPH.has(child.name)) continue;
    if (child.name === 'w:r') visit(child);
    else collectRuns(child, visit);
  }
}

function readRun(r) {
  const rPr = childNamed(r, 'w:rPr');
  let text = '';
  for (const child of r.children) {
    if (typeof child !== 'object') continue;
    if (child.name === 'w:t') text += child.children.filter((c) => typeof c === 'string').join('');
    else if (child.name === 'w:tab') text += '\t';
    else if (child.name === 'w:br' || child.name === 'w:cr') text += '\n';
    else if (child.name === 'w:noBreakHyphen') text += '-';
  }
  return { text, color: readColor(rPr), highlight: readHighlight(rPr), bold: readBold(rPr) };
}

function readColor(rPr) {
  const value = rPr && childNamed(rPr, 'w:color')?.attrs['w:val'];
  if (!value || value.toLowerCase() === 'auto') return null;
  return value.toUpperCase();
}

// Word's named highlight colors as hex, so a highlight and a shading fill of the same color match.
const HIGHLIGHT_COLORS = {
  yellow: 'FFFF00', green: '00FF00', cyan: '00FFFF', magenta: 'FF00FF', blue: '0000FF', red: 'FF0000',
  darkblue: '000080', darkcyan: '008080', darkgreen: '008000', darkmagenta: '800080', darkred: '800000',
  darkyellow: '808000', darkgray: '808080', lightgray: 'C0C0C0', black: '000000', white: 'FFFFFF',
};

function readHighlight(rPr) {
  if (!rPr) return null;
  const highlight = childNamed(rPr, 'w:highlight')?.attrs['w:val'];
  if (highlight && highlight !== 'none') return HIGHLIGHT_COLORS[highlight.toLowerCase()] ?? highlight.toUpperCase();
  const fill = childNamed(rPr, 'w:shd')?.attrs['w:fill'];
  if (fill && fill.toLowerCase() !== 'auto') return fill.toUpperCase();
  return null;
}

function readBold(rPr) {
  const boldElement = rPr && childNamed(rPr, 'w:b');
  if (!boldElement) return false;
  const value = boldElement.attrs['w:val'];
  return value === undefined || !['0', 'false', 'off'].includes(value);
}

function readIndent(pPr) {
  const ind = pPr && childNamed(pPr, 'w:ind');
  const left = ind && (ind.attrs['w:left'] ?? ind.attrs['w:start']);
  return left ? Number(left) || 0 : 0;
}

// --- Word list numbering ---

function readList(pPr, listCounter) {
  const numPr = pPr && childNamed(pPr, 'w:numPr');
  if (!numPr) return null;
  const numId = childNamed(numPr, 'w:numId')?.attrs['w:val'];
  if (!numId || numId === '0') return null;
  const level = Number(childNamed(numPr, 'w:ilvl')?.attrs['w:val'] ?? 0);
  if (!Number.isInteger(level) || level < 0 || level > MAX_LIST_LEVEL) refuseDoc();
  return listCounter(numId, level);
}

// Word's deepest list level, and the highest number a list may count to: a damaged or crafted
// doc could otherwise count forever or build enormous numerals.
const MAX_LIST_LEVEL = 8;
const MAX_LIST_NUMBER = 10000;

function listNumber(value) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > MAX_LIST_NUMBER) refuseDoc();
  return number;
}

// numbering: Map of numId to { abstractId, levels }, levels a Map of level to { format, text, start }.
// Maps, so a doc's ids (even '__proto__') can't reach JavaScript's built-in properties.
function readNumbering(root) {
  const abstracts = new Map();
  for (const abstract of childrenNamed(root, 'w:abstractNum')) {
    const levels = new Map();
    for (const lvl of childrenNamed(abstract, 'w:lvl')) {
      levels.set(Number(lvl.attrs['w:ilvl']), {
        format: childNamed(lvl, 'w:numFmt')?.attrs['w:val'] ?? 'decimal',
        text: childNamed(lvl, 'w:lvlText')?.attrs['w:val'] ?? '',
        start: listNumber(childNamed(lvl, 'w:start')?.attrs['w:val'] ?? 1),
      });
    }
    abstracts.set(abstract.attrs['w:abstractNumId'], levels);
  }
  const nums = new Map();
  for (const num of childrenNamed(root, 'w:num')) {
    const abstractId = childNamed(num, 'w:abstractNumId')?.attrs['w:val'];
    nums.set(num.attrs['w:numId'], { abstractId, levels: abstracts.get(abstractId) ?? new Map() });
  }
  return nums;
}

// Counts list items as Word does: per abstract list, each level counting up and
// restarting whenever a shallower level moves on.
function makeListCounter(numbering) {
  const counters = new Map();
  return (numId, level) => {
    const num = numbering?.get(numId);
    const levels = num?.levels ?? new Map();
    const definition = levels.get(level) ?? { format: 'decimal', text: `%${level + 1}.`, start: 1 };
    const kind = definition.format === 'bullet' ? 'bullet' : 'number';
    const key = num?.abstractId === undefined ? `num ${numId}` : `abstract ${num.abstractId}`;
    if (!counters.has(key)) counters.set(key, []);
    const counts = counters.get(key);
    counts[level] = counts[level] === undefined ? definition.start : listNumber(counts[level] + 1);
    counts.length = level + 1;
    const label =
      kind === 'bullet'
        ? definition.text
        : definition.text.replace(/%(\d)/g, (_, levelNumber) => {
            const at = Number(levelNumber) - 1;
            const format = levels.get(at)?.format ?? 'decimal';
            return formatNumber(counts[at] ?? levels.get(at)?.start ?? 1, format);
          });
    return { kind, level, label };
  };
}

function formatNumber(count, format) {
  switch (format) {
    case 'lowerLetter':
      return letters(count).toLowerCase();
    case 'upperLetter':
      return letters(count);
    case 'lowerRoman':
      return roman(count).toLowerCase();
    case 'upperRoman':
      return roman(count);
    default:
      return String(count);
  }
}

function letters(count) {
  const letter = String.fromCharCode(65 + ((count - 1) % 26));
  return letter.repeat(Math.floor((count - 1) / 26) + 1);
}

function roman(count) {
  const numerals = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let result = '';
  let left = count;
  for (const [value, numeral] of numerals) {
    while (left >= value) {
      result += numeral;
      left -= value;
    }
  }
  return result;
}
