// The Designs (see GLOSSARY.md): Main Message, a copy of the text box of the church's hand-made
// Slides, and Warehouse High and Warehouse Higher, copied from the Warehouse exports (all described
// in docs/propresenter-pro-format.md, section 6). built-in-template.js builds each into a Template.
//
// DESIGNS: { default, screen: { width, height }, all: [{ name, textBox: { x, y, width, height }, text }] },
// the Designs in the order the page offers them, each with where its text box sits on a screen of
// that size and how its text looks, and the Design used when none is picked. text is
// { font, size, letterSpacing, lineSpacing, allCaps, shadow }: the font's PostScript name, its size
// and the space between letters and between lines in points on that screen, whether it is in
// capitals, and its shadow ({ angle, offset, radius, opacity }, black, the angle in degrees
// counterclockwise from pointing right as ProPresenter has it, so 315 falls down and to the right)
// or null. The text is white, centered, in the middle of its box, and shrunk to fit it when too
// long (ProPresenter's scale down), so ISM Slides draws its Preview's tiles as the Slides will look.
// DESIGN_LOOKS: each Design's text box and text style, by name (the shape: below).
// checkDesign(name) refuses a name that isn't a Design, with a message naming them.

import { choiceList } from './choices.js';

const SCREEN = { width: 1920, height: 1080 };
const WHITE = { red: 1, green: 1, blue: 1, alpha: 1 };
const BLACK = { red: 0, green: 0, blue: 0, alpha: 1 };
const ALL_CAPS = 1; // Graphics.Text.Attributes.Capitalization.CAPITALIZATION_ALL_CAPS
// The Warehouse exports' text, the same in both apart from the box.
const WAREHOUSE_STYLE = {
  font: 'Helvetica', family: 'Helvetica', fontClass: 'swiss', size: 72.153, bold: false, color: WHITE, alignment: 2, letterSpacing: 3,
  lineSpacing: 10, minimumLineHeight: 1, capitalization: ALL_CAPS,
  textShadow: { angle: 315, offset: 2, radius: 3, color: BLACK, opacity: 0.75, enable: true },
};

// Each Design: its text box as [x, y, width, height] on the screen, and its text style
// ({ font, family, fontClass?, size, bold, color, alignment, letterSpacing, lineSpacing?,
// minimumLineHeight?, capitalization?, textShadow? }; fontClass as plainRtf (rtf.js) takes it; without a textShadow, the stored one stays off).
export const DESIGN_LOOKS = {
  'Main Message': {
    textBox: [150, 100, 1620, 880],
    style: { font: 'Arial-Black', family: 'Arial Black', size: 87, bold: true, color: WHITE, alignment: 2, letterSpacing: 5 },
  },
  'Warehouse High': { textBox: [213.08, 305.58, 1493.85, 384.71], style: WAREHOUSE_STYLE },
  'Warehouse Higher': { textBox: [29.8, 148.09, 1860.4, 384.71], style: WAREHOUSE_STYLE },
};

export const DESIGNS = {
  default: 'Main Message',
  screen: SCREEN,
  all: Object.entries(DESIGN_LOOKS).map(([name, { textBox: [x, y, width, height], style }]) => ({
    name,
    textBox: { x, y, width, height },
    text: {
      font: style.font,
      size: style.size,
      letterSpacing: style.letterSpacing,
      lineSpacing: style.lineSpacing ?? 0,
      allCaps: style.capitalization === ALL_CAPS,
      shadow: style.textShadow?.enable ? { angle: style.textShadow.angle, offset: style.textShadow.offset, radius: style.textShadow.radius, opacity: style.textShadow.opacity } : null,
    },
  })),
};

export function checkDesign(name) {
  if (!DESIGN_LOOKS[name]) throw new Error(`The Design must be ${choiceList(Object.keys(DESIGN_LOOKS))}, not “${name}”`);
}
