// The Cocoa RTF ProPresenter keeps in each text element's rtf_data.
//
// An example of a text element's RTF (from a ProPresenter 21.1 file, not a 22.1 one; ProPresenter
// 22.1 is the target, so compare it with the church's Template when that arrives):
//
//   {\rtf1\ansi\ansicpg1252\cocoartf2870
//   \cocoatextscaling0\cocoaplatform0{\fonttbl\f0\fnil\fcharset0 HelveticaNeue-Bold;}
//   {\colortbl;\red255\green255\blue255;\red255\green255\blue255;}
//   {\*\expandedcolortbl;;\cssrgb\c100000\c100000\c100000;}
//   \pard\tx0\pardeftab1300\pardirnatural\qc\partightenfactor0
//
//   \f0\b\fs120 \cf2 THE SAMPLE TEXT}
//
// Everything before the sample text (font table, colors, paragraph style, and the first run's
// font, size and color) is the design, so Slide text keeps it and replaces only the text.
// The approach (cut at the first "\f<n>" run, \uc0\uN escapes) follows capitalchurchtech/
// propresenter-bundle's src/rtf.js (MIT); the code here is written afresh.

// Character formatting that belongs to the Template's sample text rather than its design:
// a superscript verse number at the start of the sample would otherwise make every Slide superscript.
const SAMPLE_ONLY_WORDS = /^(?:super|sub|nosupersub|up|dn|u)$/;

// The Template RTF with its sample text replaced by `text`.
export function replaceRtfText(templateRtf, text) {
  const firstRun = templateRtf.match(/\n\\f\d/);
  if (!firstRun) return null;
  const runStart = firstRun.index + 1;
  let prefix = templateRtf.slice(0, runStart);
  const controlWord = /^\\([a-zA-Z]+)(-?\d+)? ?/;
  let rest = templateRtf.slice(runStart);
  for (let match = rest.match(controlWord); match; match = rest.match(controlWord)) {
    if (!SAMPLE_ONLY_WORDS.test(match[1])) prefix += match[0];
    rest = rest.slice(match[0].length);
  }
  return `${prefix}${escapeRtf(text)}}`;
}

// A whole RTF document for `text` in one style, for the built-in design.
// style: { font, size, bold, color: { red, green, blue } (0-1), alignment: 0 left | 1 right | 2 center }
export function plainRtf(text, { font, size, bold, color, alignment }) {
  const channels = [color.red, color.green, color.blue];
  const [red255, green255, blue255] = channels.map((channel) => Math.round(channel * 255));
  const [redCss, greenCss, blueCss] = channels.map((channel) => Math.round(channel * 100000));
  return (
    `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2870\n` +
    `\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\fnil\\fcharset0 ${font};}\n` +
    `{\\colortbl;\\red255\\green255\\blue255;\\red${red255}\\green${green255}\\blue${blue255};}\n` +
    `{\\*\\expandedcolortbl;;\\cssrgb\\c${redCss}\\c${greenCss}\\c${blueCss};}\n` +
    `\\pard\\pardirnatural\\${['ql', 'qr', 'qc', 'qj'][alignment]}\\partightenfactor0\n\n` +
    `\\f0${bold ? '\\b' : ''}\\fs${Math.round(size * 2)} \\cf2 ${escapeRtf(text)}}`
  );
}

// Plain text as RTF body text. Line breaks become "\" + newline, as ProPresenter writes them.
// Anything outside ASCII becomes \uc0\uN (N a signed 16-bit code unit); the space after N ends
// the control word, so a real space after it still shows.
function escapeRtf(text) {
  let escaped = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const code = text.charCodeAt(i); // UTF-16 code unit: astral characters come out as two escapes
    if (char === '\\' || char === '{' || char === '}') escaped += `\\${char}`;
    else if (char === '\n') escaped += '\\\n';
    else if (char === '\t') escaped += '\\tab ';
    else if (code < 0x20) continue;
    else if (code < 0x80) escaped += char;
    else escaped += `\\uc0\\u${code > 32767 ? code - 65536 : code} `;
  }
  return escaped;
}
