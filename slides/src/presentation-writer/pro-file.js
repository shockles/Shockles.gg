// The ProPresenter .pro file: the Presentation's Slides, each copying its design from the Template.
//
// writeProFile({ name, slides }, templateBytes?, pictures?) returns the .pro bytes (Uint8Array).
// templateBytes is a Template .pro exported from ProPresenter; without one, the plain built-in
// design is used. A .pro is a protobuf rv.data.Presentation (see docs/adr/0001-…).
// pictures: the bundled pictures (see pictures.js). Each Series graphic Slide draws the Series
// graphic; with a Series background, every text Slide plays it on ProPresenter's background layer
// (see docs/adr/0002-…).
//
// Groups come from groupSlides (groups.js), shared with the plain-text backup.

import { Presentation, Cue, UUID, Action } from './propresenter-schema.js';
import { BUILT_IN_DESIGNS, BUILT_IN_TEMPLATE, RECTANGLE } from './built-in-template.js';
import { plainRtf, replaceRtfText } from './rtf.js';
import { groupSlides } from './groups.js';
import { newUuid } from './new-uuid.js';
import { mediaReference } from './pictures.js';
import { asBytes } from './bytes.js';

// WHICH TEMPLATE SLIDE IS WHICH DESIGN. Set this when the church's Template arrives.
//   slide:     the slide's number in the Template, counting from 1 in the order ProPresenter lists them.
//   text:      the name of the text element that gets the Slide's text, or null for the slide's
//              first text element.
//   reference: (Verse design) the name of the text element that gets the Reference, or null for
//              the slide's second text element. It is left empty on Slides without a Reference.
// Everything else on those slides (other elements, shapes, background, sizes) is copied as it is.
const TEMPLATE_DESIGNS = {
  verse: { slide: 1, text: null, reference: null },
  point: { slide: 2, text: null },
};

// Group colors (red, green, blue from 0 to 1): every Passage and Loose verse group in one color,
// every Point group in a second color, every Series graphic group in a third.
const GROUP_COLORS = {
  verse: { red: 0.2, green: 0.5, blue: 1, alpha: 1 },
  point: { red: 1, green: 0.6, blue: 0.1, alpha: 1 },
  seriesGraphic: { red: 0.6, green: 0.3, blue: 0.9, alpha: 1 },
};

export function writeProFile(presentation, templateBytes, pictures = {}) {
  const bytes = templateBytes ? asBytes(templateBytes) : BUILT_IN_TEMPLATE;
  const designs = templateBytes ? TEMPLATE_DESIGNS : BUILT_IN_DESIGNS;
  const template = Presentation.decode(bytes);
  const verseDesign = findDesign(template, designs.verse, 'Verse');
  const pointDesign = findDesign(template, designs.point, 'Point');

  const cues = [];
  const cueGroups = groupSlides(presentation.slides).map((group) => {
    const groupCues = group.slides.map((slide) => {
      if (slide.kind === 'seriesGraphic') return seriesGraphicCue(pointDesign, pictures.seriesGraphic);
      return slideCue(slide.kind === 'verse' ? verseDesign : pointDesign, slide, pictures);
    });
    cues.push(...groupCues);
    return {
      group: {
        uuid: newUuid(),
        name: group.name,
        color: GROUP_COLORS[group.kind],
        hotKey: {},
      },
      cue_identifiers: groupCues.map((cue) => ({ string: cue.uuid.string })),
    };
  });

  // The Template's own settings (application info, background, transition, timeline) are kept;
  // its slides, groups and anything that points at them are not.
  const written = Presentation.decode(bytes);
  written.$unknowns = null;
  written.uuid = newUuid();
  written.name = presentation.name;
  written.notes = '';
  written.cues = cues;
  written.cue_groups = cueGroups;
  written.arrangements = [];
  written.selected_arrangement = null;
  written.bible_reference = null;
  written.cue_group_placements = [];
  written.provider = null;
  if (written.ccli) written.ccli = {};
  // Like a slide background color, the Template's background would hide the Series background.
  if (pictures.seriesBackground && written.background) written.background.is_enabled = false;
  const encoded = Presentation.encode(written).finish();
  return new Uint8Array(encoded.buffer, encoded.byteOffset, encoded.byteLength);
}

// The Template slide for one design, and which of its elements get the Slide's text and Reference.
function findDesign(template, { slide, text, reference }, label) {
  const cues = new Map(template.cues.map((cue) => [cue.uuid?.string?.toUpperCase(), cue]));
  const order = template.cue_groups.flatMap((group) => group.cue_identifiers.map((identifier) => identifier.string.toUpperCase()));
  const cue = cues.get(order[slide - 1]);
  if (!cue) throw new Error(`The Template has no slide ${slide} for the ${label} design`);
  const elements = baseSlide(cue).elements;
  const textElements = elements.filter(isTextElement);
  // The element's index: the one with this name, or else the text element at this place.
  const elementIndex = (name, textIndex) =>
    elements.indexOf(name ? elements.find((slideElement) => slideElement.element?.name === name) : textElements[textIndex]);
  const design = { cue, text: elementIndex(text, 0), reference: reference !== undefined ? elementIndex(reference, 1) : -1 };
  if (design.text < 0) throw new Error(`The Template's ${label} design (slide ${slide}) has no text element for the Slide text`);
  return design;
}

