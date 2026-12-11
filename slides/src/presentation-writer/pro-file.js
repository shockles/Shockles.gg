// The ProPresenter .pro file: the Presentation's Slides, each copying its look from a Template slide.
//
// writeProFile({ name, slides }, { templateBytes?, design, pictures? }) returns the .pro bytes
// (Uint8Array). templateBytes is a Template .pro exported from ProPresenter; without one, the built-in
// Template of the Design named by design is used (see built-in-template.js). A .pro is a protobuf
// rv.data.Presentation (see docs/adr/0001-…).
// pictures: the bundled pictures (see pictures.js). With a Series background, every text Slide
// plays it and each Series graphic Slide plays the Series graphic, on ProPresenter's Media layer
// under the slide layer, as the church's hand-made Slides do; without one, each Series graphic
// Slide draws the Series graphic itself, so nothing stays on the Media layer (see docs/adr/0004-…).
//
// Groups come from groupSlides (groups.js), shared with the plain-text backup, and their colors
// from GROUP_COLORS there.
//
// screenTexts({ slides }, { templateBytes?, design }) returns, for each Slide, the text its text
// element gets in that .pro (see slideText), '' for a Series graphic Slide, so ISM Slides draws
// its Preview's tiles with the same text.

import { Presentation, Cue, UUID, Action } from './propresenter-schema.js';
import { BUILT_IN_SLIDES, builtInTemplate, RECTANGLE } from './built-in-template.js';
import { plainRtf, replaceRtfText } from './rtf.js';
import { GROUP_COLORS, groupSlides } from './groups.js';
import { newUuid } from './new-uuid.js';
import { mediaReference } from './pictures.js';
import { asBytes } from './bytes.js';

// WHICH TEMPLATE SLIDE IS THE VERSE SLIDE AND WHICH THE POINT SLIDE. Set this when a Template arrives.
//   slide:     the slide's number in the Template, counting from 1 in the order ProPresenter lists them.
//   text:      the name of the text element that gets the Slide's text, or null for the slide's
//              first text element.
//   reference: (Verse slide) the name of the text element that gets the Reference, null for the
//              slide's second text element, or left out for none. The element is left empty on
//              Slides without a Reference. With no such element, the Reference goes on the last line
//              of the Verse text, as on the church's hand-made Slides (where it is the first line).
// Everything else on those slides (other elements, shapes, background, sizes) is copied as it is.
const TEMPLATE_SLIDES = {
  verse: { slide: 1, text: null, reference: null },
  point: { slide: 2, text: null },
};

