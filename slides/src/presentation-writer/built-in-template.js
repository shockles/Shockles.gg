// The plain built-in design, used when no Template is given, so nothing waits on the church's
// Template. It is built as a Template Presentation (slide 1 the Verse design, slide 2 the Point
// design) and goes through exactly the same copy-from-Template path as a real Template.

import { Presentation } from './propresenter-schema.js';
import { plainRtf } from './rtf.js';

export const BUILT_IN_DESIGNS = {
  verse: { slide: 1, text: 'Verse', reference: 'Reference' },
  point: { slide: 2, text: 'Point' },
};

const WHITE = { red: 1, green: 1, blue: 1, alpha: 1 };
const VERSE_STYLE = { font: 'HelveticaNeue', family: 'Helvetica Neue', size: 64, color: WHITE, alignment: 2 };
const REFERENCE_STYLE = { font: 'HelveticaNeue-Italic', family: 'Helvetica Neue', size: 44, color: WHITE, alignment: 2 };
const POINT_STYLE = { font: 'HelveticaNeue-Bold', family: 'Helvetica Neue', size: 80, bold: true, color: WHITE, alignment: 2 };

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
      shadow: { angle: 315, offset: 5, radius: 5, color: { alpha: 1 }, opacity: 0.75 },
      feather: { radius: 0.05 },
      text: {
        rtf_data: new TextEncoder().encode(plainRtf(sample, style)),
        attributes: {
          font,
          text_solid_fill: style.color,
          paragraph_style: { alignment: style.alignment, line_height_multiple: 1 },
          custom_attributes: [{ range: { start: 0, end: sample.length }, original_font: font }],
        },
        vertical_alignment: 1, // MIDDLE
        scale_behavior: 2, // SCALE_FONT_DOWN, a safety net for a long Verse
        margins: {},
        is_superscript_standardized: true,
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
            base_slide: { uuid: nextUuid(), size: { width: 1920, height: 1080 }, elements },
            chord_chart: { platform: 1 },
          },
        },
      },
    ],
  };
}

function builtInTemplate() {
  const verse = cue([
    textElement('Verse', [120, 120, 1680, 700], 'Verse text', VERSE_STYLE),
    textElement('Reference', [120, 860, 1680, 120], 'Reference', REFERENCE_STYLE),
  ]);
  const point = cue([textElement('Point', [160, 240, 1600, 600], 'Point text', POINT_STYLE)]);
  return Presentation.fromObject({
    application_info: {
      platform: 1, // MACOS
      application: 1, // PROPRESENTER
      application_version: { major_version: 22, minor_version: 1, build: '369164326' },
    },
    uuid: nextUuid(),
    name: 'Built-in design',
    background: { color: { alpha: 1 } },
    chord_chart: { platform: 1 },
    ccli: {},
    timeline: { duration: 300 },
    cues: [verse, point],
    cue_groups: [
      { group: { uuid: nextUuid(), name: 'Verse', color: WHITE, hotKey: {} }, cue_identifiers: [verse.uuid] },
      { group: { uuid: nextUuid(), name: 'Point', color: WHITE, hotKey: {} }, cue_identifiers: [point.uuid] },
    ],
  });
}

export const BUILT_IN_TEMPLATE = Presentation.encode(builtInTemplate()).finish();