function baseSlide(cue) {
  const slide = cue.actions?.find((action) => action.slide?.presentation)?.slide.presentation.base_slide;
  if (!slide) throw new Error('A Template design slide has no slide content');
  return slide;
}

function isTextElement(slideElement) {
  const text = slideElement.element?.text;
  return !!text && (text.rtf_data?.length > 0 || (slideElement.info & 2) !== 0);
}

// A copy of the design slide holding this Slide's text (and Reference, on the Verse design).
function slideCue(design, slide, { seriesBackground }) {
  const cue = Cue.decode(Cue.encode(design.cue).finish());
  giveFreshUuids(cue);
  cue.name = '';
  for (const action of cue.actions) action.label = null;
  const elements = baseSlide(cue).elements;
  setText(elements[design.text], slide.text);
  if (design.reference >= 0) setText(elements[design.reference], slide.reference ?? '');
  if (seriesBackground) {
    // A slide background color draws above the background layer, hiding the Series background.
    baseSlide(cue).draws_background_color = false;
    cue.actions.push(backgroundAction(seriesBackground));
  }
  return cue;
}

// A Series graphic Slide: the Series graphic filling a slide the size of the Template's slides. It
// has no media action, so the Series background keeps playing underneath.
function seriesGraphicCue(design, picture) {
  const { size } = baseSlide(design.cue);
  const graphic = {
    info: 0, // INFO_NONE: a plain element, not one of the Template's
    element: {
      uuid: newUuid(),
      name: 'Series graphic',
      bounds: { origin: { x: 0, y: 0 }, size },
      opacity: 1,
      path: RECTANGLE,
      fill: { enable: true, media: mediaReference(picture) },
    },
  };
  return Cue.fromObject({
    uuid: newUuid(),
    completion_action_type: 1, // LAST
    hot_key: {},
    isEnabled: true,
    actions: [
      {
        uuid: newUuid(),
        isEnabled: true,
        type: 11, // ACTION_TYPE_PRESENTATION_SLIDE
        slide: { presentation: { base_slide: { uuid: newUuid(), size, elements: [graphic] }, chord_chart: { platform: 1 } } },
      },
    ],
  });
}

// Plays a picture on ProPresenter's background layer, under the slide layer. Nothing clears it
// afterwards: the operator clears it as they would any background.
function backgroundAction(picture) {
  return Action.fromObject({
    uuid: newUuid(),
    isEnabled: true,
    type: 2, // ACTION_TYPE_MEDIA
    media: { element: mediaReference(picture), layer_type: 0 /* LAYER_TYPE_BACKGROUND */, image: {} },
  });
}

// Replaces an element's text, keeping its font, size, color and position.
function setText(slideElement, text) {
  const textData = slideElement.element.text;
  const templateRtf = new TextDecoder().decode(textData.rtf_data ?? new Uint8Array());
  const rtf = replaceRtfText(templateRtf, text) ?? plainRtf(text, styleOf(textData.attributes));
  textData.rtf_data = new TextEncoder().encode(rtf);
  // ProPresenter doesn't recompute these character ranges, so stretch one of each kind over the
  // new text (UTF-16 units, as JavaScript counts) and drop the rest.
  const attributes = textData.attributes;
  if (attributes?.custom_attributes?.length) {
    const kinds = new Set();
    attributes.custom_attributes = text
      ? attributes.custom_attributes.filter((attribute) => {
          const kind = attribute.Attribute;
          if (kinds.has(kind)) return false;
          kinds.add(kind);
          attribute.range = { start: 0, end: text.length };
          return true;
        })
      : [];
  }
}

function styleOf(attributes) {
  const color = attributes?.text_solid_fill ?? {};
  return {
    font: attributes?.font?.name || 'HelveticaNeue',
    size: attributes?.font?.size || 60,
    bold: !!attributes?.font?.bold,
    color: { red: color.red ?? 1, green: color.green ?? 1, blue: color.blue ?? 1 },
    alignment: attributes?.paragraph_style?.alignment ?? 2,
  };
}

// Every identity UUID in a copied cue (any field named uuid: the cue, its actions, its slide, its
// elements, their builds) gets a fresh value, and references to it inside the cue follow.
// References to things outside the cue (macros, looks, workspace groups) are left alone.
function giveFreshUuids(cue) {
  const fresh = new Map();
  walk(cue, (message, key, value) => {
    if (key === 'uuid' && value instanceof UUID.ctor && value.string) fresh.set(value.string.toUpperCase(), newUuid().string);
  });
  walk(cue, (message, key, value) => {
    if (value instanceof UUID.ctor && fresh.has(value.string?.toUpperCase())) value.string = fresh.get(value.string.toUpperCase());
  });
}

function walk(message, visit) {
  for (const key of Object.keys(message)) {
    const value = message[key];
    for (const item of Array.isArray(value) ? value : [value]) {
      if (!item || typeof item !== 'object' || ArrayBuffer.isView(item)) continue;
      visit(message, key, item);
      walk(item, visit);
    }
  }
}
