// The built-in Templates, one for each Design (designs.js), used when no Template is given. Each is
// a Template Presentation of one slide whose one "Text" box is both its Verse slide and its Point
// slide, so it goes through exactly the same copy-from-Template path as a real Template.
//
// builtInTemplate(designName) returns that Design's Template .pro bytes.
// BUILT_IN_SLIDES: which slide and text element of a built-in Template the Slides copy (the shape:
// TEMPLATE_SLIDES in pro-file.js).

import { Presentation } from './propresenter-schema.js';
import { plainRtf } from './rtf.js';
import { DESIGN_LOOKS, DESIGNS } from './designs.js';

// No Reference element (see TEMPLATE_SLIDES in pro-file.js for where the Reference goes then).
export const BUILT_IN_SLIDES = {
  verse: { slide: 1, text: 'Text' },
  point: { slide: 1, text: 'Text' },
};

const WHITE = { red: 1, green: 1, blue: 1, alpha: 1 };
// Main Message's shadow, stored on its element and its text but turned off.
const STORED_SHADOW = { angle: 315, offset: 5, radius: 5, color: { alpha: 1 }, opacity: 0.75 };

let uuidCount = 0;
const nextUuid = () => ({ string: `00000000-0000-4000-8000-${String(++uuidCount).padStart(12, '0')}` });

// The path of a plain rectangle filling its element's bounds.
export const RECTANGLE = {
  closed: true,
  shape: { type: 1 },
  points: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].map(([x, y]) => ({ point: { x, y }, q0: { x, y }, q1: { x, y } })),
};

function textElement(name, [x, y, width, height], sample, style) {
  const font = { name: style.font, size: style.size, family: style.family, bold: !!style.bold };
  const range = { start: 0, end: sample.length };
  return {
    info: 3, // IS_TEMPLATE_ELEMENT | IS_TEXT_ELEMENT
    element: {
      uuid: nextUuid(),
      name,
      bounds: { origin: { x, y }, size: { width, height } },
      opacity: 1,
      path: RECTANGLE,
      fill: { enable: false, color: { red: 0.13, green: 0.59, blue: 0.95, alpha: 1 } },
      stroke: { width: 3, color: WHITE },
      shadow: STORED_SHADOW,
      feather: { radius: 0.05 },
      text: {
        rtf_data: new TextEncoder().encode(plainRtf(sample, style)),
        attributes: {
          font,
          capitalization: style.capitalization,
          text_solid_fill: style.color,
          paragraph_style: {
            alignment: style.alignment,
            line_height_multiple: 1,
            line_spacing: style.lineSpacing,
            minimum_line_height: style.minimumLineHeight,
          },
          kerning: style.letterSpacing,
          // setText (pro-file.js) stretches one range of each kind over each Slide's text.
          custom_attributes: [
            { range, original_font: font },
            ...(style.capitalization ? [{ range, capitalization: style.capitalization }] : []),
          ],
        },
        shadow: style.textShadow ?? STORED_SHADOW,
        vertical_alignment: 1, // MIDDLE
        scale_behavior: 2, // SCALE_FONT_DOWN, a safety net for a long Verse
        margins: {},
        transformDelimiter: '  •  ',
      },
      text_line_mask: {},
    },
    text_scroller: { scroll_rate: 0.5, should_repeat: true, repeat_distance: 0.06 },
  };
}

function cue(elements) {
  const uuid = nextUuid();
  return {
    uuid,
    completion_action_type: 1, // LAST
    hot_key: {},
    isEnabled: true,
    actions: [
      {
        uuid: nextUuid(),
        isEnabled: true,
        type: 11, // ACTION_TYPE_PRESENTATION_SLIDE
        slide: {
          presentation: {
            base_slide: { uuid: nextUuid(), size: DESIGNS.screen, elements },
            chord_chart: { platform: 1 },
          },
        },
      },
    ],
  };
}

function templatePresentation(designName, { textBox, style }) {
  const templateSlide = cue([textElement('Text', textBox, 'Text', style)]);
  return Presentation.fromObject({
    application_info: {
      platform: 1, // MACOS
      application: 1, // PROPRESENTER
      application_version: { major_version: 22, minor_version: 1, build: '369164326' },
    },
    uuid: nextUuid(),
    name: designName,
    background: { color: { alpha: 1 } },
    chord_chart: { platform: 1 },
    ccli: {},
    timeline: { duration: 300 },
    cues: [templateSlide],
    cue_groups: [{ group: { uuid: nextUuid(), name: 'Text', color: WHITE, hotKey: {} }, cue_identifiers: [templateSlide.uuid] }],
  });
}

const TEMPLATES = Object.fromEntries(
  Object.entries(DESIGN_LOOKS).map(([name, look]) => [name, Presentation.encode(templatePresentation(name, look)).finish()]),
);

export function builtInTemplate(designName) {
  return TEMPLATES[designName];
}