export function writeProFile(presentation, { templateBytes, design, pictures = {} }) {
  const { bytes, verseSlide, pointSlide } = templateSlides(templateBytes, design);

  const cues = [];
  const cueGroups = groupSlides(presentation.slides).map((group) => {
    const groupCues = group.slides.map((slide) => {
      if (slide.kind === 'seriesGraphic') return seriesGraphicCue(pointSlide, pictures);
      return slideCue(slide.kind === 'verse' ? verseSlide : pointSlide, slide, pictures);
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

export function screenTexts(presentation, { templateBytes, design }) {
  const { verseSlide, pointSlide } = templateSlides(templateBytes, design);
  return presentation.slides.map((slide) => (slide.kind === 'seriesGraphic' ? '' : slideText(slide.kind === 'verse' ? verseSlide : pointSlide, slide)));
}

// The Template's bytes (the given one, or else the Design's built-in one) and its Verse and Point slides.
function templateSlides(templateBytes, design) {
  const bytes = templateBytes ? asBytes(templateBytes) : builtInTemplate(design);
  const slidesUsed = templateBytes ? TEMPLATE_SLIDES : BUILT_IN_SLIDES;
  const template = Presentation.decode(bytes);
  return { bytes, verseSlide: findTemplateSlide(template, slidesUsed.verse, 'Verse'), pointSlide: findTemplateSlide(template, slidesUsed.point, 'Point') };
}

// The Template's Verse or Point slide, and which of its elements get the Slide's text and Reference.
function findTemplateSlide(template, { slide, text, reference }, label) {
  const cues = new Map(template.cues.map((cue) => [cue.uuid?.string?.toUpperCase(), cue]));
  const order = template.cue_groups.flatMap((group) => group.cue_identifiers.map((identifier) => identifier.string.toUpperCase()));
  const cue = cues.get(order[slide - 1]);
  if (!cue) throw new Error(`The Template has no slide ${slide} for its ${label} slide`);
  const elements = baseSlide(cue).elements;
  const textElements = elements.filter(isTextElement);
  // The element's index: the one with this name, or else the text element at this place.
  const elementIndex = (name, textIndex) =>
    elements.indexOf(name ? elements.find((slideElement) => slideElement.element?.name === name) : textElements[textIndex]);
  const found = { cue, text: elementIndex(text, 0), reference: reference !== undefined ? elementIndex(reference, 1) : -1 };
  if (found.text < 0) throw new Error(`The Template's ${label} slide (slide ${slide}) has no text element for the Slide text`);
  return found;
}

function baseSlide(cue) {
  const slide = cue.actions?.find((action) => action.slide?.presentation)?.slide.presentation.base_slide;
  if (!slide) throw new Error('A Template slide has no slide content');
  return slide;
}

function isTextElement(slideElement) {
  const text = slideElement.element?.text;
  return !!text && (text.rtf_data?.length > 0 || (slideElement.info & 2) !== 0);
}

// What a text Slide's text element gets: its text, and its Reference on the text's last line when
// the Template slide has no Reference element for it (see TEMPLATE_SLIDES).
function slideText(templateSlide, slide) {
  return slide.reference && templateSlide.reference < 0 ? `${slide.text}\n${slide.reference}` : slide.text;
}

// A copy of the Template slide holding this Slide's text and Reference: in the Verse slide's
// Reference element, or else on the text's last line (see slideText).
function slideCue(templateSlide, slide, { seriesBackground }) {
  const cue = copyOf(templateSlide.cue);
  const elements = baseSlide(cue).elements;
  setText(elements[templateSlide.text], slideText(templateSlide, slide));
  if (templateSlide.reference >= 0) setText(elements[templateSlide.reference], slide.reference ?? '');
  if (seriesBackground) playOnMediaLayer(cue, seriesBackground);
  return cue;
}

// A Series graphic Slide. With a Series background, a copy of the Point slide keeping only its
// text element, emptied (as the church's hand-made Slides have it), that plays the Series graphic
// on the Media layer in the Series background's place until the next text Slide starts it again.
// Without one, nothing would clear the Media layer after it, so the slide draws the Series graphic
// itself, filling a slide the size of the Template's slides, and plays no media.
function seriesGraphicCue(pointSlide, { seriesGraphic, seriesBackground }) {
  if (seriesBackground) {
    const cue = copyOf(pointSlide.cue);
    const slide = baseSlide(cue);
    slide.elements = [slide.elements[pointSlide.text]];
    setText(slide.elements[0], '');
    playOnMediaLayer(cue, seriesGraphic);
    return cue;
  }
  const { size } = baseSlide(pointSlide.cue);
  const graphic = {
    info: 0, // INFO_NONE: a plain element, not one of the Template's
    element: {
      uuid: newUuid(),
      name: 'Series graphic',
      bounds: { origin: { x: 0, y: 0 }, size },
      opacity: 1,
      path: RECTANGLE,
      fill: { enable: true, media: mediaReference(seriesGraphic) },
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

// A copy of a Template slide's cue with fresh UUIDs and no name or labels.
function copyOf(templateCue) {
  const cue = Cue.decode(Cue.encode(templateCue).finish());
  giveFreshUuids(cue);
  cue.name = '';
  for (const action of cue.actions) action.label = null;
  return cue;
}

// Makes a slide play a picture on the Media layer. A slide background color draws above the Media
// layer, hiding the picture, so it is turned off.
function playOnMediaLayer(cue, picture) {
  baseSlide(cue).draws_background_color = false;
  cue.actions.push(mediaAction(picture));
}

// Plays a picture on ProPresenter's Media layer (LAYER_TYPE_FOREGROUND in the schema), under the
// slide layer, shaped as ProPresenter 22.1 writes a picture dropped onto a slide. Nothing clears it
// afterwards: the operator clears it as they would any media.
function mediaAction(picture) {
  return Action.fromObject({
    uuid: newUuid(),
    isEnabled: true,
    type: 2, // ACTION_TYPE_MEDIA
    media: { element: mediaReference(picture), layer_type: 1 /* LAYER_TYPE_FOREGROUND */, audio: {} },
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
