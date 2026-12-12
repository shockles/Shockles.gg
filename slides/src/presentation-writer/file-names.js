// The download file names for a Presentation: its name, with the characters a file name can't hold
// on macOS or Windows replaced by "-" ("Fire; Gospel.pro", "Fire; Gospel.proBundle",
// "Fire; Gospel.txt"). A download in a Design other than the default one (see designs.js)
// adds the Design's name ("Fire; Gospel Warehouse Higher.proBundle"), so two Designs of one
// Presentation download as two files.
//
// So that any name saves, whatever the doc's first line: control characters and invisible ones
// (zero-width spaces, direction overrides, soft hyphens: Unicode's format characters, except those
// joining emoji into one picture or making a flag like England's) are left out, leading dots too
// (a name starting with one is hidden), and the name before the extension, the Design's name
// included, is cut to at most 200 bytes of UTF-8, never inside a character as it shows (an accented
// letter, an emoji made of several, a flag). A name left empty becomes "Sermon".

import { DESIGNS } from './designs.js';

const UNSAFE_IN_FILE_NAMES = /[\\/:*?"<>|]/g;
const CONTROL_CHARACTERS = /\p{Cc}/gu;
// A flag made of tag characters, or an emoji and the zero-width joiner before the next emoji, both
// kept; else any other format character, left out.
const INVISIBLE_CHARACTERS = /(\u{1F3F4}[\u{E0020}-\u{E007E}]+\u{E007F})|(\p{Extended_Pictographic}\u{FE0F}?\u200D)(?=\p{Extended_Pictographic})|\p{Cf}/gu;
const LEADING_DOTS = /^[.\s]+/;
const MAX_NAME_BYTES = 200;
const UNNAMED = 'Sermon';

export function downloadFileNames(name, design) {
  const designPart = design === DESIGNS.default ? '' : ` ${design}`;
  const cleaned = name
    .replace(UNSAFE_IN_FILE_NAMES, '-')
    .replace(CONTROL_CHARACTERS, '')
    .replace(INVISIBLE_CHARACTERS, (_, flag, joinedEmoji) => flag ?? joinedEmoji ?? '')
    .replace(LEADING_DOTS, '');
  const base = (cutToBytes(cleaned, MAX_NAME_BYTES - utf8Length(designPart)).trimEnd() || UNNAMED) + designPart;
  return { pro: `${base}.pro`, proBundle: `${base}.proBundle`, text: `${base}.txt` };
}

// Characters as they show: an emoji made of several, or a letter and its accent, is one.
const VISIBLE_CHARACTERS = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// The longest start of the text that fits in that many bytes of UTF-8, whole characters as they show.
function cutToBytes(text, maxBytes) {
  let bytes = 0;
  let cut = '';
  for (const { segment: character } of VISIBLE_CHARACTERS.segment(text)) {
    bytes += utf8Length(character);
    if (bytes > maxBytes) break;
    cut += character;
  }
  return cut;
}

function utf8Length(text) {
  return new TextEncoder().encode(text).length;
}
