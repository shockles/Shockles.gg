// The Cocoa RTF ProPresenter keeps in each text element's rtf_data.
//
// An example of a text element's RTF (from a ProPresenter 21.1 file; the church's hand-made 22.1
// Slides have the same shape, with "\kerning1\expnd20\expndtw100" after the color for letter spacing):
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
  // The last control word needs a space after it, or text starting with a digit (a verse number)
  // would run into its number: "\expndtw100" + "1 Blessed" reads as "\expndtw1001".
  if (/\\[a-zA-Z]+-?\d*$/.test(prefix)) {
    prefix += ' ';
  }
  return `${prefix}${escapeRtf(text)}}`;
}

// A whole RTF document for `text` in one style, for the built-in Designs.
// style: { font, size, bold, color: { red, green, blue } (0-1), alignment: 0 left | 1 right | 2 center,
//          letterSpacing: extra points between letters, or none when left out,
//          lineSpacing, minimumLineHeight: points, or none when left out,
//          fontClass: the font table's family class, 'nil' when left out ('swiss' for Helvetica) }
export function plainRtf(text, { font, size, bold, color, alignment, letterSpacing, lineSpacing, minimumLineHeight, fontClass = 'nil' }) {
  const channels = [color.red, color.green, color.blue];
  const [red255, green255, blue255] = channels.map((channel) => Math.round(channel * 255));
  const [redCss, greenCss, blueCss] = channels.map((channel) => Math.round(channel * 100000));
  return (
    `{\\rtf1\\ansi\\ansicpg1252\\cocoartf2870\n` +
    `\\cocoatextscaling0\\cocoaplatform0{\\fonttbl\\f0\\f${fontClass}\\fcharset0 ${font};}\n` +
    `{\\colortbl;\\red255\\green255\\blue255;\\red${red255}\\green${green255}\\blue${blue255};}\n` +
    `{\\*\\expandedcolortbl;;\\cssrgb\\c${redCss}\\c${greenCss}\\c${blueCss};}\n` +
    `\\pard${lineHeights(lineSpacing, minimumLineHeight)}\\pardirnatural\\${['ql', 'qr', 'qc', 'qj'][alignment]}\\partightenfactor0\n\n` +
    `\\f0${bold ? '\\b' : ''}${fontSize(size)} \\cf2 ${spacing(letterSpacing)}${escapeRtf(text)}}`
  );
}

// Letter spacing as ProPresenter writes it ("\kerning1\expnd20\expndtw100" for 5 points): \expnd
// in quarter points, \expndtw in twentieths of a point.
function spacing(points) {
  return points ? `\\kerning1\\expnd${Math.round(points * 4)}\\expndtw${Math.round(points * 20)}\n` : '';
}

// The font size as ProPresenter writes it: \fs in half points, and for a size between half points
// \fsmilli in thousandths of a point as well ("\fs144\fsmilli72153" for 72.153 points).
function fontSize(points) {
  const halfPoints = Math.round(points * 2);
  return halfPoints === points * 2 ? `\\fs${halfPoints}` : `\\fs${halfPoints}\\fsmilli${Math.round(points * 1000)}`;
}

// Line spacing as ProPresenter writes it ("\sl20\slleading200" for a minimum line height of 1 point
// and 10 points between lines), in twentieths of a point.
function lineHeights(lineSpacing, minimumLineHeight) {
  if (!lineSpacing && !minimumLineHeight) return '';
  return `\\sl${Math.round((minimumLineHeight ?? 0) * 20)}\\slleading${Math.round((lineSpacing ?? 0) * 20)}`;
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
