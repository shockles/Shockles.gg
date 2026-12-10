// The pictures a Presentation uses (the Series graphic and the Series background), and how the
// .pro points at them.
//
// A picture, as Convert a Sermon Doc's seriesGraphic and seriesBackground options give it (the one
// description of its shape; other comments point here): { bytes, fileName, width, height }
//   bytes:  a Uint8Array or ArrayBuffer of a PNG or JPEG file
//   fileName: the picked file's name, whose extension the picture keeps when it fits its type
//   width, height: its size in pixels, which the page reads in the browser
//
// SCALINGS: { default, all: [{ name, fit, blurred }] }, the four Scalings (see GLOSSARY.md) in
// ProPresenter's names, each with how it meets the screen (fit: 'fit', the whole picture with bars;
// 'fill', filling the screen and cropping the edges; 'stretch', filling it squashed) and whether a
// blurred copy fills the bars, and the Scaling used when none is given.
//
// bundledPictures({ seriesGraphic: { picture, scaling }, seriesBackground: { picture, scaling } })
// takes each role's picture (or none) and Scaling (SCALINGS.default when left out; an unknown one is
// refused, picture or not) and returns { seriesGraphic?, seriesBackground? }, each picture ready for
// the .proBundle as { name, path, bytes, width, height, metadataFormat, scaling }.
//   name: its file name, its role's name plus its extension
//   path: where it sits in the .proBundle, "Media/Assets/<name>" (the layout: see presentation-download.js)
//   metadataFormat: its format as ProPresenter names it in a media reference, "PNG" or "JPG"
//   scaling: its Scaling's name
//
// anyPictureUsed(bundled) says whether bundledPictures gave any picture: then the download is a
// .proBundle and the plain-text backup leaves pictures out.
//
// pictureFormat(bytes) returns 'png' or 'jpeg' when the bytes are a PNG or JPEG file, judged by
// their first bytes rather than a file name, and null for anything else.
//
// mediaReference(picture) returns the rv.data.Media pointing at a bundled picture, as fields for
// fromObject, drawn with its Scaling, centered, shaped as ProPresenter 22.1 exports one in a .proBundle.

import { newUuid } from './new-uuid.js';
import { asBytes } from './bytes.js';
import { choiceList } from './choices.js';

// Each picture role's name in the .proBundle.
const ROLE_NAMES = {
  seriesGraphic: 'Series graphic',
  seriesBackground: 'Series background',
};

const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_START = [0xff, 0xd8, 0xff];

// Where ProPresenter 22.1's own .proBundle export keeps media, relative to the bundle's root.
const MEDIA_FOLDER = 'Media/Assets/';
const ROOT_SHOW = 10; // URL.LocalRelativePath.Root that ProPresenter's export uses for bundled media

// Each Scaling: how it meets the screen, and whether a blurred copy fills the bars (see SCALINGS).
const SCALING_LOOKS = {
  'Scale to Fit': { fit: 'fit', blurred: false },
  'Scale to Fill': { fit: 'fill', blurred: false },
  'Stretch to Fill': { fit: 'stretch', blurred: false },
  'Scale + Blur': { fit: 'fit', blurred: true },
};

// How image.drawing stores each way of meeting the screen: scale_behavior FIT (0), FILL (1) or
// STRETCH (2); a blurred one adds is_blurred, as ProPresenter's export stores Scale + Blur.
// scale_alignment is left at SCALE_ALIGNMENT_MIDDLE_CENTER (0), so the picture is always centered.
const SCALE_BEHAVIORS = { fit: 0, fill: 1, stretch: 2 };

export const SCALINGS = {
  default: 'Scale to Fill',
  all: Object.entries(SCALING_LOOKS).map(([name, look]) => ({ name, ...look })),
};

export function bundledPictures(roles) {
  const bundled = {};
  for (const [role, roleName] of Object.entries(ROLE_NAMES)) {
    const { picture, scaling = SCALINGS.default } = roles[role] ?? {};
    if (!SCALING_LOOKS[scaling]) throw new Error(`The ${roleName}'s Scaling must be ${choiceList(Object.keys(SCALING_LOOKS))}, not “${scaling}”`);
    if (picture) bundled[role] = { ...bundledPicture(roleName, picture), scaling };
  }
  return bundled;
}

export function anyPictureUsed(bundled) {
  return Object.keys(bundled).length > 0;
}

function bundledPicture(roleName, { bytes, fileName = '', width, height }) {
  bytes = asBytes(bytes);
  const type = pictureType(bytes);
  if (!type) throw new Error(`The ${roleName} must be a PNG or JPEG picture`);
  const ownExtension = fileName.match(/\.([^.]+)$/)?.[1].toLowerCase();
  const extension = type.extensions.includes(ownExtension) ? ownExtension : type.extensions[0];
  const name = `${roleName}.${extension}`;
  return { name, path: `${MEDIA_FOLDER}${name}`, bytes, width, height, metadataFormat: type.metadataFormat };
}

export function pictureFormat(bytes) {
  return pictureType(asBytes(bytes))?.format ?? null;
}

// The picture's type, by its first bytes rather than its file name: format as pictureFormat gives
// it, metadataFormat as ProPresenter writes it in a media reference, and its file extensions.
function pictureType(bytes) {
  const startsWith = (start) => start.every((byte, i) => bytes[i] === byte);
  if (startsWith(PNG_START)) return { format: 'png', metadataFormat: 'PNG', extensions: ['png'] };
  if (startsWith(JPEG_START)) return { format: 'jpeg', metadataFormat: 'JPG', extensions: ['jpg', 'jpeg'] };
  return null;
}

// The media's url and the image's file url are set identically, as ProPresenter's own export sets
// them: relative to the bundle (see docs/propresenter-pro-format.md).
export function mediaReference(picture) {
  const url = () => ({ local: { root: ROOT_SHOW, path: picture.path } });
  return {
    uuid: newUuid(),
    url: url(),
    metadata: { format: picture.metadataFormat },
    image: {
      drawing: { ...drawingOf(picture.scaling), natural_size: { width: picture.width, height: picture.height } },
      file: { local_url: url() },
    },
  };
}

// A Scaling as image.drawing fields (see SCALE_BEHAVIORS).
function drawingOf(scaling) {
  const { fit, blurred } = SCALING_LOOKS[scaling];
  return blurred ? { scale_behavior: SCALE_BEHAVIORS[fit], is_blurred: true } : { scale_behavior: SCALE_BEHAVIORS[fit] };
}
